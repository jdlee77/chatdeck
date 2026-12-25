#!/usr/bin/env node
// The click-through setup: bin/setup.mjs changes only what it says, backs up first and never touches a file it can't read; lib/setup.js draws each step.
import './lib-testenv.mjs' // T211: first, before any Chatdeck module reads the environment
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stubUi } from './lib-stubui.mjs'
import * as su from '../mods/chatdeck/bin/setup.mjs'
const ui = await stubUi()
const { Setup, need } = await ui.load('setup.js')
let passed = 0
const t = async (name, fn) => { try { await fn(); passed++ } catch (e) { console.log('FAIL ' + name + '\n' + (e.stack || e)); process.exitCode = 1 } }
const fresh = () => { const d = mkdtempSync(join(tmpdir(), 'chatdeck-setup-')); return { app: d, data: join(d, 'data'), keys: join(d, 'keys.json'), settings: join(d, 'claude', 'settings.json') } }
const j = (p) => JSON.parse(readFileSync(p, 'utf8'))

await t('its keys are the ones in keys.json', () => assert.deepEqual({ [su.SECTION]: su.KEYS }, JSON.parse(readFileSync(new URL('../keys.json', import.meta.url), 'utf8'))))
await t('keys: made when there is no file, and a second time changes nothing', () => { const p = fresh(); assert.equal(su.addKeys(p).backup, null); assert.deepEqual(j(p.keys)[su.SECTION], su.KEYS); assert.equal(su.addKeys(p).same, true) })
await t('keys: everything else stays, a key of yours wins, and the old file is kept', () => {
  const p = fresh(), old = { global: { a: 'b' }, [su.SECTION]: { 'ctrl-alt-1': 'mine' } }
  writeFileSync(p.keys, '\uFEFF' + JSON.stringify(old)); const r = su.addKeys(p), now = j(p.keys)
  assert.deepEqual(now.global, old.global); assert.equal(now[su.SECTION]['ctrl-alt-1'], 'mine'); assert.equal(now[su.SECTION]['ctrl-shift-k'], 'chatdeck.search')
  assert.ok(readFileSync(r.backup, 'utf8').includes('"mine"')); assert.deepEqual(su.keysState(now), { missing: [], other: ['ctrl-alt-1'] })
})
await t('a file with a mistake in it is never changed', () => {
  const p = fresh(); writeFileSync(p.keys, '{ "a": 1, }'); assert.equal(su.addKeys(p).ok, false); assert.equal(readFileSync(p.keys, 'utf8'), '{ "a": 1, }')
  const q = { ...p, settings: p.keys }; assert.equal(su.connectBar(q, true).ok, false); assert.equal(readFileSync(p.keys, 'utf8'), '{ "a": 1, }'); assert.equal(existsSync(p.data), false)
})
await t('status bar: connects, keeps other settings, and is seen as connected', () => {
  const p = fresh(); assert.equal(su.connectBar(p).ok, true); assert.deepEqual(su.barState(j(p.settings)), { bar: 'on' })
  const q = fresh(); q.settings = join(q.app, 's.json'); writeFileSync(q.settings, '{"model":"x"}'); su.connectBar(q); assert.equal(j(q.settings).model, 'x')
})
await t('status bar: yours is replaced only when asked', () => {
  const p = fresh(); p.settings = join(p.app, 's.json'); const mine = '{"statusLine":{"type":"command","command":"my-bar"}}'; writeFileSync(p.settings, mine)
  const r = su.connectBar(p); assert.equal(r.ok, false); assert.equal(r.other, 'my-bar'); assert.equal(readFileSync(p.settings, 'utf8'), mine)
  const r2 = su.connectBar(p, true); assert.equal(readFileSync(r2.backup, 'utf8'), mine); assert.equal(su.barState(j(p.settings)).bar, 'on'); assert.equal(readdirSync(p.app).filter((f) => f.endsWith('.tmp')).length, 0)
})
await t('the command on Windows and elsewhere', () => {
  assert.equal(su.barCommand('C:\\h\\herdr-app', 'win32'), 'node "C:/h/herdr-app/mods/chatdeck/bin/statusline.mjs"')
  assert.equal(su.barCommand('/h/herdr-app', 'darwin'), 'bash "/h/herdr-app/mods/chatdeck/bin/chatdeck-hook" statusline')
})
const ready = { node: '22.1', claude: '2.1', git: '2.4', team: true, keys: { missing: [], other: [] }, bar: 'on' }
await t('what is still open', () => { assert.equal(need.check(null), true); assert.equal(need.check({ ...ready, git: null }), false); assert.equal(need.keys({ keys: { missing: ['a'] } }), true); assert.equal(need.bar({ bar: 'other' }), true); assert.ok(['check', 'keys', 'bar', 'start'].every((k) => !need[k](ready))) })
// Each step in each state: draws, shows the right button.
let calls
const cx = { notify() {}, sleep: async () => {}, spawn(f) { this.last = f(this) }, stop_propagation() {} }
const host = (o = {}) => ui.host.set({ shared: {}, spaces: [], appHome: () => '/a', exec: async (_n, a) => { calls.push(a.slice(1)); return { stdout: a[1] === 'status' ? JSON.stringify(ready) : '{"ok":true}' } }, ...o })
const at = (n, st, o = {}) => { calls = []; const v = Object.assign(Object.create(Setup.prototype), { p: { overlay: 'o' }, at: n, st, busy: false, msg: null, ...o }); return { v, tree: v.render() } }
const ids = ['su-again', 'su-keys', 'su-bar', 'su-replace', 'su-start']
const shows = (n, st, o) => { const { tree } = at(n, st, o); assert.equal(ui.texts(tree).bad.length, 0); return ids.filter((i) => ui.find(tree, i)).join() }
await t('the button each step shows', () => {
  host()
  assert.equal(shows(0, null), 'su-again'); assert.equal(shows(0, ready), ''); assert.equal(shows(1, { ...ready, keys: { missing: ['x'], other: [] } }), 'su-keys'); assert.equal(shows(1, ready), ''); assert.equal(shows(1, { ...ready, keys: { error: 'x' } }), '')
  assert.equal(shows(2, { ...ready, bar: 'none' }), 'su-bar'); assert.equal(shows(2, { ...ready, bar: 'other', command: 'c' }), 'su-replace'); assert.equal(shows(2, ready), ''); assert.equal(shows(3, ready), 'su-start'); assert.equal(shows(2, null, { busy: true }), '')
})
await t('Connect runs the change, then looks again', async () => { host(); const { tree } = at(2, { ...ready, bar: 'none' }); const b = { n: ui.find(tree, 'su-bar') }; ui.calls(b.n, 'on_click')[0][0]({}, cx); await cx.last; assert.deepEqual(calls, [['bar'], ['status']]) })
console.log('test-setup: ' + passed + ' passed')
