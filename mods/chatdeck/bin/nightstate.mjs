// What a Night Shift remembers: one folder per shift with its settings (shift.json) and everything that happened (events.jsonl, only ever added to).
// Also the project's checks (its approved test, type check, build and lint commands). Agents can't write here; they report through nightlead.mjs.
import { appendFileSync, existsSync, readFileSync, writeFileSync, renameSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join, basename, resolve } from 'node:path'
import { homedir } from 'node:os'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'

export const dataHome = (env = process.env) => join(env.HERDR_APP_HOME || join(homedir(), '.config', 'herdr-app'), 'chatdeck-data')
export const nightHome = (env) => join(dataHome(env), 'night-shift')
/** The project's own folder there. The short code keeps two projects with the same name apart. */
export const projectHome = (repo, env) => join(nightHome(env), basename(resolve(repo)).replace(/[^\w.-]+/g, '-').slice(0, 40) + '-' + createHash('sha256').update(resolve(repo)).digest('hex').slice(0, 6))
export const readJson = (f, d = null) => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return d } }
export const writeJson = (f, v) => { const t = f + '.' + process.pid + '.tmp'; writeFileSync(t, JSON.stringify(v, null, 2) + '\n'); renameSync(t, f) }
const lines = (f) => { let s = ''; try { s = readFileSync(f, 'utf8') } catch {} return s.split('\n').flatMap((l) => { try { return l ? [JSON.parse(l)] : [] } catch { return [] } }) }

export const record = (dir, kind, more = {}) => { mkdirSync(dir, { recursive: true }); const e = { at: new Date().toISOString(), kind, ...more }; appendFileSync(join(dir, 'events.jsonl'), JSON.stringify(e) + '\n'); return e }
export const events = (dir) => lines(join(dir, 'events.jsonl'))
export const refusals = (dir) => lines(join(dir, 'refused.jsonl'))

export const PARKS_BEFORE_FALLBACK = 3
export const MAX_SENT_BACK = 2
/** Where the shift stands, from its events. latest: the checks on the night branch as it is now, so a test that was fixed tonight can't be broken again. A task is working, reported, stuck (both wait for the Lead), done or parked. */
export function standing(evs) {
  const s = { tasks: [], open: [], row: 0, fallback: false, stuck: false, finished: null, phase: 'work', decisions: [], checks: {}, latest: [], closing: null, ended: null }
  for (const e of evs) {
    const t = e.id ? s.tasks.find((x) => x.id === e.id) : null
    if (e.kind === 'assign') s.tasks.push({ id: e.id, title: e.title, source: e.source, plan: e.plan, files: e.files, work: e.work, began: e.at, state: 'working', round: 1, tries: [], sentBack: 0, orders: null })
    else if (t && e.kind === 'not-ready') t.tries.push(e.why)
    else if (t && e.kind === 'report') { t.state = 'reported'; t.report = e.report; t.head = e.head }
    else if (t && e.kind === 'stuck') { t.state = 'stuck'; t.trouble = e.trouble }
    else if (t && e.kind === 'not-accepted') { t.tries.push(e.why); t.clash = Boolean(e.clash) }
    else if (t && e.kind === 'sendback') { t.state = 'working'; t.round++; t.sentBack++; t.orders = e.orders; t.tries.push(['Sent back: ' + e.orders]); t.clash = false; t.trouble = null }
    else if (t && e.kind === 'accept') { Object.assign(t, { state: 'done', done: e.done, review: e.review, commit: e.commit }); s.row = 0; if (e.checks) s.latest = e.checks }
    else if (e.kind === 'park') {
      // Something only the person can do is parked without a worker ever starting on it.
      const p = t || s.tasks[s.tasks.push({ id: e.id, title: e.title, source: e.source, tries: [], sentBack: 0 }) - 1]
      Object.assign(p, { state: 'parked', why: e.why, next: e.next, decision: e.decision, snapshot: e.snapshot, unfinished: Boolean(e.unfinished) })
      if (!e.unfinished && ++s.row >= PARKS_BEFORE_FALLBACK) { if (s.fallback) s.stuck = true; s.fallback = true; s.row = 0 }
    } else if (e.kind === 'decision') s.decisions.push(e)
    else if (e.kind === 'finish') s.finished = e.why
    else if (e.kind === 'phase') s.phase = e.phase
    else if (e.kind === 'checks') { s.checks[e.when] = e.results; if (e.when === 'start') s.latest = e.results }
    else if (e.kind === 'closing') s.closing = e.words
    else if (e.kind === 'end') s.ended = e
  }
  s.open = s.tasks.filter((x) => x.state !== 'done' && x.state !== 'parked')
  return s
}

