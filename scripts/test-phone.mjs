// The phone page (specs/phone-page.md): what may be on it (bin/phoneview.mjs), its server (bin/phone.mjs) and how a briefing is read (phone/brief.js).
import './lib-testenv.mjs'
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { pickNow, pickShift, pickNights, pickBriefing } from '../mods/chatdeck/bin/phoneview.mjs'
import { phoneServer, listen } from '../mods/chatdeck/bin/phone.mjs'
import { sample, SAMPLES } from '../mods/chatdeck/bin/phonesample.mjs'
import * as looks from '../mods/chatdeck/bin/looks.mjs'
import { blocks, pieces } from '../mods/chatdeck/phone/brief.js'
let n = 0; const t = async (name, f) => { try { await f(); n++ } catch (e) { console.error('FAIL ' + name + '\n' + (e.stack || e)); process.exitCode = 1 } }
const S = 'SECRET'
// A secret in every place that isn't named in the spec, next to what is.
const spy = (o) => ({ ...o, title: S, message: S, question: S, cwd: S, path: S, address: S })
const all = { made: false, dir: S, now: spy({ at: 5, spaces: [spy({ name: 'Bill', counts: { working: 1, [S]: 3, idle: S }, conversations: [{ title: S }] })], teams: [spy({ name: 'Team', counts: { blocked: 1 } })] }),
  shift: spy({ dir: S, phase: 'work', end: 9, done: 1, working: 1, parked: 0, why: null, ticker: [{ title: S }], meters: { five: spy({ p: 4, up: 1, stop: 8 }), other: S }, lead: spy({ model: 'opus', busy: true, step: 'Testing' }), workers: [{ ...spy({}), name: 'worker 1', model: 'sonnet', state: 'working', title: 'Round', step: 'Reading', last: S }] }),
  nights: Array.from({ length: 14 }, (_, i) => spy({ id: 'n' + i, project: 'Bill', name: 'x', done: 1, parked: 0, state: 'kept', undo: S, repo: S, kept: [S], text: '# Briefing ' + i })) }
await t('only what is named gets on the page', () => {
  const out = JSON.stringify([pickNow(all.now), pickShift(all.shift), pickNights(all.nights), pickBriefing(all.nights[0])]); assert.ok(!out.includes(S), out)
  assert.deepEqual(pickNow(all.now).spaces, [{ name: 'Bill', counts: { blocked: 0, working: 1, done: 0, idle: 0 } }]); assert.equal(pickShift(all.shift).workers[0].title, 'Round'); assert.equal(pickNights(all.nights).length, 12)
  for (const x of [undefined, null, {}, { spaces: 'x' }]) assert.deepEqual(pickNow(x).spaces, []); assert.equal(pickShift(null), null); assert.deepEqual(pickNights(null), []); assert.ok(!JSON.stringify(pickShift({ phase: 'none', outcome: { why: 'Late.', repo: S } })).includes(S))
})
let port, reads = 0, data = all; const server = phoneServer({ read: () => { reads++; if (data instanceof Error) throw data; return data }, hosts: () => ['127.0.0.1:' + port] }); port = await listen(server, 0)
const ask = (path, { method = 'GET', host = '127.0.0.1:' + port } = {}) => new Promise((ok, bad) => { const r = http.request({ host: '127.0.0.1', port, path, method, headers: { host } }, (res) => { let b = ''; res.on('data', (c) => { b += c }); res.on('end', () => ok({ code: res.statusCode, head: res.headers, body: b })) }); r.on('error', bad); r.end() })
await t('the server gives the page and the picked data, to this computer only', async () => {
  assert.equal(server.address().address, '127.0.0.1')
  for (const f of ['/', '/page.css', '/page.js', '/brief.js', '/looks.mjs', '/data', '/briefing/n3']) { const r = await ask(f); assert.equal(r.code, 200, f); assert.match(r.head['content-security-policy'], /default-src 'none'/); assert.equal(r.head['cache-control'], 'no-store'); assert.ok(!r.body.includes(S), f) }
  assert.equal(JSON.parse((await ask('/briefing/n3')).body).text, '# Briefing 3')
})
await t('anything else is refused, and an error says nothing', async () => {
  for (const f of ['/briefing/n13', '/briefing/..%2f..%2fshift.json', '/briefing/', '/../bin/phone.mjs', '/phone.mjs', '/constructor', '/__proto__', '/index.html', '/%00']) assert.equal((await ask(f)).code, 404, f)
  const was = reads; for (const method of ['POST', 'PUT', 'DELETE']) assert.equal((await ask('/data', { method })).code, 405); for (const host of ['evil.example', 'evil.example:' + port]) assert.equal((await ask('/data', { host })).code, 403); assert.equal(reads, was)
  data = new Error('C:\\Users\\' + S); const r = await ask('/data'); assert.equal(r.code, 500); assert.ok(!r.body.includes(S)); data = all
})
await t('the server and the page have no way to change anything', () => {
  const at = (f) => readFileSync(new URL('../mods/chatdeck/' + f, import.meta.url), 'utf8'); for (const f of ['bin/phone.mjs', 'bin/phoneview.mjs', 'bin/looks.mjs', 'bin/phonesample.mjs']) assert.ok(!/child_process|writeFile|appendFile|rmSync|unlink|mkdir|from '\.\/(nightdesk|nightshift|nightmorning)/.test(at(f)), f)
  for (const f of readdirSync(new URL('../mods/chatdeck/phone/', import.meta.url))) assert.ok(!/innerHTML|outerHTML|insertAdjacent|document\.write|eval\(|https?:|\bon\w+=|<style|style=/.test(at('phone/' + f)), f)
})
await t('a briefing is read as blocks, and HTML in it stays text', () => {
  for (const x of sample('work').nights) { const b = blocks(x.text); assert.equal(b[0].k, 'h1'); assert.ok(b.filter((y) => y.k === 'h2').length >= 6); assert.ok(!b.some((y) => y.k === 'p' && /^(#|\s*- |\d+\. |```)/.test(y.t)), JSON.stringify(b)) }
  const q = blocks(sample('work').nights[0].text).find((x) => x.k === 'ol'); assert.equal(q.items.length, 1); assert.equal(q.items[0].sub.length, 3)
  assert.deepEqual(pieces('a **b** `c*d*` *e* 2 * 3'), [{ t: 'a ', k: null }, { t: 'b', k: 'b' }, { t: ' ', k: null }, { t: 'c*d*', k: 'c' }, { t: ' ', k: null }, { t: 'e', k: 'i' }, { t: ' 2 * 3', k: null }]); assert.deepEqual(blocks('<img src=x onerror=alert(1)>'), [{ k: 'p', t: '<img src=x onerror=alert(1)>' }]); assert.deepEqual(blocks('```bash\na\n# b\n```\n'), [{ k: 'code', t: 'a\n# b' }]); assert.deepEqual(blocks(null), [])
})
await t('the words are said for every kind of made-up data', () => {
  for (const k of SAMPLES) { const v = pickShift(sample(k).shift); if (v.lead) { assert.ok(looks.shiftNumbers(v, Date.now()).every((x) => x.name && x.n != null)); assert.ok(v.workers.every((w) => looks.workerLook(w, false).word)) } else assert.equal(looks.noShift(v), 'No Night Shift is running.') }
  for (const s of ['waiting', 'empty', 'kept', 'some', 'aside', 'undone']) assert.ok(looks.nightWord(s), s); assert.equal(looks.meterLook({ p: 76, up: 1, stop: 80 }).near, true); assert.equal(looks.meterLook(null).note, 'not known yet')
})
server.close(); console.log('test-phone: ' + n + ' passed')
