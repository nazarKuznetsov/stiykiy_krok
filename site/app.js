const topics = [
  ['Чи падали ви протягом останніх 12 місяців?', 'Падіння за останній рік. Коли й де це сталося?'],
  ['Чи буває, що ви почуваєтеся нестійко під час ходьби?', 'Нестійкість під час ходьби. Де ви її помічаєте?'],
  ['Чи стали ви рідше гуляти через страх упасти?', 'Страх упасти. Як він змінив ваші прогулянки?'],
  ['Чи заважає вам ходити біль у колінах або стегнах?', 'Біль у колінах або стегнах. Коли він заважає ходити?'],
  ['Чи хочете ви обговорити з лікарем ліки, які приймаєте?', 'Ліки. Що ви хотіли б уточнити про їхню дію?'],
  ['Чи паморочиться вам голова, коли ви встаєте?', 'Запаморочення під час вставання. Як часто це буває?'],
  ['Чи є у вас удома місця, де ви боїтеся спіткнутися або послизнутися?', 'Пересування вдома. Де саме вам незручно ходити?'],
  ['Чи буває вам важко розгледіти сходинку або перешкоду під ногами?', 'Видимість перешкод. Що вам важко розгледіти?']
]
const scenes = [
  ['Падіння', 'Згадайте й випадки, коли ви одразу підвелися і пішли далі. На прийомі можна розповісти, що сталося перед падінням.', 'Олена послизнулася на доріжці й під час падіння сперлася на долоню.'],
  ['Рівновага', 'Подумайте про звичний маршрут. Чи є відрізок, де вам хочеться спертися на щось або взяти когось під руку?', 'Олена хитається під час кроку й береться за поручень.'],
  ['Страх упасти', 'Йдеться саме про те, як часто ви виходите. Якщо ви змінили маршрут, але гуляєте так само часто, оберіть «Ні».', 'Олена вагається на порозі й відступає від відчинених дверей.'],
  ['Біль під час руху', 'Згадайте, чи доводилося вам через біль зупинятися, сідати на лавку або повертатися раніше.', 'Олена сидить на лавці, пробує випрямити ногу й притримує коліно.'],
  ['Розмова про ліки', 'Можливо, у вас є запитання про самопочуття після прийому ліків. Назви препаратів тут вказувати не потрібно.', 'Олена розглядає упаковку ліків і показує на одну з таблеток.'],
  ['Запаморочення', 'Згадайте перші секунди після того, як ви підводитеся з ліжка або крісла. Чи паморочиться голова хоча б ненадовго?', 'Олена підводиться з крісла, хитається й торкається чола.'],
  ['Звичний шлях удома', 'Подумки пройдіть від ліжка до кухні. Де ви дивитеся під ноги особливо уважно? Можливо, біля порога чи краю килима.', 'Носок кросівка зачіпає загнутий край килима.'],
  ['Видимість перешкод', 'Згадайте сходи, коли надворі сутеніє. Чи легко вам побачити, де закінчується одна сходинка й починається наступна?', 'У сутінках Олена придивляється до краю сходів, береться за поручень і намацує нижчу сходинку.']
]
const phrases = [
  'За останній рік у мене було падіння.',
  'Під час ходьби я іноді відчуваю нестійкість.',
  'Через страх упасти я рідше виходжу на прогулянки.',
  'Біль у колінах або стегнах заважає мені ходити.',
  'У мене є запитання про ліки, які я приймаю.',
  'Коли я встаю, у мене паморочиться голова.',
  'Удома є місця, де я боюся спіткнутися або послизнутися.',
  'Іноді мені важко розгледіти сходинку чи перешкоду під ногами.'
]

