#!/usr/bin/env node
// Team commands that did something else than they said: permission rules written over a damaged settings file, another team deleted, a member whose program
// ended taken for running, answers and requests lost by --fyi and --now, tasks owned by a terminal's address, two answers at the same moment.
import './lib-testenv.mjs' // T211: first, before any Chatdeck module reads the environment
import assert from 'node:assert/strict'
import { writeFileSync, readFileSync, existsSync, mkdirSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync, spawn } from 'node:child_process'
import { makeWorld, BIN } from './lib-fakeherdr.mjs'
let passed = 0
const t = async (name, fn) => { try { await fn(); passed++ } catch (e) { console.log('FAIL ' + name + '\n' + (e.stack || e)); process.exitCode = 1 } }
const json = (r) => { assert.equal(r.status, 0, r.stderr + r.stdout); return JSON.parse(r.stdout) }
const refused = (r, re) => { assert.notEqual(r.status, 0, 'expected a refusal: ' + r.stdout); assert.match(r.stderr + r.stdout, re) }
const iso = (ms = 0) => new Date(Date.now() + ms).toISOString(), M = ['--model', 'haiku', '--effort', 'low']
function world() {
  const w = makeWorld(); mkdirSync(join(w.app, 'mods'), { recursive: true }); symlinkSync(join(BIN, '..'), join(w.app, 'mods', 'chatdeck')); w.env.CHATDECK_SPAWN_WAIT_MS = '0'; w.env.CHATDECK_RESUME_GAP_S = '0'
  w.file = (f, v) => (v === undefined ? (existsSync(join(w.dir, f)) ? JSON.parse(readFileSync(join(w.dir, f), 'utf8')) : null) : writeFileSync(join(w.dir, f), JSON.stringify(v)))
  w.tasks = (a) => w.file('board.json', { nextId: 50, tasks: a.map((x) => ({ title: x.id, notes: '', status: 'todo', owner: null, after: null, history: [], created: iso(), updated: iso(), ...x })) })
  w.task = (id) => w.board().tasks.find((x) => x.id === id); w.sent = (to) => w.callArgs().filter((c) => c[0] === 'send' && c[1] === to).map((c) => c[2])
  w.end = (a, state = 'finished') => { const s = w.state(); s.terminals.find((x) => x.address === a).state = state; w.writeState(s) }
  w.watch = () => { const r = spawnSync('node', [join(BIN, 'watchdog.mjs'), '--team', w.teamId, '--once'], { encoding: 'utf8', cwd: w.home, env: w.env }); assert.equal(r.status, 0, r.stderr) }
  return w
}

