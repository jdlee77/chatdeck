#!/usr/bin/env node
// The phone page's small web server (specs/phone-page.md). It only answers questions: nothing here starts, stops, keeps or
// changes anything. The two things it can be told are a PIN and "lock", for bin/phonelock.mjs.
//   node phone.mjs                            your own status and briefings, on this computer only (Tailscale comes later)
//   node phone.mjs pin | off                  choose the PIN, or switch the page off
//   node phone.mjs sample [work|over|quiet]   the page with made-up data
import http from 'node:http'
import { readFileSync, realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { pickNow, pickShift, pickNights, pickBriefing } from './phoneview.mjs'
import { phoneLock, memoryStore, fileStore, badPin, RULES } from './phonelock.mjs'
import { phoneData, lockFile } from './phonedata.mjs'
import { sample, SAMPLES } from './phonesample.mjs'

const JS = 'text/javascript; charset=utf-8'
// Every file that can be asked for. An address is looked up here and never turned into a path.
const FILES = { '/': ['../phone/index.html', 'text/html; charset=utf-8'], '/page.css': ['../phone/page.css', 'text/css; charset=utf-8'], '/page.js': ['../phone/page.js', JS], '/brief.js': ['../phone/brief.js', JS], '/looks.mjs': ['./looks.mjs', JS] }
// Nothing from elsewhere, nothing kept by the browser, not inside another page.
const SAFE = { 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin' }
const COOKIE = 'chatdeck-phone', cookie = (key, seconds) => COOKIE + '=' + key + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + seconds
const keyOf = (req) => (new RegExp('(?:^|; )' + COOKIE + '=([0-9a-f]{64})(?:;|$)').exec(req.headers.cookie || '') || [])[1] || ''
/** The small JSON a page sends, or null: too long, not JSON, or sent from another website. */
async function sent(req) {
  if (!/^application\/json\b/.test(req.headers['content-type'] || '') || (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)) return null
  let b = ''; for await (const c of req) { b += c; if (b.length > 200) return null }
  try { const x = JSON.parse(b); return x && typeof x === 'object' ? x : null } catch { return null }
}

/** source: { data(): { made, now, shift, nights }, briefing(id) } (bin/phonedata.mjs). What goes out is picked by bin/phoneview.mjs. lock: bin/phonelock.mjs. hosts: the names it answers to. */
export function phoneServer({ source, lock, hosts }) {
  return http.createServer(async (req, res) => {
    const send = (code, type, body, more) => { res.writeHead(code, { ...SAFE, ...more, 'content-type': type, 'content-length': Buffer.byteLength(body) }); res.end(body) }
    const json = (x, more) => send(200, 'application/json; charset=utf-8', JSON.stringify(x), more), no = (code, why) => send(code, 'text/plain; charset=utf-8', why)
    try {
      if (!hosts().includes(req.headers.host)) return no(403, 'Not here.') // another website's name pointed at this computer
      const [path, more] = String(req.url).split('?'), key = keyOf(req)
      if (req.method === 'POST' && (path === '/pin' || path === '/lock')) {
        const x = await sent(req); if (!x) return no(400, 'Not like that.')
        if (path === '/lock') { lock.leave(key); return json({ ok: true }, { 'set-cookie': cookie('', 0) }) }
        const { key: made, ...said } = lock.enter(x.pin); return json(said, made && { 'set-cookie': cookie(made, RULES.longest / 1000) })
      }
      if (req.method !== 'GET') return no(405, 'This page only shows.')
      const file = Object.hasOwn(FILES, path) && FILES[path]
      if (file) return send(200, file[1], readFileSync(new URL(file[0], import.meta.url), 'utf8'))
      if (!lock.inside(key, more === 'tapped')) return no(401, 'The PIN first.') // before anything is read, and the same for every other address
      if (path === '/data') { const d = source.data(); return json({ made: d.made === true, idle: RULES.idle, now: pickNow(d.now), shift: pickShift(d.shift), nights: pickNights(d.nights) }) }
      const id = (/^\/briefing\/([\w-]{1,80})$/.exec(path) || [])[1], n = id && source.briefing(id)
      return n ? json(pickBriefing(n)) : no(404, 'There is nothing here.')
    } catch { return no(500, 'Something went wrong.') } // never the reason: it could name a folder
  })
}
/** Only this computer can reach it. port 0: any free one. */
export const listen = (server, port) => new Promise((ok, bad) => { server.once('error', bad); server.listen(port, '127.0.0.1', () => { server.off('error', bad); ok(server.address().port) }) })

/** Asks for something on this terminal without showing it. */
function askHidden(question) {
  return new Promise((ok) => {
    const i = process.stdin; let got = ''; process.stdout.write(question); i.setRawMode(true); i.resume(); i.setEncoding('utf8')
    const end = (x) => { i.off('data', hear); i.setRawMode(false); i.pause(); process.stdout.write('\n'); ok(x) }
    const hear = (keys) => { for (const c of keys) { if (c === '\r' || c === '\n') return end(got); if (c === '\u0003') { end(null); process.exit(1) } if (c === '\b' || c === '\u007f') { if (got) { got = got.slice(0, -1); process.stdout.write('\b \b') } } else if (c >= ' ') { got += c; process.stdout.write('*') } } }
    i.on('data', hear)
  })
}
async function main([word = 'start', kind = 'work']) {
  const own = phoneLock(fileStore(lockFile()))
  if (word === 'off') { const r = own.power(false); console.log(r.ok ? 'The page is switched off. Choose a PIN again to switch it on.' : r.why); return }
  if (word === 'pin') {
    if (!process.stdin.isTTY) throw new Error('Choose the PIN in a terminal.')
    const a = await askHidden('New PIN (' + RULES.digits + ' digits): '), why = badPin(a); if (why) throw new Error(why)
    if (await askHidden('Again: ') !== a) throw new Error('Those two weren\'t the same. Nothing changed.')
    own.choose(a); console.log('Saved. Start the page with: node phone.mjs'); return
  }
  if (!(word === 'start' || (word === 'sample' && SAMPLES.includes(kind)))) throw new Error('Usage: node phone.mjs [pin | off | sample [' + SAMPLES.join('|') + ']]')
  const made = word === 'sample', PIN = '246810', lock = made ? phoneLock(memoryStore()) : own; if (made) lock.choose(PIN) // made up as well, and forgotten when this stops
  if (lock.about().why === 'off') throw new Error('Choose a PIN first: node phone.mjs pin')
  let port = 0; const server = phoneServer({ source: made ? sample(kind) : phoneData(), lock, hosts: () => ['127.0.0.1:' + port, 'localhost:' + port] })
  port = await listen(server, 4180).catch(() => listen(server, 0))
  console.log('The phone page' + (made ? ' with made-up data' : '') + ': http://127.0.0.1:' + port + (made ? '\nIts PIN: ' + PIN : '') + '\nOnly this computer can open it. Stop it with Ctrl+C.')
}
if (process.argv[1] && (() => { try { return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href } catch { return false } })()) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exitCode = 1 })