// Each opening follows the questionnaire order. The order has no clinical meaning.
const nextSteps = [
  ['Розкажіть лікарю про падіння', 'Зверніться до сімейного лікаря. Згадайте, скільки разів ви падали, за яких обставин і чи були травми.'],
  ['Поговоріть про рівновагу', 'Розкажіть сімейному лікарю, коли вам потрібна опора. Згадайте, де це було востаннє і за що ви трималися.'],
  ['Як страх змінив ваші прогулянки?', 'Згадайте, як часто ви виходили раніше і як часто виходите тепер. Обговоріть із сімейним лікарем, що допомогло б вам повернутися до прогулянок.'],
  ['Розкажіть, коли з’являється біль', 'Поясніть сімейному лікарю, де саме болить і яку відстань ви можете пройти до першої зупинки.'],
  ['Підготуйте запитання про ліки', 'Перед розмовою із сімейним лікарем складіть список ліків і запишіть, що саме хочете уточнити.'],
  ['Опишіть запаморочення', 'Розкажіть сімейному лікарю, як часто паморочиться голова після вставання і скільки це триває.'],
  ['Де вдома вам складно пройти?', 'Згадайте конкретне місце й опишіть, що заважає пройти. Обговоріть із сімейним лікарем, як зробити цей шлях безпечнішим.'],
  ['Що важко розгледіти?', 'Розкажіть сімейному лікарю, які перешкоди ви помічаєте запізно і за якого освітлення це трапляється.']
]

const el = id => document.getElementById(id)
const answers = []
const heading = id => el(id).querySelector('h1,h2')

const menuToggle = el('menuToggle')
const links = el('links')
function closeMenu() {
  menuToggle.setAttribute('aria-expanded', 'false')
}
menuToggle.onclick = () => {
  menuToggle.setAttribute('aria-expanded', String(menuToggle.getAttribute('aria-expanded') !== 'true'))
}
links.onclick = closeMenu
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
    closeMenu()
    menuToggle.focus()
  }
})
for (const event of ['click','focusin']) {
  document.addEventListener(event, e => {
    if (!menuToggle.contains(e.target) && !links.contains(e.target)) closeMenu()
  })
}
window.addEventListener('resize', closeMenu)

const packageDialog = el('packageDialog')
for (const card of document.querySelectorAll('#packages .package')) {
  function showDetails() {
    packageDialog.dataset.package = card.dataset.package
    el('packageBenefit').textContent = card.querySelector('p').textContent
    el('packageTelegram').href = card.querySelector('.packageLink').href
    el('packageTitle').textContent = card.querySelector('h3').textContent
    el('packageSummary').textContent = card.querySelector('.schedule').textContent +
      ' · ' + card.querySelector('.price').textContent
    el('packageServices').replaceChildren(...Array.from(card.querySelectorAll('li'), item => item.cloneNode(true)))
    resumePark = !park.paused
    park.pause()
    packageDialog.showModal()
    packageDialog.querySelector('.packageContent').scrollTop = 0
  }
  card.querySelector('button').onclick = showDetails
  if (card.dataset.package === 'practice') el('practiceDetails').onclick = showDetails
}
packageDialog.onclose = () => {
  if (resumePark && !reduced.matches && !el('home').hidden) playPark()
}

function show(id) {
  if (!el('home').hidden && id !== 'home') resumePark = !park.paused
  for (const screen of ['home','quiz','result']) el(screen).hidden = screen !== id
  document.body.dataset.screen = id
  if (id !== 'home') park.pause()
  else if (resumePark && !reduced.matches) playPark()
  if (id !== 'quiz') switchScene(null)
  closeMenu()
  links.hidden = id !== 'home'
  heading(id).focus({preventScroll:true})
  window.scrollTo(0,0)
}

function outcome(values) {
  const selected = values.flatMap((yes, i) => yes ? [i] : [])
  if (!selected.length) return {
    selected, title: 'Ви не відзначили труднощів із цього переліку',
    summary: 'Ви відповіли «Ні» на всі вісім запитань. Якщо вас турбує щось інше, занотуйте це й обговоріть із сімейним лікарем.',
    opening: ''
  }
  const medsOnly = selected.length === 1 && values[4]
  const [title, summary] = nextSteps[selected[0]]
  const question = medsOnly ? 'Чи можемо разом переглянути мій список?' : 'Що можна зробити, щоб ходити впевненіше?'
  const opening = [...selected.slice(0,2).map(i => phrases[i]), question].join(' ')
  return {selected, title, summary, opening}
}

