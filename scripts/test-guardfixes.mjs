#!/usr/bin/env node
// What the task gate and its rules read wrongly: commands after a new line or a pipe, variables, files moved out of the install, what a commit adds in the
// same line, harmless commands refused (2>/dev/null, branch --contains, ps -eo etime), and file names with accents, tabs and Windows' backslashes.
import './lib-testenv.mjs' // T211: first, before any Chatdeck module reads the environment
import assert from 'node:assert/strict'
import { writeFileSync, readFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import * as R from '../mods/chatdeck/bin/gaterules.mjs'
import { makeWorld, BIN } from './lib-fakeherdr.mjs'
let passed = 0
const t = async (name, fn) => { try { await fn(); passed++ } catch (e) { console.log('FAIL ' + name + '\n' + (e.stack || e)); process.exitCode = 1 } }
const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'guard-'))), H = '/home/p', ctx = { home: H, cwd: '/w/repo', worktree: '/w/repo', tmp: '/tmp', env: {}, allowed: new Set() }
const kind = (command, tool = 'Bash') => (R.checkRules(tool, { command }, ctx) || {}).kind || null
const git = (dir, ...a) => { const r = spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim() }
const repo = (name) => { const d = join(tmp, name); mkdirSync(d, { recursive: true }); git(d, 'init', '-q', '-b', 'main'); git(d, 'config', 'user.email', 'a@b.c'); git(d, 'config', 'user.name', 'a'); return d }
const put = (d, f, x) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), x) }

