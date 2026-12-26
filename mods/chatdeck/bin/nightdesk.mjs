#!/usr/bin/env node
// What the Night Shift window in Chatdeck asks for: node nightdesk.mjs <word> [json]. Always answers with one line of JSON. The shift itself is started by
// the window in a terminal of its own (nightshift.mjs start --request <file>), so it goes on when the window or Chatdeck closes.
import { readFileSync, existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { git, mainBranch, waitingNights } from './nightrepo.mjs'
import { badApproval, realPlace } from './nightguard.mjs'
import { nightHome, projectHome, readJson, writeJson, events, standing, weekUsed } from './nightstate.mjs'
import { suggestCommands, recover, WAITING_MAX, WORKERS_MAX, MAX_HOURS, runningFile, outcomeFile } from './nightshift.mjs'
import { statusText } from './nightlead.mjs'
import { viewOf } from './nightview.mjs'
import { openShift, allShifts, reviewOf, keep, discard, bringBack, sweep } from './nightmorning.mjs'

const repoOf = (p) => { try { return realPlace(git(resolve(p), ['rev-parse', '--show-toplevel']).out.trim()) } catch { return null } }
const docOf = (s, kind) => join(s.home, kind === 'briefing' ? 'briefings' : 'handoffs', s.night.name + (kind === 'briefing' ? '-morning-briefing.md' : '-handoff.md'))
const about = ({ s, review }) => ({ dir: s.dir, project: basename(s.repo), repo: s.repo, name: s.night.name, start: s.start0, ...review, handoff: docOf(s, 'handoff') })

// What was suggested before Chatdeck kept count of it.
const FIRST = ['npm test', 'npm run build', 'npm run lint']
/** What the form needs to know about a project. `fresh`: suggestions the person hasn't had on a form for it yet. */
export function project(folder, env = process.env) {
  const repo = repoOf(folder); if (!repo) return { folder, bad: 'This folder isn\'t a git project, so a night\'s work couldn\'t be undone. Ask your agent to set up git first.' }
  try { mainBranch(repo) } catch { return { folder, repo, bad: 'This project has no main branch with work on it yet.' } }
  const set = readJson(join(projectHome(repo, env), 'settings.json'), {}), suggested = suggestCommands(repo), waiting = waitingNights(repo).length, week = weekUsed(env)
  return { folder, repo, name: basename(repo), settings: set, suggested, fresh: set.commands ? suggested.filter((c) => !(set.offered || FIRST).includes(c)) : [], dirty: Boolean(git(repo, ['status', '--porcelain']).out.trim()),
    bad: waiting >= WAITING_MAX ? waiting + ' nights on this project still wait for your review. Look at one of those first.' : week != null && week >= 95 ? 'Your weekly usage limit is nearly used up (' + Math.round(week) + '%).' : null }
}
/** Minutes until an end time such as "7:00", "07.30" or "7 am"; null when it can't be read. */
export function minutesTo(text, now = new Date()) {
  const m = /^\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*$/i.exec(String(text ?? '')); if (!m) return null
  let h = Number(m[1]); const min = Number(m[2] || 0), half = m[3]?.toLowerCase()
  if (half) { if (h < 1 || h > 12) return null; h = (h % 12) + (half === 'pm' ? 12 : 0) } else if (m[2] == null) return null
  if (h > 23 || min > 59) return null
  const d = new Date(now); d.setHours(h, min, 0, 0); if (d <= now) d.setDate(d.getDate() + 1); return Math.round((d - now) / 60000)
}
/** Checks the form and writes it down: the project's settings, and the request the shift starts from. */
export function request(o, env = process.env) {
  const p = project(o.folder, env); if (p.bad) return { ok: false, why: p.bad }
  if (readJson(runningFile(env))) return { ok: false, why: 'A Night Shift is already running.' }
  const minutes = minutesTo(o.until); if (minutes == null) return { ok: false, why: 'Write the end time like 7:00.' }
  if (minutes < 10) return { ok: false, why: 'That is less than 10 minutes from now.' }
  const list = (v) => (Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean), commands = list(o.commands)
  for (const c of commands) { const b = badApproval(c); if (b) return { ok: false, why: '"' + c + '" can\'t be used: ' + b + '.' } }
  const workers = Number(o.workers); if (!Number.isInteger(workers) || workers < 1 || workers > WORKERS_MAX) return { ok: false, why: 'Choose 1 to ' + WORKERS_MAX + ' workers.' }
  const home = projectHome(p.repo, env), file = join(home, 'request.json'); mkdirSync(home, { recursive: true })
  const set = { ...p.settings, commands, offered: [...new Set([...(p.settings.offered || FIRST), ...p.suggested])], workers, offLimits: list(o.offLimits), internet: o.internet !== false, until: String(o.until).trim(), notes: String(o.notes || '').trim() }
  writeJson(join(home, 'settings.json'), set); writeJson(file, { project: p.repo, minutes, notes: set.notes }); writeJson(outcomeFile(env), { state: 'starting', project: p.name, at: Date.now() })
  return { ok: true, file, repo: p.repo, minutes, capped: minutes > MAX_HOURS * 60 }
}
/** How things stand now. */
export function state(env = process.env) {
  recover(env); const r = readJson(runningFile(env)), shifts = allShifts(env); sweep(shifts)
  let running = null
  if (r) { const s = r.dir && readJson(join(r.dir, 'shift.json')), st = s && standing(events(r.dir)); running = { project: r.project, dir: r.dir || null, end: s?.end || null, phase: st?.phase || 'starting', warnings: s?.warnings || [], tasks: st ? st.tasks.map((t) => ({ id: t.id, title: t.title, state: t.state })) : [], text: s ? statusText(s, st) : '' } }
  return { running, outcome: readJson(outcomeFile(env)), nights: shifts.filter((x) => x.review.state !== 'running' && x.review.state !== 'gone').slice(0, 12).map(about) }
}
export function night(dir, env = process.env) {
  const s = openShift(dir, env), st = standing(events(s.dir)), f = docOf(s, 'briefing')
  return { ...about({ s, review: reviewOf(s) }), text: existsSync(f) ? readFileSync(f, 'utf8') : 'There is no briefing for this night.', tasks: st.tasks.filter((t) => t.state === 'done').map((t) => ({ id: t.id, title: t.title, done: t.done })) }
}
export async function desk(word, o = {}, env = process.env) {
  if (word === 'state') return state(env)
  if (word === 'view') { // o.dir: the shift that was shown last, so its end is seen too
    recover(env); const r = readJson(runningFile(env)); if (r) return r.dir ? viewOf(r.dir, env) || { phase: 'starting' } : { phase: 'starting' }
    return (o.dir && viewOf(openShift(o.dir, env).dir, env)) || { phase: 'none', outcome: readJson(outcomeFile(env)) }
  }
  if (word === 'project') return project(o.folder, env)
  if (word === 'request') return request(o, env)
  if (word === 'night') return night(o.dir, env)
  if (word === 'stop') { const r = readJson(runningFile(env)); if (!r?.dir) return { ok: false, why: 'No shift is running.' }; writeFileSync(join(r.dir, 'stop'), ''); return { ok: true } }
  if (word === 'keep') return keep(openShift(o.dir, env), o.tasks || null, { env })
  if (word === 'discard') return discard(openShift(o.dir, env))
  if (word === 'back') return bringBack(openShift(o.dir, env))
  return { ok: false, why: 'Unknown word.' }
}
if (process.argv[1] && (() => { try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1])) } catch { return false } })())
  Promise.resolve().then(() => desk(process.argv[2], process.argv[3] ? JSON.parse(process.argv[3]) : {})).catch((e) => ({ ok: false, why: e.message })).then((r) => console.log(JSON.stringify(r)))
