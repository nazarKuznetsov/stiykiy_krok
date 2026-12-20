import {readFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {setTimeout as wait} from 'node:timers/promises'

// Only GET requests. Do not send survey responses, register visits or contact the bot.
const origin = 'https://stiikyi-krok.pages.dev'
const revision = execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).trim()
const files = ['index.html', 'app.js', 'style.css', 'callback.js', 'connect.js', 'pamiatka.pdf']
async function check(path) {
  const url = new URL(path === 'index.html' ? '/' : path, origin)
  const res = await fetch(url, {cache:'no-store', redirect:'error', signal:AbortSignal.timeout(15000)})
  if (path === 'api/telegram') return res.status === 405
  if (!res.ok) return false
  if (path === 'revision.txt') return (await res.text()).trim() === revision
  if (path.startsWith('api/')) {
    const {enabled} = await res.json()
    return typeof enabled === 'boolean' && (path !== 'api/events' || enabled)
  }
  return (await readFile('site/' + path)).equals(Buffer.from(await res.arrayBuffer()))
}

for (let attempt = 0; ; attempt++) {
  const paths = ['revision.txt', ...files, 'api/events', 'api/callback', 'api/telegram']
  const results = await Promise.all(paths.map(path => check(path).catch(() => false)))
  const failed = paths.filter((_, i) => !results[i])
  if (!failed.length) break
  if (attempt >= 8 || process.argv.includes('--once')) throw Error('Production check failed for ' + failed.join(', '))
  await wait(5000)
}
console.log('PASS production revision', revision, 'assets, PDF, CRM counters, callback and Telegram routes')