await t('the install is seen through a variable, and when something is moved out of it', () => {
  assert.equal(kind('D=$HOME/.config/herdr-app/mods; cp x.js $D/x.js'), 'install'); assert.equal(kind('D=~/.local/bin && echo x > "$D/tool"'), 'install'); assert.equal(kind('mv ~/.config/herdr-app/mods/chatdeck /tmp/x'), 'install'); assert.equal(kind('mv -t /tmp ~/.local/bin/tool'), 'install')
  assert.equal(kind('cp ~/.config/herdr-app/mods/a.js .'), null, 'copying from it only reads'); assert.equal(kind('mv a b # ~/.local/bin'), null)
})
await t('rm -r with a redirect asks about its folders, not about the redirect', () => {
  assert.equal(kind('rm -rf build 2> /dev/null'), null); assert.equal(kind('rm -rf /tmp/x 2>/dev/null || true'), null); assert.equal(kind('rm -rf /etc/x 2> /dev/null'), 'rm')
})
await t('PowerShell paths: a backslash is a letter of the path', () => {
  assert.deepEqual(R.simpleCommands('echo "C:\\new\\x" "a\\$b" "q\\"q"'), [['echo', 'C:\\new\\x', 'a$b', 'q"q']])
  assert.equal(R.memberRemoteRule('PowerShell', { command: 'git -C "C:\\work\\repo" fetch' }).kind, 'fetch'); assert.equal(R.commitCalls(R.shellOf('PowerShell', { command: 'git -C C:\\r commit -m x' }), '/w')[0].dir, '/w/C:\\r')
})
await t('the audit rule: reading is reading, sending is seen in every spelling', () => {
  const a = (tool, ti = {}) => (R.auditRule(tool, ti) || {}).kind || null, sh = (command) => a('Bash', { command })
  for (const n of ['get_link', 'list_marks', 'jira_get_comment', 'searchIssuesToClose']) assert.equal(a('mcp__x__' + n), null, n); for (const n of ['create_view', 'get_or_create_page', 'add_comment', 'mark_read', 'bulk_update_list']) assert.equal(a('mcp__x__' + n), 'external', n)
  assert.equal(sh('curl -s -o /dev/null -w "%{http_code}" https://x.y'), null); assert.equal(sh('curl -so out.txt https://x.y'), 'download'); assert.equal(sh('curl --output=out.txt https://x.y'), 'download'); assert.equal(sh('curl -o /dev/null -O https://x.y/a https://x.y/b'), 'download'); assert.equal(sh('curl --request=POST https://x.y'), 'external'); assert.equal(sh('curl -sXDELETE https://x.y'), 'external')
})
await t('the key rule: ps with a format and setting a variable are fine; printing the environment is not', () => {
  const k = (command) => Boolean(R.keyRule('Bash', { command })); for (const c of ['ps -eo etime', 'ps -fC node', 'ps axo etime', 'ps -ef', 'declare -x FOO=1']) assert.equal(k(c), false, c)
  for (const c of ['ps auxe', 'ps eww 12', 'ps -E', 'ps -eo pid e', 'declare -x', 'declare -p', 'export -p', 'env']) assert.equal(k(c), true, c)
})
await t('a read-only task may list branches and tags by name, and nothing that changes them', () => {
  const ro = (command) => Boolean(R.readOnlyRule('Bash', { command }, { cwd: '/w/repo', home: H, allow: ['/tmp'] }))
  for (const c of ['git branch --contains abc', 'git branch -a --merged main', "git tag -l 'v1*'", 'git tag -n3 v1', 'git branch', 'cd /tmp/x && sed -i s/a/b/ f']) assert.equal(ro(c), false, c)
  for (const c of ['git branch new', 'git branch -D x', 'git branch -u origin/x', 'git branch --unset-upstream', 'git tag v1', 'git tag -a v1', 'cd src && sed -i s/a/b/ f', 'cd /tmp && sed -i s/a/b/ /w/repo/f']) assert.equal(ro(c), true, c)
})
await t('the lead may look at the selftest and run one test file', () => {
  for (const c of ['grep -n foo mods/x/selftest.mjs', 'wc -l selftest.mjs', 'node --check selftest.mjs', 'pytest tests/test_a.py', 'pytest -q tests/test_a.py::test_x']) assert.equal(R.leadHeavy(c), null, c); for (const c of ['node bin/selftest.mjs', 'timeout 60 node selftest.mjs', 'pytest', 'pytest tests', 'pytest test_a.py test_b.py', 'pytest tests/ test_a.py']) assert.equal(R.leadHeavy(c).kind, 'tests', c)
})
await t('a commit is checked for what the same command adds: changed files, new ones and named ones', async () => {
  const { commitDenyHits } = await import('../mods/chatdeck/bin/release.mjs'), d = repo('deny'); put(d, 'a.txt', 'one\n'); put(d, 'b.txt', 'one\n'); git(d, 'add', '.'); git(d, 'commit', '-qm', 'x'); put(d, 'a.txt', 'one\nacme\n'); put(d, 'new.txt', 'acme\n')
  const g = (...a) => { const x = spawnSync('git', ['-C', d, ...a], { encoding: 'utf8' }); return { code: x.status, out: (x.stdout || '').trim() } }, hits = (c) => { const [k] = R.commitCalls(c, d); return commitDenyHits(g, [{ re: /acme/i, line: 1 }], { text: 'git commit', all: k.all, add: k.add, force: k.force, dir: k.dir }).length }
  assert.equal(hits('git commit -m x'), 0); assert.equal(hits('git add b.txt && git commit -m x'), 0, 'only what is added'); assert.ok(hits('git add a.txt && git commit -m x')); assert.ok(hits('git add new.txt && git commit -m x')); assert.ok(hits('git add -A; git commit -m x')); assert.ok(hits('git add "$F" && git commit -m x')); assert.ok(hits('git commit -m x a.txt')); assert.equal(hits('git commit -m a.txt b.txt'), 0); assert.equal(hits('git commit -m x > a.txt'), 0)
  put(d, '.gitignore', 'new.txt\n'); assert.equal(hits('git add b.txt . && git commit -m x') > 0, true); git(d, 'checkout', 'a.txt'); assert.equal(hits('git add . && git commit -m x'), 0); assert.ok(hits('git add -f new.txt && git commit -m x'))
})

