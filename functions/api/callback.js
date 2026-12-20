import {notifyOwners} from '../crm.js'
const origin = 'https://stiikyi-krok.pages.dev'
// Bound the entire request, including the variable-length hCaptcha response.
const maxBytes = 16 * 1024
const times = new Map([
  ['any','У будь-який час'], ['morning','Вранці'], ['day','Удень'], ['evening','Увечері']
])
const reply = (status, data={ok:false}) => Response.json(data, {
  status, headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
})
const reject = (status,reason) => reply(status,{ok:false,reason})

// Expose only fixed categories, never the upstream payload or the user's token.
function captchaFailure(proof) {
  // The key's domain allowlist is applied before token issuance. Siteverify
  // checks that same key below. Its browser-reported hostname is telemetry.
  if (proof?.success===true) return null
  const codes = new Set(Array.isArray(proof?.['error-codes']) ? proof['error-codes'] : [])
  if (['sitekey-secret-mismatch','invalid-input-secret','missing-input-secret','not-using-dummy-passcode'].some(c=>codes.has(c))) {
    return reject(503,'captcha_config')
  }
  if (codes.has('missing-remoteip') || codes.has('invalid-remoteip')) return reject(503,'captcha_network')
  if (codes.has('expired-input-response')) return reject(403,'captcha_expired')
  if (codes.has('already-seen-response')) return reject(403,'captcha_used')
  if (codes.has('invalid-input-response') || codes.has('missing-input-response')) return reject(403,'captcha_invalid')
  return reject(403,'captcha_unavailable')
}

function validContact(body) {
  if (!body || typeof body !== 'object' ||
      Object.keys(body).some(k=>!['name','phone','time','consent','token'].includes(k))) return
  const {name,phone,time,consent,token} = body
  if (consent !== true || !times.has(time)) return
  if (typeof name !== 'string' || name.length>60 || !/^[\p{L}\p{M} ’ʼ'.-]*$/u.test(name)) return {field:'name'}
  if (typeof phone !== 'string' || phone.length>32) return {field:'phone'}
  let number = phone.replace(/[ \u00a0\u202f()-]/g,'')
  if (/^0\d{9}$/.test(number)) number = '+38'+number
  if (/^380\d{9}$/.test(number)) number = '+'+number
  if (!/^\+[1-9]\d{8,14}$/.test(number) || (number.startsWith('+380') && number.length!==13)) return {field:'phone'}
  if (typeof token !== 'string' || !token.trim()) return {field:'token'}
  return {name:name.trim(),number,time:times.get(time),token}
}

async function post(url,body) {
  const encoded = body instanceof URLSearchParams
  const res = await fetch(url,{
    method:'POST', headers:{'Content-Type':encoded?'application/x-www-form-urlencoded':'application/json'},
    body:encoded?body.toString():JSON.stringify(body),
    signal:AbortSignal.timeout(8000),redirect:'manual'
  })
  if (!res.ok) throw Error('Upstream unavailable')
  return res.json()
}

// The existing Pages secrets contain hCaptcha keys under their original names.
async function recipients(request,env) {
  if (env.CALLBACK_ENABLED!=='true' || new URL(request.url).origin!==origin ||
      !env.TELEGRAM_DB || ![env.TURNSTILE_SITE_KEY,env.TURNSTILE_SECRET_KEY,env.TELEGRAM_BOT_TOKEN]
        .every(v=>typeof v==='string' && v.trim())) return []
  try {
    // Keep the form closed until the existing database has been upgraded.
    await env.TELEGRAM_DB.prepare('SELECT owner_message,father_message FROM crm_requests LIMIT 0').all()
    const {results}=await env.TELEGRAM_DB.prepare(
      'SELECT slot,chat_id FROM telegram_slots WHERE chat_id IS NOT NULL ORDER BY slot'
    ).all()
    const chats=results.filter(row=>/^[1-9]\d*$/.test(row.chat_id))
    return new Set(chats.map(row=>row.chat_id)).size===2 ? chats : []
  } catch { return [] }
}

export async function onRequest({request,env}) {
  const chats=await recipients(request,env)
  const enabled=chats.length===2
  if (request.method==='GET') return reply(200,enabled ? {enabled,siteKey:env.TURNSTILE_SITE_KEY.trim()} : {enabled:false})
  if (request.method!=='POST') return reply(405)
  if (!enabled) return reject(403,'closed')
  const site = request.headers.get('Sec-Fetch-Site')
  if (request.headers.get('Origin')!==origin || (site!==null && site!=='same-origin')) return reject(403,'origin')
  if (request.headers.get('Content-Type')?.split(';')[0]!=='application/json') return reply(415)
  const size = Number(request.headers.get('Content-Length'))
  if (size>maxBytes) return reply(413)
  let contact
  try {
    const raw = await request.arrayBuffer()
    if (raw.byteLength>maxBytes) return reply(413)
    contact = validContact(JSON.parse(new TextDecoder().decode(raw)))
  } catch { return reply(400) }
  if (!contact) return reply(400)
  if (contact.field) return reply(400,{ok:false,field:contact.field})
  try {
    const proof = await post('https://api.hcaptcha.com/siteverify',new URLSearchParams({
      secret:env.TURNSTILE_SECRET_KEY.trim(),sitekey:env.TURNSTILE_SITE_KEY.trim(),response:contact.token
    }))
    const failure = captchaFailure(proof)
    if (failure) return failure
  } catch { return reject(502,'captcha_unavailable') }
  try {
    const db=env.TELEGRAM_DB
    const {id}=await db.prepare('INSERT INTO crm_requests DEFAULT VALUES RETURNING id').first()
    const text = ['Заявка на зворотний дзвінок №'+id,contact.name,contact.number,contact.time].filter(Boolean).join('\n')
    const sent=await notifyOwners(db,chats,id,text,async body=>{
      const response=await post('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN.trim()+'/sendMessage',body)
      return response.ok && response.result
    })
    return sent ? reply(200,{ok:true}) : reply(502)
  } catch { return reply(502) }
}