function showResult() {
  const {selected, title, summary, opening} = outcome(answers)
  el('resultTitle').textContent = title
  el('summary').textContent = summary
  el('conversation').hidden = !opening
  el('opening').textContent = opening ? '«' + opening + '»' : ''
  el('topics').open = true
  el('noTopics').hidden = !!selected.length
  el('topicCount').textContent = 'Що згадати перед прийомом' + (selected.length ? ' (' + selected.length + ')' : '')
  el('list').replaceChildren(...selected.map(i => {
    const item = document.createElement('li')
    item.textContent = topics[i][1]
    item.dataset.index = i
    return item
  }))
  show('result')
  countOnce('finish')
  if (location.hostname === 'stiikyi-krok.pages.dev') {
    fetch('/api/callback', {cache:'no-store'})
      .then(res => res.ok && res.json())
      .then(config => { if (!el('result').hidden) el('callbackLink').hidden = config.enabled !== true })
      .catch(() => { el('callbackLink').hidden = true })
  }
}

function next() {
  const index = answers.length
  if (index === topics.length) return showResult()
  const [title, purpose, description] = scenes[index]
  el('topic').textContent = title
  el('purpose').textContent = purpose
  const art = el('still')
  art.setAttribute('aria-label',description)
  art.style.backgroundPosition = [1,50,99][index % 3] + '% ' + [1,50,99][Math.floor(index/3)] + '%'

  el('count').textContent = 'Запитання ' + (index + 1) + ' з ' + topics.length
  document.querySelector('progress').value = index + 1
  el('question').textContent = topics[index][0]
  show('quiz')
  switchScene(index)
}

function reset() {
  el('callbackLink').hidden = true
  answers.length = 0
  el('list').replaceChildren()
  for (const id of ['summary','resultTitle','opening','topicCount']) el(id).textContent = ''
  downloadRequest?.abort()
  downloadRequest = null
  el('download').ariaBusy = 'false'
  el('status').textContent = ''
}
// Only aggregate actions. No answers, identifiers or referring URLs.
const statsOptions = {credentials:'omit', referrerPolicy:'no-referrer'}
const statsEnabled = location.origin === 'https://stiikyi-krok.pages.dev'
  ? fetch('/api/events',statsOptions).then(r => r.ok && r.json()).then(data => data.enabled === true).catch(() => false)
  : Promise.resolve(false)
