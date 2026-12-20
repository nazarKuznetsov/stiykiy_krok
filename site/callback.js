const form = document.getElementById('callback')
const feedback = document.getElementById('feedback')
const error = document.getElementById('error')
const submit = form.querySelector('button')
const captcha = document.getElementById('captcha')
let widget, sending = false, token = ''
const unavailable = 'Зараз заявки не приймаються. Опитування та пам’ятка залишаються доступними.'
const retry = 'Не вдалося виконати перевірку. Оновіть сторінку й спробуйте ще раз.'
const expired = 'Час дії hCaptcha минув. Пройдіть перевірку ще раз. Введені дані збережено у формі.'
const captchaErrors = new Map([
  ['captcha_expired',expired],
  ['captcha_used','Цю перевірку hCaptcha вже використано. Пройдіть нову перевірку.'],
  ['captcha_invalid','hCaptcha відхилила відповідь. Пройдіть перевірку ще раз.'],
  ['captcha_unavailable','Сервіс hCaptcha не підтвердив перевірку. Спробуйте пізніше.']
])
const blockingErrors = new Map([
  ['closed',unavailable],
  ['origin','Не вдалося підтвердити адресу сторінки. Відкрийте форму з сайту «Стійкий крок».'],
  ['captcha_config','Заявку не надіслано через налаштування hCaptcha на сайті. Спробуйте пізніше.'],
  ['captcha_host','hCaptcha повернула інший домен. Заявку не надіслано.'],
  ['captcha_host_unreported','hCaptcha тимчасово приховала домен сайту. Заявку не надіслано. Спробуйте пізніше.'],
  ['captcha_host_missing','У відповіді hCaptcha немає домену сайту. Заявку не надіслано.'],
  ['captcha_network','Помилка мережевих налаштувань hCaptcha. Заявку не надіслано.']
])
const fieldErrors = new Map([
  ['name','Вкажіть ім’я без цифр або залиште це поле порожнім.'],
  ['phone','Введіть 10 цифр, починаючи з 0, або +380 і ще 9 цифр. Для інших країн додайте код країни з плюсом.']
])

form.addEventListener('input',({target})=>{
  if (!target.hasAttribute('aria-invalid')) return
  target.removeAttribute('aria-invalid')
  target.removeAttribute('aria-describedby')
  if (error.textContent===fieldErrors.get(target.name)) error.textContent=''
})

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
        callback:response => {
          if (captcha.hidden || form.hidden) return
          token = typeof response==='string' ? response.trim() : ''
          submit.disabled = sending || !token
          if (!sending) error.textContent = token ? '' : retry
        },
        'expired-callback':() => { token=''; submit.disabled=true; if (!sending && !captcha.hidden) error.textContent=expired },
        'error-callback':() => { token=''; submit.disabled=true; if (!sending && !captcha.hidden) error.textContent=retry }
      })
    }
    document.head.append(script)
  } catch { feedback.textContent = 'Не вдалося завантажити форму. Оновіть сторінку.' }
}

form.onsubmit = async event => {
  event.preventDefault()
  if (sending || submit.disabled || widget == null || !token) return
  const fields = form.elements
  const data = {
    name:fields.namedItem('name').value.trim(), phone:fields.phone.value,
    time:fields.time.value,consent:fields.consent.checked,token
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
    const {ok,field,reason} = await res.json()
    if (blockingErrors.has(reason)) {
      token = ''
      error.textContent = blockingErrors.get(reason)
      captcha.hidden = true
      return
    }
    if (captchaErrors.has(reason)) error.textContent = captchaErrors.get(reason)
    else if (res.status===400) {
      if (fieldErrors.has(field)) {
        const input = fields.namedItem(field)
        const message = fieldErrors.get(field)
        error.textContent = message
        input.setAttribute('aria-invalid','true')
        input.setAttribute('aria-describedby','error')
        input.focus()
        // The server rejected the field before consuming the challenge.
        submit.disabled = !token
        return
      }
      error.textContent = field==='token' ? expired : 'Перевірте дані форми та згоду на передачу контактів.'
    }
    else if (res.status===403) error.textContent = 'Заявку відхилено. Відкрийте форму з сайту й спробуйте ще раз.'
    else if (res.status===413) error.textContent = 'Заявка перевищує допустимий розмір. Оновіть сторінку й повторіть перевірку.'
    else if (res.ok && ok===true) {
      token = ''
      form.reset()
      form.hidden = true
      feedback.textContent = 'Дякуємо! Заявку на дзвінок надіслано.'
      return
    } else throw Error()
  } catch { error.textContent = 'Немає підтвердження доставки. Спробуйте пізніше.' }
  finally {
    sending = false
    submit.textContent = 'Надіслати заявку'
  }
  token = ''
  hcaptcha.reset(widget)
}
openForm()
