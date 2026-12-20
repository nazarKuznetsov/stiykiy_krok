const form = document.getElementById('callback')
const feedback = document.getElementById('feedback')
const error = document.getElementById('error')
const submit = form.querySelector('button')
let widget, sending = false
const unavailable = 'Зараз заявки не приймаються. Опитування та пам’ятка залишаються доступними.'
const retry = 'Не вдалося виконати перевірку. Оновіть сторінку й спробуйте ще раз.'

async function openForm() {
  if (location.hostname !== 'stiikyi-krok.pages.dev') return feedback.textContent = unavailable
  try {
    const res = await fetch('/api/callback',{cache:'no-store',signal:AbortSignal.timeout(8000)})
    const config = await res.json()
    if (!res.ok || config.enabled !== true || !config.siteKey) return feedback.textContent = unavailable
    feedback.textContent = 'Відповіді на запитання та PDF не надсилаються. Форму захищає hCaptcha.'
    form.hidden = false
    const script = document.createElement('script')
    script.src = 'https://js.hcaptcha.com/1/api.js?onload=renderCallbackCaptcha&render=explicit&hl=uk'
    script.onerror = () => { error.textContent = retry }
    window.renderCallbackCaptcha = () => {
      widget = hcaptcha.render('captcha',{
        sitekey:config.siteKey,
        size:form.clientWidth<310?'compact':'normal',
        callback:() => { submit.disabled = sending; if (error.textContent===retry) error.textContent='' },
        'expired-callback':() => { submit.disabled = true },
        'error-callback':() => { submit.disabled = true; error.textContent = retry }
      })
    }
    document.head.append(script)
  } catch { feedback.textContent = 'Не вдалося завантажити форму. Оновіть сторінку.' }
}

form.onsubmit = async event => {
  event.preventDefault()
  if (sending || submit.disabled || widget == null) return
  const fields = form.elements
  const data = {
    name:fields.namedItem('name').value.trim(), phone:fields.phone.value,
    time:fields.time.value,consent:fields.consent.checked,token:hcaptcha.getResponse(widget)
  }
  sending = true
  submit.disabled = true
  submit.textContent = 'Надсилаємо…'
  error.textContent = ''
  try {
    const res = await fetch('/api/callback',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data),signal:AbortSignal.timeout(20000)
    })
    if (res.status===400) error.textContent = 'Перевірте ім’я та номер. Для іноземного номера вкажіть код країни з плюсом.'
    else if (res.status===403) error.textContent = 'Заявку не прийнято. Оновіть сторінку й повторіть перевірку.'
    else if (res.ok && (await res.json()).ok===true) {
      form.reset()
      form.hidden = true
      feedback.textContent = 'Дякуємо! Заявку на дзвінок надіслано.'
      return
    } else throw Error()
  } catch { error.textContent = 'Немає підтвердження доставки. Спробуйте пізніше.' }
  sending = false
  submit.textContent = 'Надіслати заявку'
  hcaptcha.reset(widget)
}
openForm()
