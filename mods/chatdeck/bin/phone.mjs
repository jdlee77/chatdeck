#!/usr/bin/env node
// The phone page's small web server (specs/phone-page.md). It only answers questions: nothing here starts, stops, keeps or writes anything.
//   node phone.mjs sample [work|over|quiet]   the page with made-up data, on this computer only
// There is no way yet to run it with real data: that comes behind the PIN.
import http from 'node:http'
import { readFileSync, realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { pickNow, pickShift, pickNights, pickBriefing, LAST } from './phoneview.mjs'
import { sample, SAMPLES } from './phonesample.mjs'

const JS = 'text/javascript; charset=utf-8'
// Every file that can be asked for. An address is looked up here and never turned into a path.
const FILES = { '/': ['../phone/index.html', 'text/html; charset=utf-8'], '/page.css': ['../phone/page.css', 'text/css; charset=utf-8'], '/page.js': ['../phone/page.js', JS], '/brief.js': ['../phone/brief.js', JS], '/looks.mjs': ['./looks.mjs', JS] }
// Nothing from elsewhere, nothing kept by the browser, not inside another page.
const SAFE = { 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin' }

/** read(): { made, now, shift, nights: [{ id, …, text }] }, everything there is. What goes out is picked by bin/phoneview.mjs. hosts: the names it answers to. */
export function phoneServer({ read, hosts }) {
  return http.createServer((req, res) => {
    const send = (code, type, body) => { res.writeHead(code, { ...SAFE, 'content-type': type, 'content-length': Buffer.byteLength(body) }); res.end(body) }
    const json = (x) => send(200, 'application/json; charset=utf-8', JSON.stringify(x)), no = (code, why) => send(code, 'text/plain; charset=utf-8', why)
    try {
      if (!hosts().includes(req.headers.host)) return no(403, 'Not here.') // another website's name pointed at this computer
      if (req.method !== 'GET') return no(405, 'This page only shows.')
      const path = String(req.url).split('?')[0], file = Object.hasOwn(FILES, path) && FILES[path]
      if (file) return send(200, file[1], readFileSync(new URL(file[0], import.meta.url), 'utf8'))
      if (path === '/data') { const d = read(); return json({ made: d.made === true, now: pickNow(d.now), shift: pickShift(d.shift), nights: pickNights(d.nights) }) }
      const id = (/^\/briefing\/([\w-]{1,80})$/.exec(path) || [])[1], n = id && read().nights.slice(0, LAST).find((x) => x.id === id)
      return n ? json(pickBriefing(n)) : no(404, 'There is nothing here.')
    } catch { return no(500, 'Something went wrong.') } // never the reason: it could name a folder
  })
}
/** Only this computer can reach it. port 0: any free one. */
export const listen = (server, port) => new Promise((ok, bad) => { server.once('error', bad); server.listen(port, '127.0.0.1', () => { server.off('error', bad); ok(server.address().port) }) })

if (process.argv[1] && (() => { try { return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href } catch { return false } })()) {
  const [word, kind = 'work'] = process.argv.slice(2)
  if (word !== 'sample' || !SAMPLES.includes(kind)) { console.error('Usage: node phone.mjs sample [' + SAMPLES.join('|') + ']'); process.exit(1) }
  let port = 0; const server = phoneServer({ read: () => sample(kind), hosts: () => ['127.0.0.1:' + port, 'localhost:' + port] })
  port = await listen(server, 4180).catch(() => listen(server, 0))
  console.log('The phone page with made-up data: http://127.0.0.1:' + port + '\nOnly this computer can open it. Stop it with Ctrl+C.')
}
