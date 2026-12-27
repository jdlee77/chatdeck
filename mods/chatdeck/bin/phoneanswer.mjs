// Gives an answer from the phone page to a team (specs/phone-page.md): the one thing the page can change. It goes in the way an answer in
// Coordination does, with `team answer`, which refuses what is only answered at the computer. What was sent is written down first.
import { execFile } from 'node:child_process'
import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deskOnly } from './qshape.mjs'
import { answeredFile } from './phonedata.mjs'
import { RULES } from './phonerules.mjs'

/** What was tapped or typed as `team answer` wants it: { say: what it is given, words: how the list tells it }, or null when it doesn't fit the question. given: { picks: [numbers from 1] } or { text }. PURE. */
export function answerOf(q, given) {
  const names = q.options || [], many = q.style !== 'card'
  if (Array.isArray(given?.picks)) {
    const picks = [...new Set(given.picks)].sort((a, b) => a - b); if (!picks.every((n) => Number.isInteger(n) && n >= 1 && n <= names.length) || (!many && picks.length !== 1)) return null
    const words = picks.map((n) => names[n - 1]).join('; ') || 'none'; return { say: many ? picks.join(',') || 'none' : words, words }
  }
  const text = !many && typeof given?.text === 'string' ? given.text.replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ' ').trim() : ''
  return text && text.length <= RULES.answer ? { say: text, words: text } : null
}
// The space in front: what begins with -- is then an answer, not a setting of the command.
const teamAnswer = (env) => (team, id, say) => new Promise((ok) => execFile(process.execPath, [fileURLToPath(new URL('./team.mjs', import.meta.url)), 'answer', id, ' ' + say, '--phone', '--team', team], { env, timeout: 60000, windowsHide: true }, (e) => ok(!e)))

/** source: bin/phonedata.mjs. Gives answer(team, question, given): { ok: true } or { ok: false, why: 'gone' | 'desk' | 'unfit' | 'unsure' }. One at a time, so the same question isn't answered twice. */
export function phoneAnswer(source, env = process.env, run = teamAnswer(env)) {
  const note = (x) => { const f = answeredFile(env); mkdirSync(dirname(f), { recursive: true }); appendFileSync(f, JSON.stringify(x) + '\n', { mode: 0o600 }) }
  async function one(team, id, given) {
    const x = source.asked(team, id); if (!x) return { ok: false, why: 'gone' }
    if (deskOnly(x.q)) return { ok: false, why: 'desk' }
    const a = answerOf(x.q, given); if (!a) return { ok: false, why: 'unfit' }
    if (given.text != null && deskOnly({ q: a.words })) return { ok: false, why: 'desk' }
    const t = Date.now(); note({ t, team: x.team, id: x.q.id, q: x.q.q, answer: a.words }) // no answer without a line in the list
    if (await run(team, x.q.id, a.say)) return { ok: true }
    note({ t, failed: true }); return { ok: false, why: 'unsure' }
  }
  let line = Promise.resolve(); return (...x) => (line = line.then(() => one(...x)).catch(() => ({ ok: false, why: 'unsure' })))
}
