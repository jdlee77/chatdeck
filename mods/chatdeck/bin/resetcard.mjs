// What the Reset List card shows (specs/reset-shift.md, section 1): how much of the 5-hour limit is used, and the projects worked in since it began.
import { statSync, readdirSync, mkdirSync } from 'node:fs'
import { join, basename } from 'node:path'
import { git, mainBranch } from './nightrepo.mjs'
import { dataHome, nightHome, projectHome, readJson, writeJson } from './nightstate.mjs'
import { projectOf, lookList } from './resetlist.mjs'

const HOURS5 = 5 * 3600000
/** The account's limits as the conversations' status bars last told them: { five, week }, each { p, resets: ms } or null. */
export function limitsNow(env = process.env, now = Date.now()) {
  const dir = join(dataHome(env), 'sessions'), best = {}; let names = []; try { names = readdirSync(dir) } catch {}
  for (const n of names) if (n.endsWith('.json')) { const j = readJson(join(dir, n)); if (j?.at) for (const k of ['five_hour', 'seven_day']) { const w = j.rate_limits?.[k]; if (w && (!best[k] || j.at > best[k].at)) best[k] = { at: j.at, w } } }
  const say = (k) => { const w = best[k]?.w; return Number.isFinite(w?.used_percentage) && w.resets_at * 1000 > now ? { p: Math.round(w.used_percentage), resets: w.resets_at * 1000 } : null }
  return { five: say('five_hour'), week: say('seven_day') }
}
/** What a shift, which starts from the last commit on main, wouldn't have. */
function unsaved(tops) {
  const out = { main: null, files: 0, branch: null }
  for (const top of tops) {
    try {
      out.main = mainBranch(top); const on = git(top, ['branch', '--show-current']).out.trim(), files = git(top, ['status', '--porcelain']).out.split('\n').filter(Boolean).length
      if (on !== out.main && (files || git(top, ['rev-list', '--count', 'refs/heads/' + out.main + '..HEAD'], { ok: true }).out.trim() !== '0')) out.branch = on || 'no branch'; else out.files += files
    } catch {}
  }
  return out
}
/** o: { who: [{ addr, name }], view: the address on screen, auto }. auto: Chatdeck looks by itself, and `show` says whether to speak up, once per 5 hours. */
export function look(o, profiles, env = process.env, now = Date.now()) {
  const { five, week } = limitsNow(env, now), from = five ? five.resets - HOURS5 : now - HOURS5, rows = new Map(), seen = new Map()
  const row = (repo) => { if (!rows.has(repo)) rows.set(repo, { repo, tops: new Set(), who: [] }); return rows.get(repo) }
  for (const w of o.who || []) {
    if (!/^[\w.-]+$/.test(String(w.addr))) continue
    const j = readJson(join(dataHome(env), 'sessions', w.addr + '.json')), dir = j?.workspace?.project_dir || j?.cwd; if (!dir) continue
    if (!seen.has(dir)) seen.set(dir, projectOf(dir)); const p = seen.get(dir); if (!p) continue
    let at = 0; try { at = statSync(j.transcript_path).mtimeMs } catch { at = Date.parse(j.at) || 0 }
    const r = row(p.repo); r.tops.add(p.top); r.who.push({ addr: w.addr, name: w.name, at, worked: at >= from })
  }
  if (!o.auto) { let names = []; try { names = readdirSync(nightHome(env)) } catch {} for (const n of names) { const l = readJson(join(nightHome(env), n, 'reset-list.json')); if (l?.tasks?.length && l.repo && projectOf(l.repo)?.repo === l.repo) row(l.repo) } }
  const weekFull = Boolean(week && week.p >= 95), at = (id, list) => list.find((p) => p.id === id) || list.find((p) => p.id === 'after-reset') || list[0]
  const out = [...rows.values()].map((r) => {
    const set = readJson(join(projectHome(r.repo, env), 'settings.json'), {}), worked = r.who.filter((w) => w.worked), last = [...r.who].sort((a, b) => b.at - a.at), u = unsaved(r.tops.size ? r.tops : [r.repo]), l = lookList(r.repo, env, now)
    return { repo: r.repo, name: basename(r.repo), worked: worked.length > 0, inView: r.who.some((w) => w.addr === o.view), who: (worked.length ? worked : last.slice(0, 1)).map(({ addr, name }) => ({ addr, name })), last: last[0]?.addr || null, noAsk: set.noAsk === true, speakUp: at(set.profiles?.reset, profiles).speakUp, profile: at(set.profiles?.reset, profiles).id, ...u, tasks: l.tasks.length, approved: l.approved, writing: l.writing.length }
  }).sort((a, b) => b.inView - a.inView || b.worked - a.worked || a.name.localeCompare(b.name))
  if (!o.auto) return { five, week, weekFull, rows: out }
  const mine = out.filter((r) => r.worked && !r.noAsk), f = join(nightHome(env), 'reset.json'), told = readJson(f)?.told || 0
  const show = Boolean(five && Math.abs(five.resets - told) > 3600000 && !readJson(join(nightHome(env), 'running.json')) && mine.some((r) => r.speakUp != null && five.p >= r.speakUp))
  if (show) { mkdirSync(nightHome(env), { recursive: true }); writeJson(f, { told: five.resets }) }
  return { five, week, weekFull, rows: mine, show }
}
/** Whether Chatdeck may bring up a project by itself. */
export function mayAsk(repo, yes, env = process.env) {
  const home = projectHome(repo, env), f = join(home, 'settings.json'), { noAsk, ...set } = readJson(f, {}); mkdirSync(home, { recursive: true }); writeJson(f, yes ? set : { ...set, noAsk: true }); return { ok: true }
}