const counted = new Set()
async function countOnce(event) {
  if (!await statsEnabled || counted.has(event)) return
  counted.add(event)
  fetch('/api/events',{...statsOptions,method:'POST',body:event,keepalive:true}).catch(() => {})
}
countOnce('visit')
for (const [id,event] of [['start','start'],['download','pdf'],['callbackLink','contact']]) {
  el(id).addEventListener('click', () => countOnce(event), {once:true})
}
el('start').onclick = next
el('back').onclick = () => {
  if (!answers.length) return show('home')
  answers.pop()
  next()
}
el('again').onclick = () => { reset(); next() }
function goHome() {
  reset()
  if (location.hash) history.replaceState(null, '', location.href.split('#')[0])
  show('home')
}
el('exit').onclick = goHome
for (const link of document.querySelectorAll('[data-home]')) {
  link.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    goHome()
  }
}
function jumpTo(section, title) {
  el(title).focus({preventScroll:true})
  el(section).scrollIntoView({behavior:reduced.matches ? 'instant' : 'smooth'})
}
el('prepare').onclick = () => {
  el('topics').open = true
  jumpTo('topics', 'topicCount')
}
el('consult').onclick = () => jumpTo('consultation', 'consultationTitle')
// Display only. The separate callback page owns collection when enabled.
el('contactForm').onsubmit = event => event.preventDefault()
// A double click can land on the newly reflowed question instead of the answer.
el('quiz').addEventListener('mousedown', event => {
  if (event.detail > 1 && document.activeElement === el('question')) event.preventDefault()
})
let lastTouch = -Infinity
for (const id of ['yes','no']) {
  el(id).onclick = event => {
    if (el('quiz').hidden) return
    const touch = event.pointerType === 'touch'
    if (event.detail > 1 || (touch && event.timeStamp - lastTouch < 300)) {
      el('question').focus()
      return
    }
    if (touch) lastTouch = event.timeStamp
    answers.push(id === 'yes')
    next()
  }
}
el('size').onclick = () => {
  const large = document.documentElement.classList.toggle('large')
  el('size').setAttribute('aria-pressed', large)
  el('sizeLabel').textContent = large ? 'Звичайний текст' : 'Збільшити текст'
}
// The local template has one group value and two appearance states per row.
// Change only fixed-width names so the PDF cross-reference table stays valid.
function fillHandout(bytes, values) {
  const template = new TextDecoder('latin1').decode(bytes)
  const fields = [...template.matchAll(/\/(V|AS) \/Off\b/g)]
  if (!template.startsWith('%PDF-') || values.length !== topics.length ||
      fields.length !== 3 * values.length) throw Error('Unexpected PDF template')
  values.forEach((yes, i) => {
    const [group, positive, negative] = fields.slice(i*3,i*3+3)
    const key = '/T (q' + (i+1) + ') '
    if (!template.slice(0,group.index).endsWith(key) || group[1] !== 'V' ||
        positive[1] !== 'AS' || negative[1] !== 'AS') throw Error('Unexpected PDF field')
    for (const field of [group, yes ? positive : negative]) {
      bytes.set(new TextEncoder().encode(yes ? 'Yes' : 'No '), field.index + field[0].length - 3)
    }
  })
  return new Blob([bytes], {type:'application/pdf'})
}

let downloadRequest
el('download').onclick = async event => {
  event.preventDefault()
  const link = event.currentTarget
  const status = el('status')
  if (downloadRequest) return
  const request = downloadRequest = new AbortController()
  const timeout = setTimeout(() => request.abort(),12000)
  link.ariaBusy = 'true'
  status.textContent = 'Готуємо пам’ятку…'
  try {
    const res = await fetch(link.href, {signal:request.signal})
    if (!res.ok) throw Error()
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (downloadRequest !== request) return
    const file = fillHandout(bytes, answers)
    const save = document.createElement('a')
    save.href = URL.createObjectURL(file)
    save.download = link.download
    save.click()
    setTimeout(() => URL.revokeObjectURL(save.href),60000)
    status.textContent = 'Перевірте завантаження у браузері. Відкрийте PDF, додайте нотатки й збережіть зміни.'
  } catch {
    if (downloadRequest === request) {
      el('topics').open = true
      status.textContent = 'Не вдалося створити пам’ятку. Спробуйте ще раз або відкрийте порожній бланк у розділі «Що згадати перед прийомом».'
    }
  } finally {
    clearTimeout(timeout)
    if (downloadRequest === request) {
      downloadRequest = null
      link.ariaBusy = 'false'
    }
  }
}

if (location.protocol === 'file:') {
  const script = document.createElement('script')
  script.src = 'offline.js'
  document.head.append(script)
} else {
  document.querySelector('track').src = 'media/krok.vtt?v=330a7c53'
}

