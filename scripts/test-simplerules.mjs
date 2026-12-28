// The fixed forms of a permission, the connector list of an audit team, and the short list of commands that are approved without asking.
import './lib-testenv.mjs'
import assert from 'node:assert/strict'
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { makeWorld } from './lib-fakeherdr.mjs'
const R = await import('../mods/chatdeck/bin/gaterules.mjs'), A = await import('../mods/chatdeck/bin/autoapprove.mjs')
let passed = 0, failed = 0
const t = async (name, fn) => { try { await fn(); passed++ } catch (e) { failed++; console.log('FAIL ' + name + '\n' + (e.stack || e)) } }
const json = (r) => { assert.equal(r.status, 0, r.stderr + r.stdout); return JSON.parse(r.stdout) }
function world() { const w = makeWorld(); w.file = (f, v) => (v === undefined ? (existsSync(join(w.dir, f)) ? JSON.parse(readFileSync(join(w.dir, f), 'utf8')) : null) : writeFileSync(join(w.dir, f), JSON.stringify(v))); w.tasks = (a) => w.file('board.json', { nextId: 50, tasks: a.map((x) => ({ notes: '', owner: null, after: null, history: [], ...x })) }); return w }
const T = (...texts) => texts.map((text) => ({ text }))

await t('the fixed forms are clear, in every spelling that says the same', () => {
  const p = (x) => { const d = R.parseDecision(x); return [d.kinds.join() || d.tools.join(), d.once ? 'once' : d.until || '', d.clear] }
  for (const x of ['allow push', 'Allow push.', 'allow push -- for 0.1.25', 'allow push (for the release)', 'allow push: said so in chat']) assert.deepEqual(p(x), ['push', '', true], x)
  for (const x of ['allow push once', 'allow push --once', 'allow push -- once', 'allow push (once)', 'allow push, once', 'allow push once -- for 0.1.25', 'allow push once (0.1.25)']) assert.deepEqual(p(x), ['push', 'once', true], x)
  for (const x of ['allow push until T12', 'allow push until t12 is done', 'allow push --until T12 -- the hotfix']) assert.deepEqual(p(x), ['push', 'T12', true], x)
  for (const x of ['forbid push', 'forbid push until friday', 'forbid push -- once used by ann']) assert.deepEqual(p(x), ['push', '', true], x)
  assert.deepEqual(p('allow tool mcp__db__query, mcp__x__*'), ['mcp__db__query,mcp__x__*', '', true])
})
await t('any other allow is unclear, and says which forms there are', () => {
  for (const x of ['allow push once CI is green', 'allow push -- once CI is green', 'allow push for this week', 'allow release 0.1.25', 'allow push until friday', 'allow push once until T12', 'allow external once', 'allow tool query', 'allow tool *', 'allow tool mcp__*', 'allow tool mcp__a__b once']) { assert.equal(R.parseDecision(x).clear, false, x); assert.match(R.unclearAllow(x), /Use one of these/, x) }
  for (const x of ['use tabs', 'allow nothing', 'allow installation', 'forbid push for now', 'allow push\nforbid pr']) assert.equal(R.unclearAllow(x), null, x)
})
await t('decisions recorded before the fixed forms: a forbid holds, "once" anywhere is one use, the rest is as it was', () => {
  assert.deepEqual([...R.allowedKinds(T('allow push for this week'))], ['push']); assert.equal(R.onceKinds(T('allow push for this week')).size, 0)
  for (const x of ['allow push once CI is green', 'allow push just once', 'allow push (as I said once)']) assert.deepEqual([...R.onceKinds(T(x))], ['push'], x)
  assert.equal(R.allowedKinds(T('allow all', 'forbid push for now')).has('push'), false); assert.equal(R.auditAllowed(T('allow all')).size, 0); assert.equal(R.fetchAllowed(T('allow all')), false); assert.equal(R.fetchAllowed(T('allow fetch', 'forbid fetch')), false)
})
await t('team decided records only a fixed form, and the answer says how long it holds', () => {
  const w = world(); w.tasks([{ id: 'T1', title: 'a', status: 'todo' }, { id: 'T2', title: 'b', status: 'done' }]); const say = (x) => w.team('decided', x), n = () => (w.file('decisions.json') || []).length
  for (const [x, why] of [['allow push once CI is green', /Use one of these/], ['allow push until T9', /T9 is not on the board/], ['allow push until T2', /T2 is done already/]]) { const r = say(x); assert.notEqual(r.status, 0, x); assert.match(r.stderr, why, x) }
  json(say('use tabs')); assert.equal(n(), 1, 'what was refused is not recorded')
  assert.equal(json(say('allow push, pr once')).allowed, 'push: for one use; pr: for one use'); assert.equal(json(say('allow push until T1')).allowed, 'push: until T1 is done'); assert.match(json(say('allow pushing')).permissions, /No permission was opened/)
  assert.match(json(say('allow tool mcp__db__query')).permissions, /only held back in audit and scan teams/)
  assert.match(w.team('permissions').stdout, /push, pr: allowed/); const b = w.board(); b.tasks[0].status = 'done'; w.file('board.json', b); assert.match(w.team('permissions').stdout, /pr: allowed; push, release, install: closed/)
  json(say('allow push')); assert.match(w.team('permissions').stdout, /push, pr: allowed/, 'a later allow holds')
})
await t('a permission until a task ends when the task is done or gone, also for a connector tool', () => {
  const D = T('allow push', 'allow push, rm until T1', 'allow tool mcp__db__query until T1'), on = R.endedTurned(D, () => true), off = R.endedTurned(D, () => false)
  assert.deepEqual([...R.allowedKinds(on)], ['push', 'rm']); assert.equal(R.toolSaid(on, 'mcp__db__query'), true); assert.deepEqual([...R.allowedKinds(off)], []); assert.equal(R.toolSaid(off, 'mcp__db__query'), false)
})
await t('audit teams: a plainly reading name passes, anything else needs an entry, and the entry decides', () => {
  const a = (tool, ti = {}, d = []) => (R.auditRule(tool, ti, R.auditAllowed(d), R.toolSaid(d, tool)) || {}).kind || null
  for (const x of ['mcp__github__list_issues', 'mcp__clickup__clickup_get_task', 'mcp__crm__searchContacts', 'mcp__chrome-devtools__click', 'mcp__plugin_a_playwright__browser_navigate']) assert.equal(a(x), null, x)
  for (const x of ['mcp__db__query', 'mcp__supabase__execute_sql', 'mcp__crm__update_contact', 'mcp__crm__get_or_create', 'mcp__x__run_report', 'mcp__chrome-devtools__upload_file']) assert.equal(a(x, { query: 'select 1' }), 'external', x)
  assert.equal(a('mcp__drive__download_file'), 'download'); assert.match(R.auditRule('mcp__db__query', {}).message, /allow tool mcp__db__query/)
  assert.equal(a('mcp__db__query', { query: 'drop table x' }, T('allow tool mcp__db__query')), null, 'what a query does is not guessed'); assert.equal(a('mcp__db__other', {}, T('allow tool mcp__db__query')), 'external'); assert.equal(a('mcp__db__other', {}, T('allow tool mcp__db__*')), null)
  assert.equal(a('mcp__db__other', {}, T('allow tool mcp__db__*', 'forbid tool mcp__db__other')), 'external'); assert.equal(a('mcp__github__list_issues', {}, T('forbid tool mcp__github__*')), 'external'); assert.equal(a('mcp__crm__update_contact', {}, T('allow external')), null)
})
await t('approved without asking: plain reading only; the rest is for the judge, never refused', () => {
  const v = (command) => A.decide('Bash', { command }, { home: '/home/p', cwd: '/w/repo', worktree: '/w/repo', tmp: '/tmp', env: {}, decisions: [] }).verdict
  for (const c of ['ls -la', 'cat a.txt | head -5', "grep -n 'foo$' src/*.js", 'grep "a\\|b" f 2>/dev/null', 'git status', 'git -C sub log --oneline -5', 'git diff HEAD~1 -- a.js', 'git branch -a', 'find . -name "*.js" -maxdepth 2', "sed -n '10,20p' a.js", 'sort -k2,2nr a | uniq -c', 'cd src && ls; wc -l a.js', 'rg -n foo src 2>&1 | head']) assert.equal(v(c), 'approve', c)
  for (const c of ['X=a; cat $X', 'cat $(git ls-files)', 'cat `ls`', 'for f in a b; do cat $f; done', 'FOO=1 ls', '/bin/ls', 'cat <<E\nx\nE', 'ls > out', 'cat a>b', 'sort -o out a', 'sort -uo out a', 'sort --output=x a', 'uniq a b', 'find . -delete', 'find . -exec cat {} +', "sed -i 's/a/b/' f", "sed -n 's/a/b/w out' f", "sed -n '1e id' f", 'rg --pre ./x y', 'git diff --output=x', 'git diff --ext-diff', 'git -c core.pager=x log', 'git grep -Ox y', 'git branch new', 'git remote add a b', 'git tag v1', 'git stash', 'date -s 1', 'echo "a\' $(npm test) \'b"', 'ls "$(npm test)"', "echo 'a' $'\\x24(id)'", 'timeout 5 ls', 'constructor', 'cat a\\ b']) assert.notEqual(v(c), 'approve', c)
})
console.log(passed + ' passed' + (failed ? ', ' + failed + ' FAILED' : '')); process.exitCode = failed ? 1 : 0
