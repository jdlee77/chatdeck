// A Night Shift's place in git (specs/night-shift.md sections 3 and 5, layer 2): its start tag, its branch, its worktrees, and the check on what a
// task really changed before that goes on the night branch. Agents can't do any of this; Chatdeck does. The person's folder and main are never touched.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { protectedFile, NO_REMOTE } from './nightguard.mjs'

export const MAX_MOVES = 10
/** git in dir. No hooks, no other repository, nobody asked: these run while the person is away. */
export function git(dir, args, { ok = false } = {}) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' }
  for (const k of Object.keys(env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|CONFIG.*|OBJECT_DIRECTORY|NAMESPACE)$/.test(k)) delete env[k]
  const r = spawnSync('git', ['-c', 'core.hooksPath=' + join(dir, '.no-hooks-here'), ...NO_REMOTE.flatMap((k) => ['-c', k + '=never']), '-c', 'core.quotePath=false', '-c', 'commit.gpgSign=false', '-c', 'tag.gpgSign=false', '-c', 'core.fsmonitor=false', ...args], { cwd: dir, encoding: 'utf8', env, maxBuffer: 256 * 1024 * 1024, windowsHide: true })
  if (r.status !== 0 && !ok) throw new Error('git ' + args[0] + ': ' + (r.stderr || r.error?.message || 'failed').trim().split('\n').at(-1))
  return { code: r.status, out: r.stdout || '' }
}
const line = (dir, args) => git(dir, args).out.trim()
const has = (dir, ref) => git(dir, ['rev-parse', '--verify', '--quiet', ref], { ok: true }).code === 0

