#!/usr/bin/env node
// A message from the phone page (Full control): checked by the page's program (bin/phonesend.mjs), sent by Chatdeck (lib/phonedo.js) the way one typed there goes.
import './lib-testenv.mjs' // first, before any Chatdeck module reads the environment
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, readdirSync, existsSync, realpathSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { stubUi } from './lib-stubui.mjs'
import { phoneData, nowFile, talkFile, mayFile, doFolder } from '../mods/chatdeck/bin/phonedata.mjs'
import { phoneSend, phoneCommands, warningsFor } from '../mods/chatdeck/bin/phonesend.mjs'
import { sentLately } from '../mods/chatdeck/bin/phonelog.mjs'
import { RULES, allows, typedText } from '../mods/chatdeck/bin/phonerules.mjs'
let passed = 0
const t = async (name, fn) => { try { await fn(); passed++ } catch (e) { console.log('FAIL ' + name + '\n' + (e.stack || e)); process.exitCode = 1 } }

const root = realpathSync(mkdtempSync(join(tmpdir(), 'phonesend-'))), env = { ...process.env, HERDR_APP_HOME: root }, put = (f, x) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(x)) }
put(nowFile(env), { at: 1, teams: [{ id: 't1', name: 'Shop', members: [{ name: 'lead', role: 'lead' }, { name: 'api', role: 'worker' }] }] })
put(talkFile(env), { t1: { lead: { path: null, addr: '@1', folder: '/a' }, api: { path: null, addr: '@2', folder: '/b' }, over: { addr: '@9' } }, '~': { 3: { path: null, addr: '@3', folder: '/c', name: 'Which licence?', app: 'Claude Code', status: 'idle' }, 4: { addr: '@4', folder: null, name: 'Gone' } } })
const sentTo = [], data = phoneData(env), ui = await stubUi(), shared = { 'chatdeck.phoneOn': true, 'chatdeck.sending': {}, 'chatdeck.queue': {} }, term = (address, status) => ({ address, status, state: 'live', labels: {} })
ui.host.set({ home: () => root, appHome: () => root, shared, setShared: (k, v) => { shared[k] = v }, readTextFile: async (p) => readFileSync(p, 'utf8'), terminals: () => [term('@1', 'idle'), term('@2', 'working'), term('@3', 'idle')], agents: () => [], panes: () => [], spaces: () => [], exec: (...a) => { sentTo.push(a[1]); return new Promise(() => {}) } }) // Herdr never says that it arrived, so it stays "Sending…"
const { doForPhone, waitingNow } = await ui.load('phonedo.js'), level = (x) => put(mayFile(env), { level: x }), rows = [{ name: '/ship', what: 'Merge the work and publish it' }, { name: '/tdd', what: 'Build test-first' }]
const send = phoneSend(data, async () => ({ ok: true, rows }), env), ticks = async (p) => { let on = true; p.finally(() => { on = false }); while (on) { await doForPhone(); await new Promise((ok) => setTimeout(ok, 30)) } return p }

