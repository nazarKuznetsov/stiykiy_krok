const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const page=await browser.newPage()
 const hits=[],errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const origin='https://stiikyi-krok.pages.dev'
 await page.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),p=url.pathname
  if(url.origin!==origin) return r.abort()
  if(p==='/api/events'){
   if(req.method()==='POST') {
    hits.push(req.postData())
    if(req.headers().referer) errors.push('referer')
   }
   return r.fulfill({json:{enabled:true}})
  }
  if(p==='/api/callback') return r.fulfill({json:{enabled:true}})
  if(!['/','/style.css','/app.js','/glass.js'].includes(p))return r.abort()
  return r.fulfill({path:'site'+(p==='/'?'/index.html':p)})
 })
 await page.goto(origin)
 await page.click('#start')
 for(let i=0;i<8;i++)await page.click('#no')
 await page.waitForSelector('#callbackLink')
 const link=page.locator('#callbackLink')
 assert.equal(await link.getAttribute('href'),'callback.html')
 assert.equal(await link.getAttribute('target'),'_blank')
 assert(await page.locator('#contactForm').isHidden())
 const rim=()=>link.evaluate(a=>getComputedStyle(a,'::before').animationName)
 await page.emulateMedia({reducedMotion:'no-preference'})
 assert.notEqual(await rim(),'none')
 await page.emulateMedia({reducedMotion:'reduce'})
 assert.equal(await rim(),'none')
 await page.setViewportSize({width:320,height:780})
 await page.click('#size')
 assert(await link.evaluate(a=>a.scrollWidth<=a.clientWidth && document.documentElement.scrollWidth<=innerWidth))
 await page.evaluate(()=>{for(const id of ['download','callbackLink']){
  const a=document.getElementById(id)
  a.addEventListener('click',e=>e.preventDefault())
  a.click()
  a.click()
 }})
 await page.waitForLoadState('networkidle')
 assert.deepEqual(errors,[])
 assert.deepEqual(hits.sort(),['contact','finish','pdf','start','visit'])
 console.log('PASS isolated site events, deduplication and no referrer')

 // Exercise the real form with local responses only. Never send a request to the CRM.
 const form=await browser.newPage()
 form.on('pageerror',e=>errors.push(e.message))
 const attempts=[]
 let widgetReferrer
 await form.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url())
  if(url.origin==='https://js.hcaptcha.com') widgetReferrer=req.headers().referer
  if(url.origin==='https://js.hcaptcha.com') return r.fulfill({contentType:'application/javascript',body:`
   window.hcaptcha={
    render(id,options){
      const box=document.getElementById(id)
      box.innerHTML='<button type="button">Test</button>'
      box.onclick=()=>options.callback('x'.repeat(3500))
      window.expire=options['expired-callback']
      return 0
    },
    getResponse(){return ''},
    reset(){}
   }
   window.renderCallbackCaptcha()
  `})
  if(url.origin!==origin)return r.abort()
  if(url.pathname==='/api/callback'){
   if(req.method()==='GET')return r.fulfill({json:{enabled:true,siteKey:'test'}})
   attempts.push({origin:req.headers().origin,length:req.postDataJSON().token.length})
   if(attempts.length===1)return r.fulfill({status:400,json:{ok:false,field:'phone'}})
   if(attempts.length===2)return r.fulfill({status:403,json:{ok:false,reason:'captcha_expired'}})
   if(attempts.length===3)return r.fulfill({status:503,json:{ok:false,reason:'captcha_config'}})
   return r.fulfill({json:{ok:true}})
  }
  if(!['/callback.html','/callback.js','/callback.css','/style.css'].includes(url.pathname))return r.abort()
  return r.fulfill({path:'site'+url.pathname})
 })
 await form.goto(origin+'/callback.html')
 const submit=form.locator('button[type=submit]')
 const phone=form.locator('[name=phone]')
 await phone.fill('123')
 await form.check('[name=consent]')
 assert(await submit.isDisabled())
 await form.click('#captcha button')
 assert.equal(widgetReferrer,origin+'/','The widget must receive just the site origin')
 await form.evaluate(()=>window.expire())
 assert(await submit.isDisabled())
 await form.click('#captcha button')
 await submit.click()
 await form.waitForSelector('[name=phone][aria-invalid=true]',{timeout:3000})
 assert(await submit.isEnabled())
 await phone.fill('+380 50 000 00 00')
 assert.equal(await form.innerText('#error'),'')
 await submit.click()
 await form.getByRole('alert').filter({hasText:'Час дії'}).waitFor({timeout:3000})
 assert(await submit.isDisabled())
 await form.click('#captcha button')
 await submit.click()
 await form.getByRole('alert').filter({hasText:'налаштування'}).waitFor({timeout:3000})
 assert.doesNotMatch(await form.innerText('#error'),/Повторіть/)
 assert(await submit.isDisabled())
 assert.equal(await phone.inputValue(),'+380 50 000 00 00')
 await form.reload()
 await phone.fill('+380 50 000 00 00')
 await form.check('[name=consent]')
 await form.click('#captcha button')
 await submit.click()
 await form.locator('#callback').waitFor({state:'hidden',timeout:3000})
 assert.match(await form.innerText('#feedback'),/надіслано/)
 assert.deepEqual(attempts,Array(4).fill({origin,length:3500}))
 assert.deepEqual(errors,[])
 console.log('PASS isolated callback form, correction, hCaptcha retry and success')
 }finally{await browser.close()}
})()