/** The project's main branch: what GitHub calls the default, else main or master. */
export function mainBranch(repo) {
  const o = git(repo, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'], { ok: true }).out.trim().replace(/^origin\//, '')
  const b = [o, 'main', 'master'].find((x) => x && has(repo, 'refs/heads/' + x))
  if (!b) throw new Error('this project has no main branch on this computer')
  return b
}
/** The tag at the start, the night branch from it, and a folder of its own for that branch. dir: where the shift's worktrees go, outside the project. */
export function openNight(repo, dir, date) {
  const main = mainBranch(repo), start = line(repo, ['rev-parse', 'refs/heads/' + main])
  let name = date
  for (let n = 2; has(repo, 'refs/heads/night-shift/' + name) || has(repo, 'refs/tags/night-shift/' + name + '-start'); n++) name = date + '-' + n
  const branch = 'night-shift/' + name, tag = branch + '-start', worktree = join(dir, name, 'night')
  mkdirSync(dirname(worktree), { recursive: true })
  git(repo, ['tag', tag, start])
  git(repo, ['worktree', 'add', '--quiet', '-b', branch, worktree, start])
  return { repo, main, start, branch, tag, worktree, name, dir: join(dir, name) }
}
/** A task's own branch and folder, from where the night is now. */
export function openTask(night, id) {
  if (!/^[A-Za-z0-9][\w-]{0,40}$/.test(id)) throw new Error('a task id is letters, digits, - and _')
  const branch = 'night-task/' + night.name + '/' + id, worktree = join(night.dir, 'task-' + id)
  if (existsSync(worktree)) throw new Error('task ' + id + ' already has a folder')
  const base = line(night.worktree, ['rev-parse', 'HEAD'])
  git(night.repo, ['worktree', 'add', '--quiet', '-b', branch, worktree, base])
  return { id, branch, worktree, base }
}
export const wasThere = (dir, start, rel) => git(dir, ['cat-file', '-e', start + ':' + rel.replace(/\\/g, '/')], { ok: true }).code === 0

const LEAKS = [[/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'], [/\b(AKIA|ASIA)[A-Z0-9]{16}\b/, 'an AWS key'], [/\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})/, 'a GitHub token'], [/\bsk-ant-[\w-]{20,}/, 'an Anthropic key'], [/\bsk_live_[A-Za-z0-9]{16,}/, 'a Stripe key'], [/\bxox[abprs]-[\w-]{20,}/, 'a Slack token']]
/** Everything wrong with the change from base to head, in plain words. Empty: it may go on the night branch. */
export function checkChange(dir, start, base, head, offLimits = []) {
  const bad = []
  if (git(dir, ['merge-base', '--is-ancestor', base, head], { ok: true }).code !== 0) return ['It doesn\'t build on the night\'s work: its history was rewritten.']
  // Every commit, not only the end: a secret added and taken out again is still in the history.
  const steps = line(dir, ['rev-list', '--reverse', base + '..' + head]).split('\n').filter(Boolean)
  if (!steps.length) return ['It has no commits.']
  const look = (from, to, whole) => {
    const f = git(dir, ['diff', '--raw', '-z', '-M90%', '-l0', '--no-ext-diff', '--no-textconv', from, to]).out.split('\0'); let moves = 0
    for (let i = 0; i < f.length - 1;) {
      const [, mode, , , kind] = f[i++].split(' '); const a = f[i++], b = /^[RC]/.test(kind) ? f[i++] : a
      if (kind[0] === 'R') moves++
      if (kind === 'D' && whole && wasThere(dir, start, a)) bad.push('It deletes ' + a + ', which was there before the shift.')
      for (const p of new Set([a, b])) { const why = protectedFile(p, offLimits); if (why) bad.push('It changes ' + p + ': ' + why + '.') }
      if (mode === '120000') bad.push(b + ' is a link to another place.')
      if (mode === '160000') bad.push(b + ' brings in another repository.')
    }
    if (whole && moves > MAX_MOVES) bad.push('It moves or renames ' + moves + ' files. The most is ' + MAX_MOVES + '.')
    let file = ''
    for (const l of git(dir, ['diff', '--no-ext-diff', '--no-textconv', '--text', '-U0', from, to]).out.split('\n')) { if (l.startsWith('+++ ')) file = l.slice(6); else if (l[0] === '+') for (const [re, what] of LEAKS) if (re.test(l)) bad.push(file + ' has ' + what + ' in it.') }
  }
  look(base, head, true)
  for (const c of steps) { const ps = line(dir, ['rev-list', '--parents', '-n', '1', c]).split(' ').slice(1); if (ps.length > 1) bad.push('It has a merge in it.'); look(ps[0], c, false) }
  return [...new Set(bad)]
}
/** Puts a finished task on the night branch as one merge commit, or says why not. Nothing is changed when it says no. */
export function acceptTask(night, task, { offLimits = [], message } = {}) {
  const loose = git(task.worktree, ['status', '--porcelain']).out.trim()
  if (loose) return { ok: false, why: ['It has changes that aren\'t committed.'] }
  const head = line(night.repo, ['rev-parse', 'refs/heads/' + task.branch]) // this commit is checked and merged, whatever the branch does meanwhile
  const base = line(night.repo, ['merge-base', head, 'refs/heads/' + night.branch])
  const why = checkChange(night.repo, night.start, base, head, offLimits)
  if (why.length) return { ok: false, why }
  if (line(night.worktree, ['symbolic-ref', '--short', 'HEAD']) !== night.branch || git(night.worktree, ['status', '--porcelain', '-uno']).out.trim()) return { ok: false, why: ['The night branch\'s folder isn\'t as Chatdeck left it.'] }
  const m = git(night.worktree, ['merge', '--no-ff', '--quiet', '-m', message || 'Task ' + task.id, head], { ok: true })
  if (m.code !== 0) { git(night.worktree, ['merge', '--abort'], { ok: true }); return { ok: false, why: ['It clashes with work already on the night branch.'] } }
  return { ok: true, commit: line(night.worktree, ['rev-parse', 'HEAD']) }
}
/** Puts a task's folder on what the night branch has now. Only Chatdeck calls it, for a folder it made itself. */
export function catchUp(night, task) {
  git(task.worktree, ['reset', '--hard', '--quiet', 'refs/heads/' + night.branch]); git(task.worktree, ['clean', '-fdq'])
}
/** Keeps a parked task's unfinished work, committed or not, on a branch of its own, and gives the folder back clean. The branch's name, or null when there was nothing. */
export function snapshotTask(night, task, id, title) {
  if (git(task.worktree, ['status', '--porcelain']).out.trim()) { git(task.worktree, ['add', '-A']); git(task.worktree, ['commit', '--quiet', '--no-verify', '-m', 'Unfinished: ' + title]) }
  const head = line(task.worktree, ['rev-parse', 'HEAD']); let name = null
  if (Number(line(night.repo, ['rev-list', '--count', night.branch + '..' + head]))) { name = 'night-parked/' + night.name + '/' + id; for (let n = 2; has(night.repo, 'refs/heads/' + name); n++) name = 'night-parked/' + night.name + '/' + id + '-' + n; git(night.repo, ['branch', name, head]) }
  catchUp(night, task); return name
}
/** What a stopped program may have left half done in a folder of ours. */
export function tidy(dir) { git(dir, ['merge', '--abort'], { ok: true }) }
/** The night's commits, oldest first: [{ hash, subject, body, files, merge }]. */
export function nightCommits(night) {
  return line(night.repo, ['rev-list', '--reverse', '--topo-order', night.start + '..refs/heads/' + night.branch]).split('\n').filter(Boolean).map((hash) => {
    const [parents, subject, body] = git(night.repo, ['show', '-s', '--format=%P%x00%s%x00%b', hash]).out.split('\0')
    return { hash, subject, body: body.trim(), merge: parents.split(' ').length > 1, files: parents.split(' ').length > 1 ? [] : line(night.repo, ['diff-tree', '--no-commit-id', '--name-only', '-r', hash]).split('\n').filter(Boolean) }
  })
}
/** Nights whose work isn't in main yet. */
export const waitingNights = (repo) => line(repo, ['for-each-ref', '--format=%(refname:short)', '--no-merged', 'refs/heads/' + mainBranch(repo), 'refs/heads/night-shift/']).split('\n').filter(Boolean)