await t('a message goes the way one typed at the computer goes: sent, or kept while the agent works', async () => {
  level('full'); assert.deepEqual(await ticks(send('t1', 'lead', { text: ' Make it blue\r\nplease ' })), { ok: true }); assert.equal(shared['chatdeck.sending']['@1'].text, 'Make it blue\nplease'); assert.equal(data.waiting('t1', 'lead').sending, 'Make it blue\nplease')
  assert.deepEqual(await ticks(send('t1', 'api', { text: 'And the button', seen: ['worker'] })), { ok: true }); assert.deepEqual(shared['chatdeck.queue']['@2'].map((x) => x.text), ['And the button']); assert.deepEqual(data.waiting('t1', 'api').queue, [{ text: 'And the button', failed: null }])
  assert.deepEqual(await ticks(send('~', '3', { text: 'Take MIT' })), { ok: true }); assert.equal(shared['chatdeck.sending']['@3'].text, 'Take MIT'); assert.deepEqual(sentTo, [['send', '--json', '@1', 'Make it blue\nplease'], ['send', '--json', '@3', 'Take MIT']])
  assert.deepEqual(sentLately(env).map((x) => [x.to, x.said, x.failed]), [['Which licence?', 'Take MIT', false], ['api in Shop', 'And the button', false], ['lead in Shop', 'Make it blue\nplease', false]]); assert.deepEqual(readdirSync(doFolder(env)), ['done']); assert.deepEqual(readdirSync(join(doFolder(env), 'done')), [])
})
await t('what needs a warning isn\'t sent until it was said', async () => {
  const n = sentLately(env, 99).length, no = async (id, who, text, seen) => { const r = await send(id, who, { text, seen }); assert.deepEqual([r.ok, r.why], [false, 'warn']); return r.warn }
  assert.deepEqual(await no('t1', 'api', 'Hi'), ['worker']); assert.deepEqual(await no('t1', 'lead', 'Push it to GitHub'), ['power']); assert.deepEqual(await no('t1', 'api', 'Now merge it', ['worker']), ['worker', 'power']); assert.deepEqual(await no('~', '3', '/ship today'), ['power'], 'what the skill does counts'); assert.deepEqual(await no('~', '3', 'Delete it', 'power'), ['power'])
  assert.equal(sentLately(env, 99).length, n); assert.deepEqual(await ticks(send('~', '3', { text: '/ship today', seen: ['power'] })), { ok: true })
  assert.deepEqual(warningsFor({}, '/tdd the total', rows), []); assert.deepEqual(warningsFor({}, 'Is /ship any good?', rows), []); for (const x of ['git push', 'delete the old file', 'Make a PR']) assert.deepEqual(warningsFor({}, x), ['power'])
})
await t('only an agent that is on the page, and only text that fits', async () => {
  for (const q of [['t1', 'over'], ['t1', 'nobody'], ['t2', 'lead'], ['~', '9'], ['~', 'constructor'], ['__proto__', 'x']]) assert.equal((await send(...q, { text: 'Hi' })).why, 'gone', q.join()); for (const text of ['', '  ', undefined, 5, 'x'.repeat(RULES.message + 1)]) assert.equal((await send('t1', 'lead', { text })).why, 'unfit')
  assert.equal(typedText('a\x1b[31mb\x03', 99), 'a [31mb'); const r = await ticks(send('~', '4', { text: 'Hi' })); assert.deepEqual(r, { ok: false, why: 'gone' }, 'its terminal ended'); assert.equal(sentLately(env)[0].failed, true)
})
await t('Chatdeck looks at the level itself, and nothing is sent late', async () => {
  const before = JSON.stringify([shared['chatdeck.sending'], shared['chatdeck.queue']]), ask = (n, x) => put(join(doFolder(env), n + '.json'), { addr: '@1', text: 'Late', at: Date.now(), ...x })
  level('full'); ask('old', { at: Date.now() - RULES.handOver - 1 }); ask('none', { at: undefined }); await doForPhone(); level('answer'); ask('x'); await doForPhone(); assert.ok(existsSync(join(doFolder(env), 'x.json')), 'not even looked at'); assert.equal(data.waiting('t1', 'lead'), null, 'what waits is told no longer'); assert.equal(JSON.stringify([shared['chatdeck.sending'], shared['chatdeck.queue']]), before)
  rmSync(join(doFolder(env), 'x.json')); shared['chatdeck.phoneOn'] = false; level('full'); ask('y'); await doForPhone(); assert.ok(existsSync(join(doFolder(env), 'y.json'))); rmSync(join(doFolder(env), 'y.json')); shared['chatdeck.phoneOn'] = true
  const wait = RULES.handOver; RULES.handOver = 300; try { assert.deepEqual(await phoneSend(data, async () => ({ ok: true, rows }), env)('t1', 'lead', { text: 'Anyone there?' }), { ok: false, why: 'closed' }) } finally { RULES.handOver = wait } assert.deepEqual(readdirSync(doFolder(env)), ['done'], 'taken back'); assert.equal(sentLately(env)[0].failed, true)
})
await t('the commands are asked once a minute for each folder, with Chatdeck\'s own texts', async () => {
  let n = 0, now = 0, ok = true; const own = () => [{ id: 'catchup', name: 'Catch me up', kind: 'prompt', text: 'Catch me up.' }, { id: 'release', name: 'Release', kind: 'team', argv: ['x'] }], c = phoneCommands(async () => { n++; return ok ? { ok, rows } : { ok, why: 'No.' } }, own, () => now)
  assert.deepEqual((await c('/a')).rows.map((x) => x.name), ['/ship', '/tdd', '/cd-catchup']); await c('/a'); assert.equal(n, 1); await c('/b'); assert.equal(n, 2); now = 60001; ok = false; assert.deepEqual(await c('/a'), { ok: false, why: 'No.' }); ok = true; assert.equal((await c('/a')).ok, true); assert.equal((await c(null)).ok, false)
})
await t('each level has what the ones before it have, and what waits is told without more', () => {
  assert.deepEqual(['status', 'read', 'answer', 'full'].map((l) => ['read', 'answer', 'full'].map((x) => allows(l, x))), [[false, false, false], [true, false, false], [true, true, false], [true, true, true]])
  assert.deepEqual(waitingNow({ a: { id: 1, text: 'x', at: 1 }, b: undefined }, { a: [{ id: 2, text: 'y', typed: true, failed: 'busy' }], c: [] }), { a: { sending: 'x', queue: [{ text: 'y', failed: 'busy' }] } })
})
rmSync(root, { recursive: true })
console.log('phonesend: ' + passed + ' tests passed')
