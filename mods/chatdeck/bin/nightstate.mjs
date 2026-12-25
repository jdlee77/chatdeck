// What a Night Shift remembers: one folder per shift with its settings (shift.json) and everything that happened (events.jsonl, only ever added to).
// Also the project's checks (its approved test, build and lint commands). Agents can't write here; they report through nightlead.mjs.
import { appendFileSync, readFileSync, writeFileSync, renameSync, mkdirSync, readdirSync, statSync } from 'node:fs'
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
/** Where the shift stands, from its events. */
export function standing(evs) {
  const s = { tasks: [], open: null, row: 0, fallback: false, stuck: false, finished: null, phase: 'work', decisions: [], checks: {}, closing: null, ended: null }
  for (const e of evs) {
    if (e.kind === 'begin') { s.open = { id: e.id, title: e.title, source: e.source, plan: e.plan, work: e.work, began: e.at, tries: [] }; s.tasks.push(s.open) }
    else if (e.kind === 'not-accepted' && s.open) s.open.tries.push(e.why)
    else if (e.kind === 'accept' && s.open) { Object.assign(s.open, { state: 'done', done: e.done, why: e.why, tested: e.tested, unsure: e.unsure, commit: e.commit, checks: e.checks }); s.open = null; s.row = 0 }
    else if (e.kind === 'park' && s.open) {
      Object.assign(s.open, { state: 'parked', why: e.why, next: e.next, decision: e.decision, snapshot: e.snapshot, unfinished: Boolean(e.unfinished) }); s.open = null
      if (!e.unfinished && ++s.row >= PARKS_BEFORE_FALLBACK) { if (s.fallback) s.stuck = true; s.fallback = true; s.row = 0 }
    } else if (e.kind === 'decision') s.decisions.push(e)
    else if (e.kind === 'finish') s.finished = e.why
    else if (e.kind === 'phase') s.phase = e.phase
    else if (e.kind === 'checks') s.checks[e.when] = e.results
    else if (e.kind === 'closing') s.closing = e.words
    else if (e.kind === 'end') s.ended = e
  }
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
    if (!b || b.ok) { bad.push('"' + n.line + '" passed at the start and fails now' + (n.slow ? ' (it took too long)' : '') + '.'); continue }
    const fresh = n.names.filter((x) => !b.names.includes(x))
    if (fresh.length) bad.push('"' + n.line + '" has new failures: ' + fresh.slice(0, 5).join('; ') + '.')
    else if (b.failed != null && (n.failed == null || n.failed > b.failed)) bad.push('"' + n.line + '" fails more than at the start.')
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