await t('a rule is not written over settings that can not be read', () => {
  const w = world(), f = join(w.home, '.claude', 'settings.local.json'), had = '{ "permissions": { "deny": ["Bash(rm:*)"], } }'; mkdirSync(join(w.home, '.claude'), { recursive: true }); writeFileSync(f, had)
  refused(w.team('perms', '--apply', 'Bash(ls:*)'), /can't be read.*no rule was changed/); assert.equal(readFileSync(f, 'utf8'), had)
  writeFileSync(f, had.replace('], }', '] }')); json(w.team('perms', '--apply', 'Bash(ls:*)')); assert.deepEqual(JSON.parse(readFileSync(f, 'utf8')).permissions, { deny: ['Bash(rm:*)'], allow: ['Bash(ls:*)'] })
})
await t('a team session deletes no other team, and a team id is a name, not a path', () => {
  const w = world(), a = w.addMember('dev'), other = join(w.dir, '..', 'other'); mkdirSync(other); writeFileSync(join(other, 'team.json'), '{"id":"other"}')
  const run = (env, ...x) => spawnSync('node', [join(BIN, 'team.mjs'), 'delete', ...x], { encoding: 'utf8', cwd: w.home, env: { ...w.env, ...env } })
  refused(run({ HC_TERMINAL_ID: a }, 'other', '--force'), /another team/); assert.ok(existsSync(other)); refused(run({}, '.', '--force'), /no team \./); assert.ok(existsSync(w.dir)); assert.equal(json(run({}, 'other')).deleted, 'other')
})
await t('a member whose program has ended is brought back by resume, start and a task for it', () => {
  const w = world(), a = w.addMember('carl', { session: 's-1' }); w.file('log.jsonl', undefined); writeFileSync(join(w.dir, 'log.jsonl'), JSON.stringify({ t: iso(-6e4), kind: 'start', from: 'lead', to: 'carl', address: a, role: 'implementer', model: 'haiku', effort: 'low' }) + '\n'); w.end(a)
  assert.deepEqual(json(w.team('resume', 'carl')).resumed.map((x) => x.name), ['carl']); const b = w.state().terminals.find((x) => x.address !== a).address
  json(w.team('send', 'carl', 'hello', '--no-task', '--direct')); assert.equal(w.sent(b).length, 1, 'the running one gets it'); assert.equal(w.sent(a).length, 0)
  w.end(b); const r = json(w.team('task', 'add', 'more', '--for', 'carl')); assert.match(r.note, /had ended, so it was resumed/); for (const x of w.state().terminals) w.end(x.address); assert.equal(json(w.team('start', 'carl', 'anew', ...M)).started, 'carl')
})
await t('an answer with --fyi answers, and --expect with --fyi is refused', () => {
  const w = world(), a = w.addMember('ann'), e = w.addMember('eve'); json(w.as(e, 'send', 'ann', 'which port?', '--expect', '--direct', '--no-task')); assert.equal(w.file('requests.json')[0].status, 'open')
  json(w.as(a, 'send', 'eve', '8080', '--re', 'R1', '--fyi', '--direct', '--no-task')); assert.equal(w.file('requests.json')[0].status, 'answered'); assert.match(w.sent(e).pop(), /re="R1">8080/)
  refused(w.as(a, 'send', 'eve', 'and yours?', '--expect', '--fyi'), /use one of them/)
})
await t('send --now answers a request with --re, and refuses --expect', () => {
  const w = world(), lead = w.addMember('lead', { role: 'lead' }), e = w.addMember('eve'); json(w.as(e, 'send', 'lead', 'which port?', '--expect')); json(w.as(lead, 'send', 'eve', '8080', '--now', '--re', 'R1'))
  assert.equal(w.file('requests.json')[0].status, 'answered'); assert.match(w.sent(e).pop(), /urgent="true" re="R1">8080</); refused(w.as(lead, 'send', 'eve', 'x', '--now', '--expect'), /does not open a request/); refused(w.as(lead, 'send', 'eve', 'x', '--now', '--re', 'R9'), /no request R9/)
})
await t('a task given to a terminal by its address or Herdr name is its member\'s', () => {
  const w = world(), a = w.addMember('bob'); w.tasks([{ id: 'T1' }, { id: 'T2', status: 'doing', owner: 'x' }]); json(w.team('task', 'assign', 'T1', a)); assert.equal(w.task('T1').owner, 'bob')
  assert.equal(json(w.team('task', 'add', 'one', '--for', w.teamId + '-bob')).owner, 'bob'); const c = json(w.team('task', 'split', 'T2', 'part', '--for', a)).split; assert.equal(w.task(c).owner, 'bob'); json(w.team('task', 'handoff', 'T2', a, '--in', join(BIN, '..'), '--force')); assert.equal(w.task('T2').owner, 'bob')
})
await t('a member stopped and later started anew is found when a restart ends it', async () => {
  const w = world(); json(w.team('start', 'carl', 'one', ...M)); json(w.team('stop', 'carl')); assert.equal(w.file('ended.json').carl.resumedAt, null); json(w.team('start', 'carl', 'two', ...M, '--new')); assert.ok(w.file('ended.json').carl.resumedAt)
  w.tasks([{ id: 'T1', status: 'doing', owner: 'carl' }]); const K = await import('../mods/chatdeck/bin/teamkit.mjs'); assert.equal(K.interruptedTasks(w.teamId, new Set()).length, 1)
})
await t('FYIs go back when a resumed member ends at once', () => {
  const w = world(), a = w.addMember('carl', { session: 's-1' }); writeFileSync(join(w.dir, 'log.jsonl'), JSON.stringify({ t: iso(-6e4), kind: 'start', from: 'lead', to: 'carl', address: a, role: 'implementer', model: 'haiku', effort: 'low' }) + '\n'); w.end(a)
  w.file('fyi.json', [{ to: 'carl', from: 'lead', text: 'the port is 8080', at: iso() }]); w.env.FAKE_HC_ENDS = '1'; const r = json(w.team('resume', 'carl')); assert.match(r.skipped[0].why, /exited at once/); assert.equal(w.file('fyi.json').length, 1)
})
await t('two answers at the same moment make the tasks once', async () => {
  const w = world(); w.addMember('lead', { role: 'lead' }); w.file('questions.json', [{ id: 'Q1', q: 'Which?', multi: true, options: ['1. A', '2. B'], status: 'open', from: 'lead', at: iso(), round: { topic: 'x', spec: 's', request: 'A1', items: [{ n: 1, title: 'A' }, { n: 2, title: 'B' }] } }])
  const codes = await Promise.all([1, 2, 3].map(() => new Promise((done) => spawn('node', [join(BIN, 'team.mjs'), 'answer', 'Q1', 'all', '--team', w.teamId], { cwd: w.home, env: w.env, stdio: 'ignore' }).on('exit', done))))
  assert.deepEqual(codes.sort(), [0, 1, 1]); assert.equal(w.board().tasks.length, 2); assert.ok(!existsSync(join(w.dir, 'board.lock')))
})
await t('a team that ended is logged as ended once, also when another one\'s name begins the same', async () => {
  const w = world(), d = join(w.dir, '..', w.teamId + '-2'); mkdirSync(d); writeFileSync(join(d, 'team.json'), JSON.stringify({ id: w.teamId + '-2', name: 'z' })); const s = w.state(); s.terminals.push({ address: 't90', name: w.teamId + '-2-lead', state: 'live', status: 'idle', labels: { team: w.teamId + '-2', role: 'lead', 'chatdeck.name': 'lead' } }); w.writeState(s)
  w.file('watch-state.json', { members: {}, limitStopped: {}, emptySince: Date.now() - 36e5 }); const said = () => w.log().filter((e) => /no live members/.test(e.text || '')).length
  const p = spawn('node', [join(BIN, 'watchdog.mjs'), '--all', '--child'], { cwd: w.home, env: { ...w.env, CHATDECK_WATCH_EVERY_MS: '200' }, stdio: 'ignore' })
  try { for (let i = 0; i < 80 && !said(); i++) await new Promise((r) => setTimeout(r, 100)); assert.equal(said(), 1); await new Promise((r) => setTimeout(r, 2500)); assert.equal(said(), 1) } finally { p.kill('SIGKILL') }
})
console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''))
