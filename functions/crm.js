const stages = new Map([
  ['new','Нова'],['active','У роботі'],['later','Передзвонити'],
  ['booked','Записано'],['done','Завершено'],['lost','Відмова']
])
const button=(text,callback_data)=>({text,callback_data})
const view=(text,inline_keyboard)=>({text,reply_markup:{inline_keyboard}})
const home=button('🏠 Меню','home')
const list=button('📋 Усі заявки','list:all:0')
const visible='(owner_message IS NOT NULL OR father_message IS NOT NULL)'
const date=seconds=>new Date(seconds*1000).toLocaleString('uk-UA',{
  timeZone:'Europe/Kyiv',dateStyle:'short',timeStyle:'short'
})

export async function notifyOwners(db,chats,id,text,send,actions=[]) {
  const sent=await Promise.allSettled(chats.map(async ({slot,chat_id})=>{
    const message=await send({
      chat_id,text,protect_content:true,
      reply_markup:{inline_keyboard:[[button('Відкрити заявку','card:'+id)],...actions]}
    })
    if (!message?.message_id) return false
    const column=slot==='owner'?'owner_message':'father_message'
    const result=await db.prepare('UPDATE crm_requests SET '+column+'=? WHERE id=?')
      .bind(message.message_id,id).run()
    return result.meta.changes===1
  }))
  return sent.some(r=>r.status==='fulfilled' && r.value)
}
export function menu() {
  return view('👑 Панель власника · Стійкий крок\nОберіть розділ.',[
    [button('🟢 Нові','list:new:0'),button('📞 Передзвонити','list:later:0')],
    [list,button('✅ Оплачено','list:paid:0')],
    [button('📊 Статистика','stats:7')]
  ])
}

async function requests(db,filter,before) {
  const where={new:"stage='new'",later:"stage='later'",paid:'paid=1',all:'1'}[filter]
  const {results}=await db.prepare(`SELECT id,stage,paid,created,title FROM crm_requests
    LEFT JOIN crm_packages ON request_id=id
    WHERE ${visible} AND ${where} AND id<? ORDER BY id DESC LIMIT 9`)
    .bind(before || Number.MAX_SAFE_INTEGER).all()
  const rows=results.slice(0,8).map(r=>[button(
    '#'+r.id+' · '+(r.title||date(r.created))+' · '+stages.get(r.stage)+(r.paid?' · 💳':''),'card:'+r.id)])
  if(results.length>8) rows.push([button('Далі →','list:'+filter+':'+results[7].id)])
  if(before) rows.push([button('До найновіших','list:'+filter+':0')])
  const title={new:'Нові',later:'Передзвонити',paid:'Оплачено',all:'Усі заявки'}[filter]
  return view(title+(results.length?' · час за Києвом':' · заявок немає'),[...rows,[home]])
}

async function stats(env,days) {
  const since='-'+(days-1)+' days'
  const {results}=await env.TELEGRAM_DB.prepare(`SELECT event,sum(hits) n FROM crm_counts
    WHERE day>=date('now',?) GROUP BY event`).bind(since).all()
  const counts=Object.fromEntries(results.map(r=>[r.event,r.n]))
  const r=await env.TELEGRAM_DB.prepare(`SELECT count(*) total, sum(paid) paid,
    sum(stage='new') fresh FROM crm_requests WHERE ${visible}
    AND created>=unixepoch(date('now',?))`).bind(since).first()
  const site=env.CRM_STATS==='true' ? [
    'Відкриття сайту · '+(counts.visit||0),'Почали опитування · '+(counts.start||0),
    'Завершили · '+(counts.finish||0),'Натиснули PDF · '+(counts.pdf||0),
    'Перейшли до форми · '+(counts.contact||0),
    'Кожна дія рахується раз за завантаження сторінки.'
  ] : ['Збір статистики сайту вимкнено.']
  return view(['📊 '+(days===1?'Сьогодні':'Останні '+days+' днів')+' (UTC)','',...site,'',
    'Заявки за цей період · '+r.total,'Ще нові · '+(r.fresh||0),'Позначено оплаченими · '+(r.paid||0)
  ].join('\n'),[[button('Сьогодні','stats:1'),button('7 днів','stats:7'),button('30 днів','stats:30')],[home]])
}

async function card(db,slot,id,action,revision) {
  let notice=''
  if(action) {
    const payment=action==='pay'||action==='unpay'
    const result=await db.prepare(`UPDATE crm_requests SET ${payment?'paid':'stage'}=?,
      changed_by=?,revision=revision+1 WHERE id=? AND revision=? AND ${visible}`)
      .bind(payment?Number(action==='pay'):action,slot,id,revision).run()
    notice=result.meta.changes?'Збережено.':'Картку вже змінено. Перевірте актуальні дані.'
  }
  const r=await db.prepare('SELECT crm_requests.*,title,summary FROM crm_requests LEFT JOIN crm_packages ON request_id=id WHERE id=? AND '+visible).bind(id).first()
  if(!r) return view('Заявку не знайдено.',[[list,home]])
  const change=(title,value)=>button(title,'set:'+id+':'+r.revision+':'+value)
  const buttons=Array.from(stages,([key,title])=>key===r.stage
    ? button('• '+title,'card:'+id) : change(title,key))
  const message=r[slot+'_message']
  const result=view([
    notice,'Заявка №'+id+' · '+date(r.created)+' (Київ)',
    r.title && ('Пакет «'+r.title+'» · '+r.summary),
    'Стан · '+stages.get(r.stage),'Оплата · '+(r.paid?'✅ Оплачено':'Не позначено'),
    r.changed_by && ('Остання зміна · '+(r.changed_by===slot?'ви':'інший власник')),
    message?'Контакт у початковому повідомленні ↑':'Контакт отримав інший власник.'
  ].filter(Boolean).join('\n'),[
    buttons.slice(0,2),buttons.slice(2,4),buttons.slice(4),
    [r.paid?change('Зняти позначку оплати','unpay'):change('✅ Позначити оплату','pay')],
    [button('↻ Оновити','card:'+id),list,home]
  ])
  if(message) result.reply_parameters={message_id:message,allow_sending_without_reply:true}
  return result
}

export async function ownerView(env,slot,data) {
  const db=env.TELEGRAM_DB
  let m=/^list:(all|new|paid|later):(\d{1,15})$/.exec(data)
  if(m) return requests(db,m[1],Number(m[2]))
  m=/^stats:(1|7|30)$/.exec(data)
  if(m) return stats(env,Number(m[1]))
  m=/^card:(\d{1,15})$/.exec(data)
  if(m) return card(db,slot,Number(m[1]))
  m=/^set:(\d{1,15}):(\d{1,12}):([a-z]+)$/.exec(data)
  if(m && (stages.has(m[3]) || ['pay','unpay'].includes(m[3])))
    return card(db,slot,Number(m[1]),m[3],Number(m[2]))
  return menu()
}