// ---- the gate itself
const w = makeWorld(), a = w.addMember('ann'), main = repo('main'); put(main, 'f', 'x\n'); git(main, 'add', '.'); git(main, 'commit', '-qm', 'x')
w.writeTeam?.({}); { const f = join(w.dir, 'team.json'), i = JSON.parse(readFileSync(f, 'utf8')); writeFileSync(f, JSON.stringify({ ...i, cwd: main })) }
git(main, 'worktree', 'add', '-q', join(tmp, 'wt'), '-b', 'work/ann'); writeFileSync(join(w.dir, 'worktrees.json'), JSON.stringify({ ann: { path: join(tmp, 'wt'), branch: 'work/ann' } }))
const G = await import('../mods/chatdeck/bin/taskgate.mjs'), board = (doing) => writeFileSync(join(w.dir, 'board.json'), JSON.stringify({ nextId: 9, tasks: doing ? [{ id: 'T1', title: 'x', status: 'doing', owner: 'ann', history: [] }] : [] }))
const gate = async (command, { tool = 'Bash', cwd = main } = {}) => { const r = await G.runGate(['--team', w.teamId, '--name', 'ann'], { tool_name: tool, tool_input: { command }, cwd }, { ...process.env, ...w.env, HC_TERMINAL_ID: a }, cwd); return { code: r.code ?? r.status ?? 0, text: String(r.err || r.stderr || '') + String(r.out || r.stdout || '') } }
await t('without a task only the team\'s own commands pass, wherever in the line another one stands', async () => {
  board(false); const ok = async (c) => (await gate(c)).code === 0
  for (const c of ['team board', 'team board | head -5', 'team board | jq .tasks 2>/dev/null', 'team report "a; b & c\nd"', 'team report "$(git log -1 --oneline)"', "team report \"$(cat <<'E'\nrun it; now\nE\n)\""]) assert.ok(await ok(c), c)
  for (const c of ['team board\nnpm run build', 'team board | sh', 'team board & npm test', 'team report "$(npm test)"']) assert.ok(!(await ok(c)), c)
})
await t('switching a shared folder\'s branch is refused in every form; the member\'s own is not', async () => {
  board(true); const no = async (c) => /would switch the branch/.test((await gate(c)).text)
  for (const c of ['git switch other', 'ls\ngit switch other', 'true | git switch other', 'env A=1 git checkout other', 'x=$(git switch other)', '/usr/bin/git switch other', 'git --no-pager switch other']) assert.ok(await no(c), c)
  for (const c of ['cd ' + join(tmp, 'wt') + '\ngit switch other', 'git -C ' + join(tmp, 'wt') + ' switch other', 'git checkout -- f', 'echo "git switch other"', 'git log --grep "checkout x"']) assert.ok(!(await no(c)), c)
})
await t('reading Claude Code\'s settings is allowed, also with 2>/dev/null; writing them is not', async () => {
  board(true); const no = async (c) => /permission rules among them/.test((await gate(c)).text)
  for (const c of ['cat .claude/settings.json 2>/dev/null', 'jq ".a > 1" .claude/settings.local.json 2>&1', 'grep x .claude/settings.json &>/dev/null']) assert.ok(!(await no(c)), c); for (const c of ['echo {} > .claude/settings.json', "eval 'echo {} > .claude/settings.json'", 'jq . x >.claude/settings.local.json 2>/dev/null', 'bash -c "echo {} > .claude/settings.json"', 'tee .claude/settings.json < x']) assert.ok(await no(c), c)
})

