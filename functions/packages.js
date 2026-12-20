import {notifyOwners} from './crm.js'

// Only the short code crosses the site → Telegram boundary.
const packages=new Map([
  ['consultation',{
    title:'Перша зустріч',schedule:'1 зустріч · 30 хв',price:'850 грн',
    description:'Розмова з фізичним терапевтом, оцінка ходи й рівноваги та питання до сімейного лікаря.'
  }],
  ['practice',{
    title:'Рух і рівновага',schedule:'2 зустрічі · 30 і 60 хв',price:'2 050 грн',
    description:'Консультація й одне індивідуальне заняття. Добір вправ на рівновагу, практика поворотів і ходьби сходами.'
  }],
  ['month',{
    title:'Місяць підтримки',schedule:'5 зустрічей · 4 тижні',price:'5 650 грн',
    description:'Консультація на 30 хв і чотири щотижневі заняття по 60 хв. Корекція вправ і повторна оцінка рівноваги.'
  }]
])
const back={text:'Переглянути пакети',url:'https://stiikyi-krok.pages.dev/#packages'}
const summary=p=>p.schedule+' · '+p.price
const confirmCode=key=>'pkg:'+key+':'+packages.get(key).price.replace(/\D/g,'')

export function packagePrompt(key) {
  const p=packages.get(key)
  if (!p) return {text:'Пакет недоступний. Виберіть інший на сайті.',reply_markup:{inline_keyboard:[[back]]}}
  return {
    text:['Навчальний проєкт · Стійкий крок','«'+p.title+'»',summary(p),'',p.description,'',
      'Натискаючи «Надіслати заявку», ви передаєте команді назву пакета й посилання на свій профіль Telegram для зв’язку. Запису на прийом та оплати немає.'].join('\n'),
    reply_markup:{inline_keyboard:[[{text:'Надіслати заявку',callback_data:confirmCode(key)}],[back]]}
  }
}

// A D1 batch is one transaction. A duplicate key rolls back the parent insert too.
async function reserve(db,key,p,event) {
  try {
    const [,created]=await db.batch([
      db.prepare('INSERT INTO crm_requests DEFAULT VALUES'),
      db.prepare(`INSERT INTO crm_packages(request_id,event_key,package_code,title,summary,retry_at)
        SELECT id,?,?,?,?,unixepoch()+90 FROM crm_requests ORDER BY id DESC LIMIT 1 RETURNING request_id`)
        .bind(event,key,p.title,summary(p))
    ])
    return {id:created.results[0].request_id,send:true}
  } catch (error) {
    const row=await db.prepare(`SELECT id,owner_message,father_message FROM crm_packages
      JOIN crm_requests ON id=request_id WHERE event_key=?`).bind(event).first()
    if (!row) throw error
    if (row.owner_message || row.father_message) return {id:row.id,delivered:true}
    const retry=await db.prepare(`UPDATE crm_packages SET retry_at=unixepoch()+90
      WHERE request_id=? AND retry_at<=unixepoch() AND NOT EXISTS
      (SELECT 1 FROM crm_requests WHERE id=? AND (owner_message IS NOT NULL OR father_message IS NOT NULL))`)
      .bind(row.id,row.id).run()
    return {id:row.id,send:retry.meta.changes===1}
  }
}

export async function confirmPackage(db,query,event,send) {
  const key=query.data.split(':')[1]
  const p=packages.get(key)
  if (!p || query.data!==confirmCode(key)) return packagePrompt(key)
  const retry=()=>{
    const prompt=packagePrompt(key)
    return {...prompt,text:'Не вдалося передати заявку. Спробуйте ще раз пізніше.\n\n'+prompt.text}
  }
  const {results:chats}=await db.prepare(`SELECT slot,chat_id FROM telegram_slots
    WHERE chat_id IS NOT NULL AND slot IN ('owner','father')`).all()
  if (chats.length!==2) return retry()
  const request=await reserve(db,key,p,event)
  if (request.send) {
    const username=query.from.username
    const named=typeof username==='string' && /^[a-zA-Z0-9_]{1,32}$/.test(username)
    const url=named?'https://t.me/'+username:'tg://user?id='+query.from.id
    const text=['Заявка на пакет №'+request.id,'«'+p.title+'»',summary(p),p.description,
      named?'Контакт · @'+username:'Контакт у Telegram · без імені користувача','Навчальний проєкт'].join('\n')
    request.delivered=await notifyOwners(db,chats,request.id,text,send,[[{text:'Написати в Telegram',url}]])
    if (!request.delivered) {
      await db.prepare('UPDATE crm_packages SET retry_at=0 WHERE request_id=?').bind(request.id).run()
      return retry()
    }
  }
  if (!request.delivered) return null
  return {
    text:['Заявку №'+request.id+' передано команді.','«'+p.title+'» · '+summary(p),
      'Навчальний проєкт. Запису на прийом та оплати немає.'].join('\n'),
    reply_markup:{inline_keyboard:[[back]]}
  }
}