// ---- checks ----
/** How many tests failed, read from the output of the usual test programs, or null when it can't be told. */
export function countFailed(out) {
  const t = String(out).replace(/\x1b\[[\d;]*m/g, '')
  const last = (re) => { const m = [...t.matchAll(re)].at(-1); return m ? Number(m[1]) : null }
  for (const re of [/^(?:#|ℹ) fail (\d+)/gm, /^\s*Tests:?\s.*?(\d+) failed/gm, /^=+ .*?(\d+) failed/gm, /^test result: .*?(\d+) failed/gm, /^\s*(\d+) failing/gm]) { const n = last(re); if (n != null) return n }
  return /^\s*Tests:?\s+.*\d+ passed|^=+ \d+ passed|^\s*\d+ passing/m.test(t) ? 0 : null
}
const failedNames = (out) => [...new Set([...String(out).replace(/\x1b\[[\d;]*m/g, '').matchAll(/^\s*(?:not ok \d+ - |✖ (?!failing tests)|✕ |× |FAILED )(.+?)(?: \([\d.]+ ?ms\))?$/gm)].map((m) => m[1].trim()))].slice(0, 30)
/** Stops a program and everything it started. */
export function stopTree(child) {
  if (!child?.pid || child.exitCode != null) return
  if (process.platform === 'win32') spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { windowsHide: true })
  else { try { process.kill(-child.pid, 'SIGKILL') } catch { try { child.kill('SIGKILL') } catch {} } }
}
/** Runs one line the person approved. { ok, code, slow, out } */
export function runLine(line, cwd, env, ms = 10 * 60000) {
  return new Promise((done) => {
    const c = spawn(line, { cwd, env, shell: true, detached: process.platform !== 'win32', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = '', slow = false; const add = (d) => { out = (out + d).slice(-400000) }
    c.stdout.on('data', add); c.stderr.on('data', add)
    const timer = setTimeout(() => { slow = true; stopTree(c) }, ms)
    const end = (code) => { clearTimeout(timer); done({ ok: code === 0 && !slow, code, slow, out }) }
    c.on('error', (e) => { add(e.message); end(-1) }); c.on('close', end)
  })
}
/** Installs exactly what the lockfile lists, once per folder. null when all is well, else what went wrong. */
export async function prepare(dir, env) {
  const line = existsSync(join(dir, 'node_modules')) ? null : existsSync(join(dir, 'package-lock.json')) ? 'npm ci --no-audit --no-fund' : existsSync(join(dir, 'pnpm-lock.yaml')) ? 'pnpm install --frozen-lockfile' : existsSync(join(dir, 'yarn.lock')) ? 'yarn install --frozen-lockfile' : null
  if (!line) return null
  const r = await runLine(line, dir, env); return r.ok ? null : 'The project\'s packages couldn\'t be installed (' + line + '): ' + r.out.trim().split('\n').at(-1)
}
export async function runChecks(commands, cwd, env, ms) {
  const r = []
  for (const line of commands) { const x = await runLine(line, cwd, env, ms); r.push({ line, ok: x.ok, slow: x.slow, failed: x.ok ? 0 : countFailed(x.out), names: x.ok ? [] : failedNames(x.out), tail: x.ok ? '' : x.out.trim().split('\n').slice(-25).join('\n').slice(-2500) }) }
  return r
}
/** What is worse now than before, in words. Empty: no worse. */
export function worse(before = [], now = []) {
  const bad = []
  for (const n of now) {
    if (n.ok) continue
    const b = before.find((x) => x.line === n.line)
    if (!b || b.ok) { bad.push('"' + n.line + '" passed before and fails now' + (n.slow ? ' (it took too long)' : '') + '.'); continue }
    const fresh = n.names.filter((x) => !b.names.includes(x))
    if (fresh.length) bad.push('"' + n.line + '" has new failures: ' + fresh.slice(0, 5).join('; ') + '.')
    else if (b.failed != null && (n.failed == null || n.failed > b.failed)) bad.push('"' + n.line + '" fails more than before.')
  }
  return bad
}

// ---- usage ----
/** The newest known use of the weekly limit, in percent, or null. Claude Code tells Chatdeck through the status bar. */
export function weekUsed(env = process.env, now = Date.now()) {
  const dir = join(dataHome(env), 'sessions'); let best = null
  let names = []; try { names = readdirSync(dir) } catch {}
  for (const n of names) {
    if (!n.endsWith('.json')) continue
    const f = join(dir, n); let at; try { at = statSync(f).mtimeMs } catch { continue }
    if (now - at > 6 * 3600000 || (best && at <= best.at)) continue
    const p = readJson(f)?.rate_limits?.seven_day?.used_percentage; if (Number.isFinite(p)) best = { at, p }
  }
  return best ? best.p : null
}