const movie = el('movie')
const video = movie.querySelector('video')
const park = el('park')
const motion = el('motion')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let resumePark = false
function updateMotion() {
  const playing = !park.paused
  motion.setAttribute('aria-label',playing ? 'Призупинити анімацію' : 'Відтворити анімацію')
  el('motionIcon').setAttribute('d',playing ? 'M8 5v14m8-14v14' : 'M8 5l11 7-11 7Z')
}
function playPark() {
  park.play().catch(updateMotion)
}
park.muted = true
park.onplay = park.onpause = updateMotion
park.onerror = () => { motion.hidden = true }
motion.onclick = () => park.paused ? playPark() : park.pause()
motion.hidden = false
updateMotion()
if (!reduced.matches) playPark()
reduced.addEventListener('change', () => { if (reduced.matches) park.pause() })
// Pages returns the whole MP4 for range requests. A local object URL lets the
// player seek to any frame. Keep one copy for replays during this page visit.
let storyRequest
el('watch').onclick = async () => {
  resumePark = !park.paused
  park.pause()
  movie.showModal()
  if (location.protocol !== 'file:' && !video.src.startsWith('blob:')) {
    const request = storyRequest = new AbortController()
    const timeout = setTimeout(()=>request.abort(),12000)
    video.controls = false
    el('movieStatus').textContent = 'Завантажуємо відео…'
    try {
      const response = await fetch(video.src,{signal:request.signal})
      if (response.ok && response.headers.get('Content-Type')?.startsWith('video/mp4')) {
        const file = await response.blob()
        if (storyRequest===request && movie.open) video.src = URL.createObjectURL(file)
      }
    } catch {
      // Fall back to the original streaming source on slow connections.
    } finally {
      clearTimeout(timeout)
    }
    if (storyRequest!==request || !movie.open) return
    storyRequest = null
    video.controls = true
    el('movieStatus').textContent = ''
  }
  video.play().catch(() => { video.controls = true })
}
movie.onclose = () => {
  storyRequest?.abort()
  storyRequest = null
  el('movieStatus').textContent = ''
  video.pause()
  if(resumePark && !reduced.matches) playPark()
}
movie.onclick = event => {
  if (event.target === movie) movie.close()
}


// Only load the current clip. Keep the matching illustration until playback starts.
const clip = el('sceneClip')
const toggle = el('toggleScene')
let playScenes = !reduced.matches
let sceneFrame
let currentScene = null
function sceneControl(playing) {
  toggle.setAttribute('aria-label', playing ? 'Призупинити анімацію' : 'Відтворити анімацію')
  toggle.querySelector('path').setAttribute('d', playing ? 'M8 5v14m8-14v14' : 'M8 5l11 7-11 7Z')
}
function startScene() {
  if (!clip.hasAttribute('src')) {
    clip.poster = 'media/loops/' + (currentScene + 1) + '.jpg'
    clip.src = 'media/loops/' + (currentScene + 1) + '.mp4'
  }
  clip.play().catch(() => {
    // Switching questions aborts the previous play request.
    if (clip.paused) sceneControl(false)
  })
}
function switchScene(index) {
  cancelAnimationFrame(sceneFrame)
  clip.pause()
  clip.hidden = true
  clip.removeAttribute('poster')
  currentScene = index
  if (clip.hasAttribute('src')) {
    clip.removeAttribute('src')
    clip.load()
  }
  el('still').classList.toggle('poster', index !== null && playScenes)
  if (index !== null && playScenes) el('still').style.setProperty('--poster', 'url(media/loops/' + (index+1) + '.jpg)')
  toggle.hidden = index === null
  sceneControl(false)
  if (index !== null && playScenes) {
    sceneFrame = requestAnimationFrame(startScene)
  }
}
clip.onplaying = () => {
  if (clip.paused || currentScene === null) return
  clip.hidden = false
  sceneControl(true)
}
clip.onpause = () => { if (clip.paused) sceneControl(false) }
clip.onerror = () => {
  if (!clip.error) return
  el('still').classList.remove('poster')
  clip.hidden = true
  toggle.hidden = true
}
toggle.onclick = () => {
  cancelAnimationFrame(sceneFrame)
  playScenes = clip.paused
  if (playScenes) startScene()
  else clip.pause()
}
reduced.addEventListener('change', () => {
  playScenes = !reduced.matches
  if (currentScene !== null) switchScene(currentScene)
})
