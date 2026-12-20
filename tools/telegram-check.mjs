import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash, randomBytes} from 'node:crypto'
import {onRequest} from '../functions/api/telegram.js'
import {onRequest as callback} from '../functions/api/callback.js'

const origin='https://stiikyi-krok.pages.dev'
const db = new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('../tools/telegram.sql',import.meta.url),'utf8'))
const env = {CALLBACK_ENABLED:'false', TELEGRAM_BOT_TOKEN:'test-only', TELEGRAM_DB:{
  async batch(statements) {
    db.exec('BEGIN')
    try {
      const results=statements.map(s=>({results:s.rows()}))
      db.exec('COMMIT')
      return results
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  },
  prepare(sql) {
    const stmt=db.prepare(sql)
    const bind=(...args)=>({
      rows:()=>stmt.all(...args),
      first:async()=>stmt.get(...args),
      all:async()=>({results:stmt.all(...args)}),
      run:async()=>({meta:stmt.run(...args)})
    })
    return {bind,...bind()}
  }
}}
const invite=()=>randomBytes(32).toString('base64url')
const first=invite(), second=invite()
for(const [slot,code] of [['owner',first],['father',second]]){
  db.prepare('INSERT INTO telegram_slots(slot,invite_hash,expires_at) VALUES (?,?,unixepoch()+60)')
    .run(slot,createHash('sha256').update(code).digest('hex'))
}
let hook='', secret='', calls=0
globalThis.fetch=async (url,options)=>{
  calls++
  const method=url.split('/').pop()
  let result
  if(method==='getMe')result={username:'ExampleTestBot',is_bot:true}
  else if(method==='getWebhookInfo') result={url:hook}
  else {
    assert.equal(method,'setWebhook')
    const body=JSON.parse(options.body)
    assert.equal(body.url,origin+'/api/telegram')
    assert.deepEqual(body.allowed_updates,['message','callback_query'])
    hook=body.url
    secret=body.secret_token
    result=true
  }
  return Response.json({ok:true,result})
}
function invoke(body,headers={},bindings=env,url=origin){
  const request=new Request(url+'/api/telegram',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
  return onRequest({request,env:bindings})
}
const open=code=>invoke({code},{origin})
const start=(code,id,type='private',key=secret)=>invoke({message:{chat:{id,type},from:{id,is_bot:false},text:'/start '+code}}, {'X-Telegram-Bot-Api-Secret-Token':key})
const count=()=>db.prepare('SELECT count(chat_id) n FROM telegram_slots').get().n
assert.equal((await invoke({code:first},{origin},{...env,TELEGRAM_BOT_TOKEN:''})).status,503)
assert.equal((await invoke({code:first},{origin:'https://other.example'})).status,403)
assert.equal((await invoke({code:first},{origin},env,'https://preview.example')).status,403)
assert.equal((await open(invite())).status,410)
assert.equal(calls,0)
const normalFetch=globalThis.fetch
globalThis.fetch=async(url,options)=>{
  assert.equal(options.redirect,'manual')
  return new Response(null,{status:302,headers:{Location:'https://invalid.example'}})
}
assert.deepEqual(await (await open(first)).json(),{step:'getMe',status:302})
globalThis.fetch=async()=>new Response(null,{status:401})
assert.deepEqual(await (await open(first)).json(),{step:'getMe',status:401})
globalThis.fetch=normalFetch
hook='https://other.example/webhook'
assert.equal((await open(first)).status,409)
assert.equal(hook,'https://other.example/webhook')
hook=''
for(const code of [first,first,second]){
  assert.deepEqual(await (await open(code)).json(),{username:'ExampleTestBot'})
}
assert.ok(secret.length>=32)
assert.equal((await start(first,1,'private','bad')).status,403)
await start(first,1,'group')
await start(invite(),1)
assert.equal(count(),0)
const raced=await Promise.all([start(first,1),start(first,2)])
assert.equal(count(),1)
assert.equal((await open(first)).status,410)
const winner=db.prepare('SELECT chat_id FROM telegram_slots WHERE slot=?').get('owner').chat_id
await start(second,Number(winner))
assert.equal(count(),1)
db.exec("UPDATE telegram_slots SET expires_at=unixepoch()-1 WHERE slot='father'")
assert.equal((await open(second)).status,410)
await start(second,3)
assert.equal(count(),1)
db.exec("UPDATE telegram_slots SET expires_at=unixepoch()+60 WHERE slot='father'")
assert.equal((await (await start(second,3)).json()).method,'sendMessage')
assert.equal(count(),2)
assert.equal(db.prepare('SELECT count(invite_hash) n FROM telegram_slots').get().n,0)
const request=new Request(origin+'/api/callback')
assert.deepEqual(await (await callback({request,env})).json(),{enabled:false})
assert.equal((await callback({request:new Request(request,{method:'POST',headers:{origin}}),env})).status,403)
console.log('PASS two distinct private chats, duplicate starts, expiry, hook protection and disabled callbacks')

const update=async body=>(await invoke(body,{'X-Telegram-Bot-Api-Secret-Token':secret})).json()
const user=id=>({id,is_bot:false})
const chat=id=>({id,type:'private'})
const menu=id=>update({message:{chat:chat(id),from:user(id),text:'/start'}})
const owners=[Number(winner),3]
for(const id of owners) assert.match((await menu(id)).text,/Панель власника/)
assert.doesNotMatch((await menu(4)).text,/Панель власника/)

import {onRequest as events} from '../functions/api/events.js'
const click=(id,data,peer=id)=>update({callback_query:{
  id:'q',from:user(id),message:{chat:chat(peer),message_id:900},data
}})
const saved=()=>db.prepare('SELECT * FROM crm_requests WHERE id=1').get()
Object.assign(env,{CALLBACK_ENABLED:'true',TURNSTILE_SITE_KEY:'public-test',TURNSTILE_SECRET_KEY:'test-only'})
const contact={name:'Тест',phone:'0500000000',time:'day',consent:true,token:'test'}
const submit=()=>callback({env,request:new Request(origin+'/api/callback',{
  method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(contact)
})})
const messages=[]
let delivery=true
globalThis.fetch=async (url,options)=>{
  if(url==='https://api.hcaptcha.com/siteverify') return Response.json({success:true,hostname:new URL(origin).hostname})
  if(url.endsWith('/answerCallbackQuery')) return Response.json({ok:true,result:true})
  const body=JSON.parse(options.body)
  messages.push(body)
  return Response.json({ok:delivery===true||delivery===body.chat_id,result:{message_id:100+Number(body.chat_id)}})
}
assert.equal((await submit()).status,200)
assert.equal(messages.length,2)
assert.ok(messages.every(m=>m.protect_content && m.reply_markup.inline_keyboard[0][0].callback_data==='card:1'))
assert.doesNotMatch(JSON.stringify(saved()),/Тест|500000000/)
for(const id of owners) {
  assert.equal((await click(id,'card:1')).reply_parameters.message_id,100+id)
  assert.match((await click(id,'list:new:0')).reply_markup.inline_keyboard[0][0].text,/#1 /)
}
const pay='set:1:0:pay'
assert.equal((await click(4,pay)).method,'answerCallbackQuery')
assert.deepEqual(await click(4,pay,owners[0]),{})
assert.equal(saved().paid,0)
assert.match((await click(3,pay)).text,/Оплачено/)
assert.match((await click(owners[0],'set:1:0:done')).text,/вже змінено/)
assert.equal(saved().stage,'new')
assert.match((await click(owners[0],'set:1:1:later')).text,/Передзвонити/)
assert.equal(saved().paid,1)
assert.equal(saved().changed_by,'owner')
assert.match((await click(3,'list:new:0')).text,/немає/)
assert.match((await click(3,'list:paid:0')).reply_markup.inline_keyboard[0][0].text,/#1 /)
await click(3,'set:1:2:unpay')
assert.equal(saved().paid,0)
assert.equal(saved().stage,'later')
delivery=String(owners[0])
assert.equal((await submit()).status,200)
assert.match((await click(3,'card:2')).text,/інший власник/)
delivery=false
assert.equal((await submit()).status,502)
assert.match((await click(3,'card:3')).text,/не знайдено/)
const config=async ()=>(await events({env,request:new Request(origin+'/api/events')})).json()
assert.deepEqual(await config(),{enabled:false})
const hit=(body,source=origin)=>events({env,request:new Request(origin+'/api/events',{method:'POST',headers:{origin:source,'Content-Length':String(body.length)},body})})
assert.equal((await hit('visit')).status,403)
env.CRM_STATS='true'
assert.deepEqual(await config(),{enabled:true})
assert.equal((await hit('visit','https://other.example')).status,403)
assert.equal((await hit('answers')).status,400)
for(const name of ['visit','visit','start','finish','pdf','contact']) assert.equal((await hit(name)).status,204)
const report=(await click(3,'stats:7')).text
assert.match(report,/Відкриття сайту · 2/)
assert.match(report,/Заявки за цей період · 2/)
console.log('PASS owner/customer access, intake, shared cards, concurrent edits, payment, partial delivery and counters')

env.CALLBACK_ENABLED='false'
delivery=true
const offers=[
  ['consultation','Перша зустріч','850'],
  ['practice','Рух і рівновага','2 050'],
  ['month','Місяць підтримки','5 650']
]
const website=readFileSync(new URL('../site/index.html',import.meta.url),'utf8').replaceAll('&nbsp;',' ')
const confirm=(id,data,message_id=901,date=1700000000,username='ExampleCustomer')=>update({callback_query:{
  id:'confirm',from:{...user(id),username},message:{chat:chat(id),message_id,date},data
}})
const total=()=>db.prepare('SELECT count(*) n FROM crm_requests').get().n
const before=total()
for (const [i,[key,title,price]] of offers.entries()) {
  const prompt=await (await start('pkg_'+key,4)).json()
  assert.match(prompt.text,/Навчальний/)
  assert(prompt.text.includes(title) && prompt.text.includes(price+' грн'))
  const markup=website.split('data-package="'+key+'"')[1].split('</ul>')[0]
  assert(markup.includes('https://t.me/consultacii_med_bot?start=pkg_'+key+'"'))
  for (const selector of ['<h3>','class="price">','class="schedule">']){
    assert(prompt.text.includes(markup.split(selector)[1].split('<')[0]))
  }
  const data=prompt.reply_markup.inline_keyboard[0][0].callback_data
  assert.equal(total(),before+i)
  const offset=messages.length
  const response=await confirm(4,data,901+i)
  assert.equal(response.method,'editMessageText')
  assert.match(response.text,/передано/)
  assert.equal(messages.length,offset+2)
  for(const sent of messages.slice(offset)) {
    assert(sent.text.includes(title) && sent.text.includes(price+' грн'))
    assert(sent.text.includes('@ExampleCustomer'))
    assert(sent.protect_content)
  }
  assert.equal(total(),before+i+1)
  const number=total()
  for(const id of owners) assert((await click(id,'card:'+number)).text.includes(title))
  assert((await click(3,'list:new:0')).reply_markup.inline_keyboard[0][0].text.includes(title))
  assert.match((await confirm(4,data,901+i)).text,/передано/)
  assert.equal(messages.length,offset+2)
  assert.equal(total(),number)
}
assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM crm_packages').all()),/ExampleCustomer/)
assert.equal((await click(4,'card:4')).method,'answerCallbackQuery')
assert.match((await menu(owners[0])).text,/Панель власника/)
assert.match((await (await start('pkg_month',owners[0])).json()).text,/Місяць підтримки/)
await start('pkg_invalid',4)
await confirm(4,'pkg:unknown')
assert.equal(total(),before+3)
const choice=(await (await start('pkg_practice',5)).json()).reply_markup.inline_keyboard[0][0].callback_data
await confirm(5,choice+'0')
assert.equal(total(),before+3)
delivery=false
assert.match((await confirm(5,choice)).text,/Не вдалося/)
const failedId=total()
assert.match((await click(3,'card:'+failedId)).text,/не знайдено/)
delivery=String(owners[0])
assert.match((await confirm(5,choice)).text,/передано/)
assert.equal(total(),failedId)
assert.match((await click(3,'card:'+failedId)).text,/інший власник/)
delivery=true
const prev=messages.length
await Promise.all([confirm(6,choice,902,1700000000,null),confirm(6,choice,903,1700000001,null)])
assert.equal(total(),failedId+1)
assert.equal(messages.length,prev+2)
assert.equal(messages.at(-1).reply_markup.inline_keyboard[1][0].url,'tg://user?id=6')
assert.match((await click(3,'stats:7')).text,/Заявки за цей період · 7/)
assert.match((await click(3,'set:'+total()+':0:active')).text,/Рух і рівновага/)
console.log('PASS 3 package links, explicit confirmation, duplicate delivery, CRM cards and owner access')
