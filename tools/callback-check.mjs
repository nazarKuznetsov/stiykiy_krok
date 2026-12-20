import assert from 'node:assert/strict'
import {onRequest} from '../functions/api/callback.js'

const origin = 'https://stiikyi-krok.pages.dev'
const bindings = {
  CALLBACK_ENABLED:'true', TURNSTILE_SITE_KEY:'public-test', TURNSTILE_SECRET_KEY:'test-only',
  TELEGRAM_BOT_TOKEN:'test-only', TELEGRAM_DB:database(['1','2'])
}
function database(ids) {
  return {prepare:()=>({
    all:async()=>({results:ids.map((chat_id,i)=>({chat_id,slot:i?'father':'owner'}))}),
    first:async()=>({id:42}),bind:()=>({run:async()=>({meta:{changes:1}})})
  })}
}
const data = {name:'Тест', phone:'050 000 00 00', time:'morning', consent:true, token:'test+token&check='}
let expectedToken=data.token
const captcha = {success:true, hostname:'stiikyi-krok.pages.dev'}
let verified = captcha, delivered = true
const calls = []
globalThis.fetch = async (url, options) => {
  assert.equal(options.redirect,"manual")
  if(url === 'https://api.hcaptcha.com/siteverify') {
    assert.equal(options.method,'POST')
    assert.equal(options.headers['Content-Type'],'application/x-www-form-urlencoded')
    const fields=Object.fromEntries(new URLSearchParams(options.body))
    assert.deepEqual(fields,{secret:'test-only',sitekey:'public-test',response:expectedToken})
    calls.push([url])
    return Response.json(verified)
  }
  calls.push([url,JSON.parse(options.body)])
  assert.equal(url,'https://api.telegram.org/bottest-only/sendMessage')
  return Response.json({result:{message_id:7},ok:delivered===true || delivered===calls.at(-1)[1].chat_id})
}
function invoke(body, env=bindings, source=origin, site='same-origin') {
  const request = new Request(origin+'/api/callback',body ? {
    method:'POST',headers:{origin:source,'sec-fetch-site':site,'content-type':'application/json'},body:JSON.stringify(body)
  }:undefined)
  return onRequest({request,env})
}
for(const key of Object.keys(bindings)) {
  const incomplete = {...bindings, [key]:undefined}
  assert.deepEqual(await (await invoke(null,incomplete)).json(),{enabled:false})
  assert.equal((await invoke(data,incomplete)).status,403)
}
assert.equal((await invoke(data,{...bindings,CALLBACK_ENABLED:'false'})).status,403)
for(const ids of [[],['1'],['1','1']]){
  const env={...bindings,TELEGRAM_DB:database(ids)}
  assert.deepEqual(await (await invoke(null,env)).json(),{enabled:false})
  assert.equal((await invoke(data,env)).status,403)
}
assert.deepEqual(await (await invoke()).json(),{enabled:true,siteKey:'public-test'})
assert.equal((await invoke(data,bindings,'https://invalid.example')).status,403)
for(const patch of [{consent:false},{name:'name\nline'},{time:'bad'},{phone:'123'},{token:''},{answers:[1]}]){
  assert.equal((await invoke({...data,...patch})).status,400)
}
assert.equal(calls.length,0)
for(const site of ['same-site','cross-site','none']){
  assert.equal((await invoke(data,bindings,origin,site)).status,403)
}
assert.equal(calls.length,0)
for(const [proof,reason] of [
  [{success:false,hostname:'stiikyi-krok.pages.dev'},'captcha_unavailable'],
  [{success:'true'},'captcha_unavailable'],
  [{success:false,'error-codes':['invalid-input-response']},'captcha_invalid'],
  [{success:false,'error-codes':['invalid-input-secret']},'captcha_config'],
  [{success:false,'error-codes':['sitekey-secret-mismatch']},'captcha_config'],
  [{success:false,'error-codes':['missing-remoteip']},'captcha_network'],
  [{success:false,'error-codes':['expired-input-response']},'captcha_expired'],
  [{success:false,'error-codes':['already-seen-response']},'captcha_used'],
  [{success:false,'error-codes':['unexpected']},'captcha_unavailable']
]){
  verified=proof
  const res=await invoke(data)
  assert.equal(res.ok,false)
  assert.deepEqual(await res.json(),{ok:false,reason})
}
assert(calls.every(([url])=>url==='https://api.hcaptcha.com/siteverify'))
assert.equal((await (await invoke(data,bindings,'null')).json()).reason,'origin')
assert.equal((await (await invoke(data,{...bindings,CALLBACK_ENABLED:'false'})).json()).reason,'closed')
// Domain allowlisting and the expected sitekey are enforced by hCaptcha.
for(const proof of [{success:true},{success:true,hostname:'not-provided'},{success:true,hostname:'pages.dev'}]){
  verified=proof
  assert.equal((await invoke(data)).status,200)
}
verified=captcha
assert.equal((await invoke(data)).status,200)
assert.deepEqual(calls.slice(-2).map(c=>c[1].chat_id),['1','2'])
assert.match(calls.at(-1)[1].text,/\+380500000000/)
assert.doesNotMatch(calls.at(-1)[1].text,/token|consent|answers/)
for(const [phone,length] of [['+380500000000',3000],['+380 50 000 0000',5500],['+380\u00a050\u202f000 00 00',2500]]){
  expectedToken='x'.repeat(length)
  const response=await invoke({...data,name:'Test User',phone,token:expectedToken})
  assert.equal(response.status,200)
  assert.match(calls.at(-1)[1].text,/\+380500000000/)
}
expectedToken=data.token
const before=calls.length
assert.equal((await invoke({...data,token:'x'.repeat(17000)})).status,413)
for(const [field,value] of [['name','123'],['phone','+380 123'],['token',' ']]){
  const response=await invoke({...data,[field]:value})
  assert.equal(response.status,400)
  assert.equal((await response.json()).field,field)
}
assert.equal(calls.length,before)
delivered='2'
assert.equal((await invoke(data)).status,200)
delivered=false
assert.equal((await invoke(data)).status,502)
globalThis.fetch=async()=>{throw Error('offline')}
assert.equal((await invoke(data)).status,502)
console.log('PASS callback feature flag, validation, hCaptcha, Telegram payload and failures (mocked network)')
