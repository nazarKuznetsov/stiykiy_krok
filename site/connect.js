async function connect() {
  const code=location.hash.slice(1)
  history.replaceState(null,'',location.pathname)
  const status=document.querySelector('[role=status]')
  const invalid='Посилання недійсне, вже використане або термін його дії минув.'
  if (!/^[A-Za-z0-9_-]{43}$/.test(code)) return status.textContent=invalid
  try {
    const response=await fetch('/api/telegram',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code}),
      credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)
    })
    if (response.status===410) return status.textContent=invalid
    if ([409,503].includes(response.status)) {
      status.textContent='Бот ще не налаштований. Спробуйте відкрити початкове посилання пізніше.'
      return
    }
    if (!response.ok) throw Error()
    const {username}=await response.json()
    if (!/^[A-Za-z0-9_]+$/.test(username||'')) throw Error()
    const link=document.querySelector('a')
    link.href='https://t.me/'+username+'?start='+code
    link.hidden=false
    status.textContent='Натисніть «Старт» у чаті бота. Якщо Telegram не відкрився, скористайтеся кнопкою.'
    location.replace(link.href)
  } catch {
    status.textContent='Не вдалося відкрити Telegram. Спробуйте ще раз за початковим посиланням.'
  }
}
// A second invitation opened in this tab can change only the fragment.
window.addEventListener('hashchange',()=>location.reload())
connect()
