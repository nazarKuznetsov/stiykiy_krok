import {menu,ownerView} from '../crm.js'
import {packagePrompt,confirmPackage} from '../packages.js'
const origin = 'https://stiikyi-krok.pages.dev'
const codePattern = /^[A-Za-z0-9_-]{43}$/
const encoder = new TextEncoder()
const reply = (status, data={})=>Response.json(data,{status,headers:{
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
}})
async function digest(text) {
  const hash = await crypto.subtle.digest('SHA-256',encoder.encode(text))
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
function sameSecret(given,expected) {
  if (given.length!==expected.length) return false
  let diff=0
  for(let i=0;i<expected.length;i++) diff |= given.charCodeAt(i)^expected.charCodeAt(i)
  return diff===0
}
async function telegram(token,method,data={}) {
  const response = await fetch('https://api.telegram.org/bot'+token+'/'+method,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),
    signal:AbortSignal.timeout(8000),redirect:'manual'
  })
  if (!response.ok) throw Object.assign(Error('Telegram unavailable'),{status:response.status})
  const result=await response.json()
  if (!result.ok) throw Error('Telegram rejected request')
  return result.result
}
async function openInvite(env,code,secret) {
  if (typeof code!=='string' || !codePattern.test(code)) return reply(410)
  const found=await env.TELEGRAM_DB.prepare(
    'SELECT slot FROM telegram_slots WHERE invite_hash=? AND chat_id IS NULL AND expires_at>unixepoch()'
  ).bind(await digest(code)).first()
  if (!found) return reply(410)
  const token=env.TELEGRAM_BOT_TOKEN
  const url=origin+'/api/telegram'
  let step='getMe'
  try {
    const bot=await telegram(token,step)
    if (!bot.is_bot || !/^[A-Za-z0-9_]+$/.test(bot.username||'')) return reply(502,{step})
    step='getWebhookInfo'
    const hook=await telegram(token,step)
    if (hook.url && hook.url!==url) return reply(409)
    step='setWebhook'
    await telegram(token,step,{url,secret_token:secret,allowed_updates:['message','callback_query']})
    return reply(200,{username:bot.username})
  } catch (error) {
    // Only a valid invitation can see the failed step. Never echo Telegram URLs or bodies.
    return reply(502,{step,status:Number.isInteger(error.status)?error.status:0})
  }
}
async function handleUpdate(env,body) {
  const db=env.TELEGRAM_DB
  const query=body?.callback_query
  const message=query ? query.message : body?.message
  const sender=query ? query.from : message?.from
  const id=message?.chat?.id
  if (message?.chat?.type!=='private' || !Number.isSafeInteger(id) || id<1 ||
      sender?.id!==id || sender.is_bot!==false) return reply(200)
  const send=content=>reply(200,{method:'sendMessage',chat_id:id,protect_content:true,...content})
  // Both visitors and owners can follow a package link. CRM actions stay owner-only.
  if (!query && message.text?.startsWith('/start pkg_')) {
    return send(packagePrompt(message.text.slice('/start pkg_'.length)))
  }
  if (query && typeof query.data==='string' && query.data.startsWith('pkg:')) {
    if (!Number.isSafeInteger(message.message_id) || !Number.isSafeInteger(message.date)) return reply(200)
    await telegram(env.TELEGRAM_BOT_TOKEN,'answerCallbackQuery',{callback_query_id:query.id}).catch(()=>{})
    // Repeated starts in the same 10-minute window share a request. Redelivery
    // always uses the original message date, even after that window closes.
    const event=await digest(['package',env.TELEGRAM_BOT_TOKEN,id,query.data,Math.floor(message.date/600)].join('/'))
    const page=await confirmPackage(db,query,event,body=>telegram(env.TELEGRAM_BOT_TOKEN,'sendMessage',body))
    return page ? reply(200,{method:'editMessageText',chat_id:id,message_id:message.message_id,...page}) : reply(200)
  }
  const code=!query && message.text?.match(/^\/start ([A-Za-z0-9_-]{43})$/)?.[1]
  if (!code) {
    if (!query && !message.text) return reply(200)
    const owner=await db.prepare("SELECT slot FROM telegram_slots WHERE chat_id=? AND slot IN ('owner','father')")
      .bind(String(id)).first()
    if (!owner) {
      if (query) return reply(200,{method:'answerCallbackQuery',callback_query_id:query.id,text:'Доступ лише для власників.'})
      return send({text:'Вітаємо у «Стійкому кроці»! Пройдіть опитування та збережіть пам’ятку. Не надсилайте особисті дані в чат.',
        reply_markup:{inline_keyboard:[[{text:'Відкрити сайт',url:origin}]]}})
    }
    if (!query) {
      // Upgrade a previously message-only webhook without replacing a different URL.
      if (message.text==='/start') {
        const hook=await telegram(env.TELEGRAM_BOT_TOKEN,'getWebhookInfo')
        if (hook.url===origin+'/api/telegram' && hook.allowed_updates &&
            !hook.allowed_updates.includes('callback_query')) {
          await telegram(env.TELEGRAM_BOT_TOKEN,'setWebhook',{url:hook.url,
            secret_token:await digest('stiikyi-krok/telegram/v1/'+env.TELEGRAM_BOT_TOKEN),
            allowed_updates:['message','callback_query']})
        }
      }
      return send(menu())
    }
    await telegram(env.TELEGRAM_BOT_TOKEN,'answerCallbackQuery',{callback_query_id:query.id}).catch(()=>{})
    const page=await ownerView(env,owner.slot,query.data)
    if (query.data?.startsWith('set:') && message.message_id) {
      return reply(200,{method:'editMessageText',chat_id:id,message_id:message.message_id,
        text:page.text,reply_markup:page.reply_markup})
    }
    return send(page)
  }
  // Check and consume in one write, including concurrent starts from both links.
  const result=await db.prepare(`UPDATE telegram_slots SET chat_id=?,invite_hash=NULL
    WHERE invite_hash=? AND expires_at>unixepoch() AND chat_id IS NULL
    AND NOT EXISTS (SELECT 1 FROM telegram_slots WHERE chat_id=?)`)
    .bind(String(id),await digest(code),String(id)).run()
  const text=result.meta.changes===1
    ? 'Готово! Цей чат підключено до «Стійкого кроку».'
    : 'Запрошення недійсне, вже використане або цей чат уже підключено.'
  return send(result.meta.changes===1 ? {...menu(),text:text+'\n'+menu().text} : {text})
}
export async function onRequest({request,env}) {
  if (request.method!=='POST') return reply(405)
  if (new URL(request.url).origin!==origin) return reply(403)
  if (!env.TELEGRAM_BOT_TOKEN?.trim() || !env.TELEGRAM_DB) return reply(503)
  env={...env,TELEGRAM_BOT_TOKEN:env.TELEGRAM_BOT_TOKEN.trim()}
  const secret=await digest('stiikyi-krok/telegram/v1/'+env.TELEGRAM_BOT_TOKEN)
  const header=request.headers.get('X-Telegram-Bot-Api-Secret-Token')
  if (header!==null ? !sameSecret(header,secret) : request.headers.get('Origin')!==origin) return reply(403)
  if (request.headers.get('Content-Type')?.split(';')[0]!=='application/json') return reply(415)
  const limit=header?65536:256
  if (Number(request.headers.get('Content-Length'))>limit) return reply(413)
  let body
  try {
    const raw=await request.text()
    if (raw.length>limit) return reply(413)
    body=JSON.parse(raw)
  } catch { return reply(400) }
  try {
    return header ? await handleUpdate(env,body) : await openInvite(env,body?.code,secret)
  } catch { return reply(502) }
}
