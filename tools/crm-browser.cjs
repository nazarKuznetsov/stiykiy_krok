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
 }finally{await browser.close()}
})()
