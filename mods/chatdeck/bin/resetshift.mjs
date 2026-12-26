#!/usr/bin/env node
// Waits for the 5-hour limit to reset, then starts the shift the person planned (specs/reset-shift.md, section 3).
//   node resetshift.mjs wait <plan>      the window opens this in a terminal of its own, so Herdr's window can be closed. Ctrl+C: it won't start.
// Cancel, Start now and Wait an hour change the plan's file, which is read every few seconds. That also makes a computer that wakes up start it.
import { mkdirSync, realpathSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { nightHome, readJson, writeJson } from './nightstate.mjs'
import { runningFile, outcomeFile, recover } from './nightshift.mjs'
import { limitsNow } from './resetcard.mjs'
import { request, profiles } from './nightdesk.mjs'
import { readPlan, imWaiting, takePlan, LATE } from './resetplan.mjs'

const HERE = dirname(fileURLToPath(import.meta.url)), MIN = 60000, clock = (ms) => new Date(ms).toTimeString().slice(0, 5)
/** What to do now: 'gone', 'wait', 'start' or 'late'. */
export function step(id, env = process.env, now = Date.now()) {
  const p = readPlan(env); if (p?.id !== id) return 'gone'
  if (now < p.at) return 'wait'
  if (now > p.at + LATE) return 'late'
  recover(env); return readJson(runningFile(env)) ? 'wait' : 'start'
}
/** Didn't start: the window shows why, next to the list, which is kept. */
export function missed(p, why, env = process.env) { mkdirSync(nightHome(env), { recursive: true }); writeJson(outcomeFile(env), { state: 'refused', project: p.name, list: p.repo, why, at: Date.now() }) }
/** The request the shift starts from, or null (and the person is told). It ends before the 5-hour period does. */
export function begin(p, env = process.env, now = Date.now()) {
  const prof = profiles(env).find((x) => x.id === p.profile), five = limitsNow(env, now).five, ends = five && five.resets > now ? five.resets : now + 5 * 60 * MIN
  const r = request({ folder: p.repo, minutes: Math.min(prof?.minutes ?? 0, Math.floor((ends - now) / MIN) - 5), profile: p.profile, commands: p.commands, offLimits: p.offLimits, notes: p.notes, list: true, after: true }, env)
  if (!r.ok) { missed(p, 'The shift after the reset didn\'t start. ' + r.why, env); return null }
  return r
}
export async function waitFor(id, { env = process.env, say = console.log, every = 2000, start } = {}) {
  let p = readPlan(env); if (p?.id !== id) { say('It isn\'t waiting any more.'); return 'gone' }
  imWaiting(id, env); let told = null
  for (;;) {
    const x = step(id, env); p = readPlan(env) || p
    if (x === 'gone') { say('Cancelled. The shift won\'t start, and the list is kept.'); return x }
    if (x === 'late' || x === 'start') {
      p = takePlan(id, env); if (!p) continue
      if (x === 'late') { missed(p, 'The shift after the reset didn\'t start: its time was more than 2 hours ago. Your list is kept.', env); say('Too late to start. The list is kept.'); return x }
      const r = begin(p, env); if (!r) { say('It didn\'t start. Chatdeck says why.'); return 'refused' }
      await start(r.file); return x
    }
    if (told !== p.at) { told = p.at; say('Waiting to start a shift on ' + p.name + ' at ' + clock(p.at) + ', after your 5-hour limit resets. Leave the computer on.') }
    await new Promise((r) => setTimeout(r, every))
  }
}
if (process.argv[1] && (() => { try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1])) } catch { return false } })()) {
  const [word, id] = process.argv.slice(2)
  if (word !== 'wait' || !id) { console.error('node resetshift.mjs wait <plan>'); process.exitCode = 1 }
  else waitFor(id, { start: (f) => new Promise((done) => {
    // Ctrl+C reaches both programs: the shift clocks out by itself, and this one waits for it.
    for (const x of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) { try { process.on(x, () => { if (x !== 'SIGINT') c.kill(x) }) } catch {} }
    const c = spawn(process.execPath, [join(HERE, 'nightshift.mjs'), 'start', '--request', f], { stdio: 'inherit' }); c.on('error', (e) => { console.error(e.message); done() }); c.on('close', (code) => { process.exitCode = code ?? 1; done() })
  }) }).catch((e) => { console.error(e.message); process.exitCode = 1 })
}
