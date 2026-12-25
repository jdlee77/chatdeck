#!/usr/bin/env node
// The Night Shift Lead's way to tell Chatdeck what it is doing: node nightlead.mjs <word> [file.json]. The file is in the shift's notes folder.
// The Lead asks; this decides. It runs the project's checks, and only it puts work on the night branch.
import { readFileSync, realpathSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { record, events, standing, readJson, runChecks, worse, PARKS_BEFORE_FALLBACK } from './nightstate.mjs'
import { acceptTask, snapshotTask, catchUp, git } from './nightrepo.mjs'
import { nightEnv } from './nightguard.mjs'

const text = (v) => typeof v === 'string' && v.trim().length > 0, list = (v) => Array.isArray(v) && v.length > 0 && v.every(text)
/** What each report must hold: [field, test, what it is]. */
export const FORMS = {
  begin: [['title', text, 'the task in a few plain words'], ['source', text, 'where it comes from: the backlog line, the issue number, or which fallback kind'], ['work', (v) => v === 'backlog' || v === 'fallback', '"backlog" or "fallback"'], ['plan', text, 'what you will do, in 1 to 3 sentences']],
  accept: [['done', text, 'what is better now, for someone who doesn\'t read code; no file names'], ['why', text, 'why it was done this way (technical)'], ['tested', text, 'how it was tested'], ['choices', Array.isArray, 'a list of the choices you made in this task that someone could reasonably have made differently, each {choice, context, options, reason, reverse}, except ones you already logged with decision (an empty list if there were none)']],
  park: [['why', text, 'what stopped it, in plain words'], ['next', text, 'the exact next steps for whoever picks it up']],
  decision: [['choice', text, 'what you chose'], ['context', text, 'what the choice was about'], ['options', list, 'a list of what you considered'], ['reason', text, 'why this one'], ['reverse', text, 'how to undo it']],
  finish: [['why', text, 'why there is nothing left that you may do']],
  closing: [['bottomLine', text, '1 to 3 plain sentences on how the night went'], ['suggestions', list, '2 to 4 plain suggestions for today'], ['risks', Array.isArray, 'a list of risks, surprises and things that looked wrong but weren\'t touched (may be empty)'], ['nextTasks', Array.isArray, 'a list of recommended next tasks, best first'], ['firstCommands', Array.isArray, 'a list of commands to run first']],
}
const DECISION = [['question', text, 'a short plain question'], ['options', list, 'a list of the options, each with its trade-off'], ['recommendation', text, 'your recommended answer and why'], ['waiting', text, 'what waits for the answer']]
const lacking = (form, o) => form.filter(([k, ok]) => !ok(o?.[k])).map(([k, , what]) => k + ': ' + what)

const mins = (ms) => Math.max(0, Math.round(ms / 60000))
export function statusText(s, st, now = Date.now()) {
  const l = []
  if (st.phase !== 'work') l.push('Work has stopped. Write the closing report (closing) and end.')
  else if (st.stuck || st.finished) l.push('The work is over. End your turn; Chatdeck will ask for the closing report.')
  else {
    l.push('Work ends in ' + mins(s.workUntil - now) + ' minutes. ' + (now >= s.lastBegin ? 'No new tasks may begin.' : 'New tasks may begin for ' + mins(s.lastBegin - now) + ' more minutes.'))
    l.push(st.open ? 'Open: ' + st.open.id + ' ' + st.open.title + (st.open.tries.length ? ' (not accepted ' + st.open.tries.length + ' time' + (st.open.tries.length > 1 ? 's' : '') + ')' : '') : 'No task is open. ' + (now >= s.lastBegin ? 'End your turn.' : 'Begin the next one, or finish if there is nothing left that you may do.'))
    if (st.fallback) l.push('Too many tasks were parked in a row: only fallback work now.')
  }
  for (const t of st.tasks) if (t.state) l.push(t.id + ' ' + t.state + ': ' + t.title)
  return l.join('\n')
}

/** One report. { ok, say } */
export async function lead(dir, word, file, { now = Date.now(), env = process.env } = {}) {
  const s = readJson(join(dir, 'shift.json')); if (!s) return { ok: false, say: 'There is no shift here.' }
  const st = standing(events(dir)), no = (say) => ({ ok: false, say })
  if (word === 'status') return { ok: true, say: statusText(s, st, now) }
  if (!FORMS[word]) return no('The words are: status, ' + Object.keys(FORMS).join(', ') + '.')
  if (st.ended) return no('This shift is over.')
  let o; try { o = JSON.parse(readFileSync(resolve(s.scratch, file || ''), 'utf8')) } catch (e) { return no('It needs a JSON file in ' + s.scratch + ' (' + e.message + '). Fields:\n' + FORMS[word].map((f) => f[0] + ': ' + f[2]).join('\n')) }
  const lack = lacking(FORMS[word], o); if (word === 'park' && o?.decision != null) lack.push(...lacking(DECISION, o.decision).map((x) => 'decision.' + x))
  if (word === 'accept' && Array.isArray(o.choices)) o.choices.forEach((c, i) => lack.push(...lacking(FORMS.decision, c).map((x) => 'choices[' + i + '].' + x)))
  if (lack.length) return no('Missing or wrong:\n' + lack.join('\n'))
  const pick = (form, from) => Object.fromEntries(form.map(([k]) => [k, from[k]]))
  if (word === 'closing') { if (st.phase !== 'closing') return no('Not yet: Chatdeck asks for it when the work has stopped.'); record(dir, 'closing', { words: pick(FORMS.closing, o) }); return { ok: true, say: 'Recorded. End your turn.' } }
  if (word === 'decision') { record(dir, 'decision', { task: st.open?.id || null, ...pick(FORMS.decision, o) }); return { ok: true, say: 'In the decision log.' } }
  if (st.phase !== 'work') return no(statusText(s, st, now))

  if (word === 'begin') {
    if (st.open) return no(st.open.id + ' is still open. Accept it or park it first.')
    if (st.stuck || st.finished) return no(statusText(s, st, now))
    if (now >= s.lastBegin) return no('It is too late in the shift to begin a task. End your turn.')
    if (st.fallback && o.work !== 'fallback') return no(PARKS_BEFORE_FALLBACK + ' tasks were parked in a row. Choose fallback work.')
    if (!s.hasTests && !/\b(docs?|documentation|readme|research|tests?|testing|coverage)\b/i.test(o.title + ' ' + o.source)) return no('This project has no tests, so tonight allows only documentation, research and writing tests. Name which of these it is in "source".')
    const id = 'T' + (st.tasks.length + 1); record(dir, 'begin', { id, ...pick(FORMS.begin, o) }); return { ok: true, say: id + ' is open. Commit in small steps, then accept.' }
  }
  if (word === 'finish') { if (st.open) return no(st.open.id + ' is still open. Accept it or park it first.'); record(dir, 'finish', { why: o.why }); return { ok: true, say: 'Recorded. End your turn.' } }
  if (!st.open) return no('No task is open.')
  if (word === 'park') {
    const snapshot = snapshotTask(s.night, s.task, st.open.id, st.open.title)
    record(dir, 'park', { id: st.open.id, why: o.why, next: o.next, decision: o.decision ? pick(DECISION, o.decision) : null, snapshot })
    const after = standing(events(dir)); return { ok: true, say: st.open.id + ' is parked' + (snapshot ? ', with your unfinished work saved' : '') + '. Your folder is back to the night\'s accepted work.\n' + statusText(s, after, now) }
  }
  // accept
  const refuse = (why, more = '') => { record(dir, 'not-accepted', { id: st.open.id, why }); const again = st.open.tries.length + 1; return no('Not accepted:\n' + why.map((x) => '- ' + x).join('\n') + more + (again >= 2 ? '\nThis is time ' + again + '. If it is for the same reason, park the task.' : '')) }
  if (git(s.task.worktree, ['status', '--porcelain']).out.trim()) return refuse(['It has changes that aren\'t committed.'])
  const checks = await runChecks(s.commands, s.task.worktree, nightEnv(env, join(dir, 'empty'), s.keep), s.checkMs)
  const bad = worse(st.checks.start, checks); if (bad.length) return refuse(bad, '\n' + checks.filter((c) => !c.ok).map((c) => c.line + ':\n' + c.tail).join('\n'))
  if (standing(events(dir)).phase !== 'work') return no('Work has stopped, so this was not accepted.')
  const r = acceptTask(s.night, s.task, { offLimits: s.offLimits, message: 'Night task ' + st.open.id + ': ' + st.open.title })
  if (!r.ok) return refuse(r.why)
  for (const c of o.choices) record(dir, 'decision', { task: st.open.id, ...pick(FORMS.decision, c) })
  const { choices, ...said } = pick(FORMS.accept, o); record(dir, 'accept', { id: st.open.id, ...said, unsure: text(o.unsure) ? o.unsure : null, commit: r.commit, checks: checks.map(({ line, ok, failed }) => ({ line, ok, failed })) })
  catchUp(s.night, s.task)
  return { ok: true, say: st.open.id + ' is on the night branch.\n' + statusText(s, standing(events(dir)), now) }
}

if (process.argv[1] && (() => { try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1])) } catch { return false } })()) {
  const f = process.env.CHATDECK_NIGHT_SHIFT
  if (!f) { console.error('This works only inside a Night Shift.'); process.exitCode = 1 }
  else lead(dirname(f), process.argv[2] || 'status', process.argv[3]).then((r) => { console.log(r.say); process.exitCode = r.ok ? 0 : 1 }, (e) => { console.error('That failed: ' + e.message); process.exitCode = 1 })
}
