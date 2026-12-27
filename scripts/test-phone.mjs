// The phone page (specs/phone-page.md): what may be on it (bin/phoneview.mjs), its server (bin/phone.mjs) and how a briefing is read (phone/brief.js).
import './lib-testenv.mjs'
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, statSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pickNow, pickShift, pickNights, pickBriefing } from '../mods/chatdeck/bin/phoneview.mjs'
import { phoneServer, listen } from '../mods/chatdeck/bin/phone.mjs'
import { phoneLock, memoryStore, fileStore, badPin, RULES } from '../mods/chatdeck/bin/phonelock.mjs'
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
// ---- the lock ----
const PIN = '481516', MIN = 60000
await t('five wrong PINs in a row lock it for 15 minutes, also after a restart, and also for the right one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'phone-')), file = join(dir, 'x', 'lock.json'); let now = 1e12; const make = () => phoneLock(fileStore(file), () => now), l = make()
  assert.equal(l.enter(PIN).why, 'off'); assert.ok(l.choose(PIN).ok); const raw = readFileSync(file, 'utf8'); assert.ok(!raw.includes(PIN)); assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.deepEqual([1, 2, 3, 4].map(() => l.enter('000001').left), [4, 3, 2, 1]); assert.deepEqual(make().enter('000001'), { ok: false, why: 'wait', ms: RULES.wait }); assert.equal(make().enter(PIN).why, 'wait')
  now += RULES.wait - 1; assert.equal(make().enter(PIN).why, 'wait'); now += 1; assert.ok(make().enter(PIN).ok); assert.equal(l.enter('1').left, 4) // a right one starts the row again
  for (const x of [undefined, null, 481516, [PIN], PIN + ' ', '٤٨١٥١٦', {}]) { const q = phoneLock(memoryStore()); q.choose(PIN); assert.equal(q.enter(x).ok, false) }
  writeFileSync(file, '{"salt":'); assert.equal(make().enter(PIN).why, 'off'); writeFileSync(file, '{"salt":"00","hash":"","wrong":[]}'); assert.equal(make().enter('').why, 'off'); rmSync(dir, { recursive: true })
})
await t('fifteen in a day switch it off until the computer says otherwise', () => {
  let now = 1e12; const s = memoryStore(), l = phoneLock(s, () => now); l.choose(PIN); const key = l.enter(PIN).key; let last; for (let i = 0; i < 15; i++) { last = l.enter('000001'); now += 0; if (last.why === 'wait') now += RULES.wait }
  assert.equal(last.why, 'off'); assert.ok(!l.inside(key)); now += 48 * 60 * MIN; assert.equal(phoneLock(s, () => now).enter(PIN).why, 'off'); assert.equal(l.about().why, 'off'); l.power(true); assert.ok(l.enter(PIN).ok)
  const slow = phoneLock(memoryStore(), () => now); slow.choose(PIN); for (let i = 0; i < 40; i++) { assert.equal(slow.enter('000001').why, 'wrong'); now += 7 * 3600e3; slow.enter(PIN) }
})
await t('a try counts even when saving is all that happens, and one that can\'t be counted is refused', () => { const s = memoryStore(), l = phoneLock(s); l.choose(PIN); s.save = () => { throw new Error('disk full') }; assert.throws(() => l.enter(PIN)) })
await t('it asks again after 15 minutes without a tap and after 12 hours, and a new PIN or off signs out', () => {
  let now = 1e12; const l = phoneLock(memoryStore(), () => now); l.choose(PIN); let k = l.enter(PIN).key; now += 14 * MIN; assert.ok(l.inside(k)); now += MIN; assert.ok(!l.inside(k, true)); assert.ok(!l.inside('')); assert.ok(!l.inside(undefined))
  k = l.enter(PIN).key; for (let i = 0; i < 71; i++) { now += 10 * MIN; assert.ok(l.inside(k, true), String(i)) } now += 10 * MIN; assert.ok(!l.inside(k, true))
  k = l.enter(PIN).key; const k2 = l.enter(PIN).key; l.leave(k); assert.ok(!l.inside(k) && l.inside(k2)); l.choose('902134'); assert.ok(!l.inside(k2)); k = l.enter('902134').key; l.power(false); assert.ok(!l.inside(k)); l.power(true); assert.ok(!l.inside(k))
  const s = memoryStore(), page = phoneLock(s), other = phoneLock(s); other.choose(PIN); k = page.enter(PIN).key; assert.ok(page.inside(k)); other.choose('902134'); assert.ok(!page.inside(k), 'changed by another program')
  assert.ok(['12345', '1234567', 'abcdef', '111111', '123456', '987654', 123456, null].every(badPin)); assert.equal(badPin(PIN), null)
})
// ---- the server ----
let port, reads = 0, data = all; const lock = phoneLock(memoryStore()); lock.choose(PIN); let jar = 'chatdeck-phone=' + lock.enter(PIN).key; const server = phoneServer({ read: () => { reads++; if (data instanceof Error) throw data; return data }, lock, hosts: () => ['127.0.0.1:' + port] }); port = await listen(server, 0)
const ask = (path, { method = 'GET', host = '127.0.0.1:' + port, body, as = jar, head = {} } = {}) => new Promise((ok, bad) => { const r = http.request({ host: '127.0.0.1', port, path, method, headers: { host, cookie: as, ...(body ? { 'content-type': 'application/json' } : {}), ...head } }, (res) => { let b = ''; res.on('data', (c) => { b += c }); res.on('end', () => ok({ code: res.statusCode, head: res.headers, body: b })) }); r.on('error', bad); r.end(body) })
await t('the server gives the page and the picked data, to this computer only', async () => {
  assert.equal(server.address().address, '127.0.0.1')
  for (const f of ['/', '/page.css', '/page.js', '/brief.js', '/looks.mjs', '/data', '/briefing/n3']) { const r = await ask(f); assert.equal(r.code, 200, f); assert.match(r.head['content-security-policy'], /default-src 'none'/); assert.equal(r.head['cache-control'], 'no-store'); assert.ok(!r.body.includes(S), f) }
  assert.equal(JSON.parse((await ask('/briefing/n3')).body).text, '# Briefing 3')
})
await t('without the PIN there is only an empty page', async () => {
  const was = reads; for (const f of ['/data', '/data?tapped', '/briefing/n3', '/briefing/n99', '/nothing']) for (const as of ['', 'chatdeck-phone=' + '0'.repeat(64), 'chatdeck-phone=']) { const r = await ask(f, { as }); assert.equal(r.code, 401, f); assert.equal(r.body, 'The PIN first.') }
  assert.equal(reads, was, 'nothing is read before the PIN'); assert.ok(!/Bill|Team/.test((await ask('/', { as: '' })).body))
  const pin = (p, more) => ask('/pin', { method: 'POST', as: '', body: JSON.stringify({ pin: p }), ...more }); let r = await pin('000001'); assert.deepEqual(JSON.parse(r.body), { ok: false, why: 'wrong', left: 4 }); assert.equal(r.head['set-cookie'], undefined)
  r = await pin(PIN); assert.deepEqual(JSON.parse(r.body), { ok: true }); const c = r.head['set-cookie'][0]; assert.match(c, /; HttpOnly; SameSite=Strict/); const as = c.split(';')[0]; assert.equal((await ask('/data', { as })).code, 200)
  await ask('/lock', { method: 'POST', as, body: '{}' }); assert.equal((await ask('/data', { as })).code, 401)
  const tries = lock.about().wrong; for (const more of [{ head: { origin: 'https://evil.example' } }, { head: { 'content-type': 'text/plain' } }, { body: 'x'.repeat(500) }, { body: '7' }, { host: 'evil.example' }]) assert.ok((await pin('000001', more)).code >= 400); assert.equal(lock.about().wrong, tries, 'another website can\'t use up the tries')
})
await t('anything else is refused, and an error says nothing', async () => {
  for (const f of ['/briefing/n13', '/briefing/..%2f..%2fshift.json', '/briefing/', '/../bin/phone.mjs', '/phone.mjs', '/constructor', '/__proto__', '/index.html', '/%00']) assert.equal((await ask(f)).code, 404, f)
  const was = reads; for (const method of ['POST', 'PUT', 'DELETE']) assert.equal((await ask('/data', { method })).code, 405); for (const host of ['evil.example', 'evil.example:' + port]) assert.equal((await ask('/data', { host })).code, 403); assert.equal(reads, was)
  data = new Error('C:\\Users\\' + S); const r = await ask('/data'); assert.equal(r.code, 500); assert.ok(!r.body.includes(S)); data = all
})
await t('the server and the page have no way to change anything', () => {
  const at = (f) => readFileSync(new URL('../mods/chatdeck/' + f, import.meta.url), 'utf8'); for (const f of ['bin/phone.mjs', 'bin/phoneview.mjs', 'bin/phonelock.mjs', 'bin/looks.mjs', 'bin/phonesample.mjs']) assert.ok(!/child_process|writeFile|appendFile|rmSync|unlink|from '\.\/(nightdesk|nightshift|nightmorning)/.test(at(f)), f)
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
