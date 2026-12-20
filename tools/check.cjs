const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {execFileSync} = require('node:child_process')
const {pathToFileURL} = require('node:url')
const {chromium} = require('playwright')
;(async()=>{
 const url=process.argv[2]||pathToFileURL('site/index.html').href
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage()
 const errors=[], external=[]
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('request',r=>{if(/^https?:/.test(r.url()) && new URL(r.url()).origin!==new URL(url).origin)external.push(r.url())})
 await p.goto(url)
 const click=s=>p.locator(s).click({timeout:3000})
 const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), 'overflow '+p.viewportSize().width)
 const snap=async name=>{
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
   return p.screenshot({path:'.scratch/'+name+'.jpg',quality:92,animations:'disabled',fullPage:true})
 }
 for(const width of [1280,768,430,375,320]){
   await p.setViewportSize({width,height:850})
   await fit()
   await snap('home'+width)
   await click('#size')
   await fit()
   await click('#start')
   await fit()
   await click('#back')
   await click('#size')
 }
 await p.setViewportSize({width:375,height:812})
 await click('#start')
 await snap('question')
 await click('#yes')
 await click('#back')
 await click('#no')
 await p.locator('#yes').dblclick()
 assert.match(await p.locator('#count').innerText(),/3 з 8/)
 await p.keyboard.press('Tab')
 assert.equal(await p.evaluate(()=>document.activeElement.id),'yes')
 await p.keyboard.press('Enter')
 for(let i=3;i<8;i++)await click('#no')
 assert.equal(await p.locator('#list li').count(),2)
 assert.match(await p.innerText('#summary'),/сімейн/)
 assert.match(await p.innerText('#opening'),/нестійк/)
 await snap('result')
 await p.setViewportSize({width:1320,height:840})
 await snap('summary-wide')
 await p.setViewportSize({width:375,height:812})
 await fit()
 if(url.startsWith('http')){
   await p.route('**/pamiatka.pdf',r=>r.fulfill({status:503,body:'Unavailable'}),{times:1})
   await click('#download')
   await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('Не вдалося'),null,{timeout:3000})
 }
 const [d]=await Promise.all([p.waitForEvent('download',{timeout:5000}),click('#download')])
 const verify = (file,expected)=>execFileSync(process.env.PY||'python3',['tools/handout-check.py',file,expected],{stdio:'inherit'})
 await d.saveAs('.scratch/sample.pdf')
 verify('.scratch/sample.pdf','01100000')
 verify('site/pamiatka.pdf','--------')
 await click('#again')
 for(let i=0;i<8;i++)await click('#no')
 const [blank]=await Promise.all([p.waitForEvent('download',{timeout:5000}),click('#download')])
 verify(await blank.path(),'00000000')
 await click('#again')
 await p.evaluate(()=>{
   const tap=id=>document.getElementById(id).click()
   const check=()=>{if(document.documentElement.scrollWidth>innerWidth)throw Error('overflow')}
   for(let mask=0;mask<256;mask++){
     const expected=[]
     for(let i=0;i<8;i++){
       if(mask===0)check()
       if(mask&(1<<i))expected.push(i)
       tap(mask&(1<<i)?'yes':'no')
     }
     const items=[...document.querySelectorAll('#list li')].map(e=>Number(e.dataset.index))
     if(items.join()!=expected.join()||document.getElementById('result').hidden)throw Error('mask '+mask)
     const opener=document.getElementById('opening').textContent
     const title=document.getElementById('resultTitle').textContent
     if(!mask ? opener || !title.includes('не відзначили') : !opener.includes(phrases[expected[0]]))throw Error('opening '+mask)
     if((mask&1) && !title.includes('падіння'))throw Error('fall')
     if(mask===16 && !title.includes('ліки'))throw Error('medicines')
     if(!mask||mask===255)check()
     tap('again')
   }
 })
 await p.reload()
 assert(await p.locator('#start').isVisible())
 await click('#watch')
 await p.waitForFunction(()=>document.querySelector('#movie video').currentTime>0)
 await p.locator('#movie track').evaluate(t=>{t.track.mode='showing'})
 const expectedCaptions=readFileSync('site/media/krok.vtt','utf8').trim().split(/\r?\n\r?\n/).slice(1)
   .map(block=>block.split(/\r?\n/).slice(1).join('\n'))
 assert(expectedCaptions.length>0)
 await p.waitForFunction(()=>document.querySelector('#movie track').readyState===2,null,{timeout:4000})
 const {duration,cues}=await p.locator('#movie video').evaluate(v=>({
   duration:v.duration,
   cues:Array.from(v.querySelector('track').track.cues, c=>({start:c.startTime,end:c.endTime,text:c.text}))
 }))
 assert.equal(duration,26)
 assert.deepEqual(cues.map(c=>c.text),expectedCaptions)
 assert(cues.every((c,i)=>c.start>=(cues[i-1]?.end??0) && c.start<c.end && c.end<=duration))
 await p.locator('#movie video').evaluate((v,last)=>{
   v.pause()
   v.currentTime=(last.start+last.end)/2
 },cues.at(-1))
 await p.waitForFunction(()=>{
   const v=document.querySelector('#movie video')
   return !v.seeking && v.readyState>=2 && v.querySelector('track').track.activeCues?.length===1
 },null,{timeout:8000})
 assert.equal(await p.locator('#movie track').evaluate(t=>t.track.activeCues[0].text),expectedCaptions.at(-1))
 await p.locator('#movie video').evaluate(v=>v.play())
 await p.waitForFunction(()=>document.querySelector('#movie video').ended,null,{timeout:20000})
 assert.deepEqual(errors,[])
 assert.deepEqual(external,[])
 console.log('PASS 256 combinations, back, double click, keyboard, reset, personal PDF, layout, local requests, story captions and timing')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
