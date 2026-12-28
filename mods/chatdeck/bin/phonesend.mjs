// A message from the phone page to an agent (specs/phone-page.md, Full control). This program checks it and hands it to Chatdeck, which sends it the
// way one typed at the computer goes (lib/phonedo.js). What was sent is written down first.
import { randomUUID } from 'node:crypto'
import { rmSync, unlinkSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { asksPower } from './qshape.mjs'
import { doFolder } from './phonedata.mjs'
import { logged } from './phonelog.mjs'
import { RULES, typedText } from './phonerules.mjs'
import { isCommand, ownRows } from './slash.mjs'
import { list } from './slashio.mjs'
import { listAll } from './commandsio.mjs'
import { readJson, writeJson } from './store.mjs'

/** What the page has to say first: 'worker' (its lead doesn't know what you tell it), 'power' (it reads like it lets something out, in or away). commands: those the agent has; what the called one does counts too. PURE. */
export function warningsFor({ worker }, text, commands = []) {
  const called = isCommand(text) && commands.find((c) => c.name === text.split(/\s/)[0])
  return [worker && 'worker', asksPower([text, called?.what].filter(Boolean).join('\n')) && 'power'].filter(Boolean)
}
/** The commands and skills of agents, as the list in the chat has them: { ok, rows } or { ok: false, why }. Chatdeck's own ones are there when they are a text to send. */
export function phoneCommands(ask = list, own = listAll, clock = Date.now) {
  const known = new Map() // folder: { at, answer }
  return async (folder) => {
    if (!folder) return { ok: false, why: 'This conversation has no list of commands.' }
    let k = known.get(folder); if (!k || clock() - k.at > 60000) { k = { at: clock(), answer: ask(folder) }; known.set(folder, k) }
    const r = await k.answer; if (!r.ok) { known.delete(folder); return r }
    return { ok: true, rows: [...r.rows, ...ownRows(own().filter((c) => c.kind === 'prompt'))] }
  }
}
/** Gives it to Chatdeck and waits for its answer. When Chatdeck doesn't take it, it is taken back, so it can't be sent later. */
const handOver = (env, wait = RULES.handOver) => async (x) => {
  const name = randomUUID() + '.json', out = join(doFolder(env), name), back = join(doFolder(env), 'done', name), end = Date.now() + wait
  mkdirSync(join(doFolder(env), 'done'), { recursive: true }); writeJson(out, { ...x, at: Date.now() }, { mode: 0o600 })
  const answer = () => { const r = readJson(back); if (r) rmSync(back, { force: true }); return r }
  for (;;) {
    const r = answer(); if (r) return r
    if (Date.now() > end) { try { unlinkSync(out); return { ok: false, why: 'closed' } } catch { return answer() ?? { ok: false, why: 'unsure' } } }
    await new Promise((ok) => setTimeout(ok, 150))
  }
}
/** source: bin/phonedata.mjs. Gives send(team, who, { text, seen: [the warnings that were said] }): { ok: true } or { ok: false, why: 'gone' | 'unfit' | 'warn' (warn: which) | 'off' | 'closed' | 'unsure' }. */
export function phoneSend(source, commands, env = process.env, run = handOver(env)) {
  return async (team, who, given) => {
    const x = source.agent(team, who); if (!x) return { ok: false, why: 'gone' }
    const text = typedText(given?.text, RULES.message); if (!text) return { ok: false, why: 'unfit' }
    const r = isCommand(text) ? await commands(x.folder) : null, seen = Array.isArray(given.seen) ? given.seen : [], warn = warningsFor(x, text, r?.rows)
    if (warn.some((w) => !seen.includes(w))) return { ok: false, why: 'warn', warn }
    return logged(env, { to: x.to, said: text }, () => run({ addr: x.addr, text }))
  }
}