// ---- file names, snapshots, evidence
await t('a file name with accents is kept as it is, in evidence, install and history', async () => {
  const E = await import('../mods/chatdeck/bin/evidence.mjs'), I = await import('../mods/chatdeck/bin/installdev.mjs'), P = await import('../mods/chatdeck/bin/provcapture.mjs'), d = repo('names'); put(d, 'mods/a/é.js', '1\n'); git(d, 'add', '.'); git(d, 'commit', '-qm', 'x'); const base = git(d, 'rev-parse', 'HEAD')
  put(d, 'mods/a/é.js', '2\n'); put(d, 'mods/a/ü.js', '1\n2\n'); const f = E.diffOf(d, base).files; assert.deepEqual(f.map((x) => [x.path, x.add]), [['mods/a/é.js', 1], ['mods/a/ü.js', 2]]); git(d, 'add', '.'); git(d, 'commit', '-qm', 'y'); assert.deepEqual(I.changedFiles(d, base, 'main').map((x) => x.path).sort(), ['mods/a/é.js', 'mods/a/ü.js'].sort())
  const home = join(tmp, 'home'); put(home, 'mods/a/é.js', '2\n'); assert.deepEqual(I.staleFiles(d, 'main', home, []), [])
  assert.equal(P.fileKey('C:\\r', 'C:\\r\\src\\a.js', true), 'src/a.js'); assert.equal(P.fileKey('/r', '/r/a\\b.js', false), 'a\\b.js')
})
await t('a check stays fresh over the commit of a file with Windows line ends (core.autocrlf)', async () => {
  const E = await import('../mods/chatdeck/bin/evidence.mjs'), d = repo('crlf'); put(d, 'a.txt', 'one\r\n'); git(d, 'add', '.'); git(d, 'commit', '-qm', 'x'); git(d, 'config', 'core.autocrlf', 'input'); put(d, 'a.txt', 'one\r\ntwo\r\n'); put(d, 'n.txt', 'new\r\n')
  const before = E.treeFingerprint(d); spawnSync('git', ['-C', d, 'add', '.']); git(d, 'commit', '-qm', 'y'); assert.equal(E.treeFingerprint(d), before); put(d, 'a.txt', 'one\r\nthree\r\n'); assert.notEqual(E.treeFingerprint(d), before)
})
await t('unfinished work is seen and restored whatever the person\'s git settings say', async () => {
  const W = await import('../mods/chatdeck/bin/wip.mjs'), d = repo('wip'); put(d, 'a.txt', Array.from({ length: 20 }, (_, i) => 'l' + i).join('\n') + '\n'); git(d, 'add', '.'); git(d, 'commit', '-qm', 'x'); git(d, 'config', 'status.showUntrackedFiles', 'no'); git(d, 'config', 'diff.context', '0'); put(d, 'new.txt', 'x\n'); assert.equal(W.isDirty(d), true)
  put(d, 'a.txt', readFileSync(join(d, 'a.txt'), 'utf8').replace('l9\n', 'l9\nmine\n')); const s = W.snapshot(d, { team: 'x', task: 'T1', why: 'test', member: 'a' }); assert.ok(s.sha, JSON.stringify(s)); git(d, 'checkout', '-q', 'a.txt'); rmSync(join(d, 'new.txt')); put(d, 'a.txt', 'top\n' + readFileSync(join(d, 'a.txt'), 'utf8'))
  git(d, 'commit', '-qam', 'top'); const r = W.restore(d, { team: 'x', task: 'T1' }); assert.equal(r.ok, true, JSON.stringify(r)); assert.match(readFileSync(join(d, 'a.txt'), 'utf8'), /^top\nl0\n[^]*l9\nmine\nl10\n/); assert.equal(readFileSync(join(d, 'new.txt'), 'utf8'), 'x\n')
})
await t('the empty tree is git\'s own', () => { const d = repo('empty'); const src = readFileSync(join(BIN, 'stages.mjs'), 'utf8'); assert.equal(/EMPTY_TREE = '(\w+)'/.exec(src)[1], spawnSync('git', ['-C', d, 'hash-object', '-t', 'tree', '--stdin'], { input: '', encoding: 'utf8' }).stdout.trim()) })
await t('a chat keeps its title when that is no longer at either end of its log', async () => {
  const d = join(tmp, 'hist', 'p'); mkdirSync(d, { recursive: true }); const f = join(d, 's1.jsonl'), line = (o) => JSON.stringify({ sessionId: 's1', cwd: '/w', ...o }) + '\n', cache = join(tmp, 'hist', 'cache.json'), req = join(tmp, 'hist', 'req.json'), pad = (n) => Array.from({ length: n }, () => line({ type: 'assistant', x: 'y'.repeat(1000) })).join('')
  const list = () => { writeFileSync(req, JSON.stringify({ dirs: [d], files: [], cache })); return JSON.parse(spawnSync('node', [join(BIN, 'history.mjs'), req], { encoding: 'utf8' }).stdout).items[0] }
  const head = line({ type: 'user', message: { content: 'hello' } }) + pad(600); writeFileSync(f, head + line({ type: 'ai-title', aiTitle: 'Named' })); assert.equal(list().title, 'Named'); writeFileSync(f, head + line({ type: 'ai-title', aiTitle: 'Named' }) + pad(1200)); assert.equal(list().title, 'Named')
})
await t('auto-approve does not take a command that writes for one that reads', async () => {
  const A = await import('../mods/chatdeck/bin/autoapprove.mjs'), src = readFileSync(join(BIN, 'autoapprove.mjs'), 'utf8'), body = src.slice(src.indexOf('const RO = new Set'), src.indexOf('// ---- The never list')), ro = new Function('redirectAt', body + '; return readOnlyCmd')(R.redirectAt); assert.ok(A)
  const is = (c) => R.simpleCommands(c).every((raw) => ro({ raw, w: raw, name: raw[0], args: raw.slice(1) })); for (const c of ['sort -oX a', 'sort -uo x a', 'uniq a b', 'uniq -c a b', 'tree -o x', 'git log --output=x', 'git show --output x', 'git reflog expire --all', 'git reflog delete x']) assert.equal(is(c), false, c); for (const c of ['sort -u a', 'uniq -c a', 'uniq -f 2 a', 'tree -L 2', 'git log --oneline', 'git reflog', 'git reflog show main']) assert.equal(is(c), true, c)
})
rmSync(tmp, { recursive: true, force: true })
console.log(passed + ' passed' + (process.exitCode ? ', some FAILED' : ''))
