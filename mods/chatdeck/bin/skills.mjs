#!/usr/bin/env node
// What the Skills window shows and does (specs/skills-window.md; lib/skills.js draws it). It asks Claude Code's own plugin commands and prints
// one line of JSON.   node skills.mjs list | on | off | update | remove   ['{"id":"name@list"}']
import { spawn } from 'node:child_process'
import { readdirSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readJson, stopTree } from './nightstate.mjs'
import { recover, runningFile, quoted } from './nightshift.mjs'

const WIN = process.platform === 'win32', ID = /^[\w.-]+@[\w.-]+$/
const OWN = new Set(['chatdeck-team', 'team-digest', 'design-board', 'improvement-round'])
/** Runs `claude plugin …`; before: options that come ahead of the word plugin. { ok, out, err } */
export function claudePlugin(args, env = process.env, claude = ['claude'], ms = 120000, before = []) {
  return new Promise((done) => {
    let out = '', err = ''
    const c = spawn(quoted(claude[0]), [...claude.slice(1), ...before, 'plugin', ...args].map(quoted), { cwd: homedir(), env, shell: WIN, windowsHide: true, detached: !WIN, stdio: ['ignore', 'pipe', 'pipe'] })
    c.stdout.on('data', (d) => { out += d }); c.stderr.on('data', (d) => { err += d })
    const late = setTimeout(() => { err = 'It took too long.'; stopTree(c) }, ms), end = (r) => { clearTimeout(late); done(r) } // cleared, or it would keep this program open
    c.on('error', (e) => end({ ok: false, out, err: e.message, missing: e.code === 'ENOENT' })); c.on('close', (code) => end({ ok: code === 0, out, err }))
  })
}
/** What `claude plugin details` says is inside, or null when it can't be read: then the window says so rather than "nothing". */
export function inside(text) {
  const n = (name) => { const m = new RegExp('^\\s*' + name + ' \\((\\d+)\\)', 'm').exec(text); return m ? Number(m[1]) : null }
  const x = { skills: n('Skills'), agents: n('Agents'), hooks: n('Hooks'), servers: n('MCP servers'), helpers: n('LSP servers') }
  if (Object.values(x).some((v) => v == null)) return null
  const cost = /Always-on:\s*~?<?\s*([\d.,]+)(k?)\s*tok/i.exec(text), what = /^\s*Description:\s*(.+)$/m.exec(text)
  return { ...x, version: /^\S+ (\S+)\s*$/m.exec(text.trimStart().split('\n')[0])?.[1] ?? null, tokens: cost ? Math.round(Number(cost[1].replace(/,/g, '')) * (cost[2] ? 1000 : 1)) : null, what: what ? what[1].trim() : '' }
}
/** Where a plugin comes from decides what can be done with it here. */
export const kindOf = (p) => (p.scope === 'user' ? 'yours' : p.scope === 'synced' ? 'account' : p.scope === 'managed' ? 'managed' : 'project')
/** Single skills in the skills folder: only shown. */
export function singles(env = process.env) {
  const dir = join(env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'skills'); let names = []; try { names = readdirSync(dir).sort() } catch {}
  return names.flatMap((n) => {
    let head; try { head = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(dir, n, 'SKILL.md'), 'utf8'))?.[1] ?? '' } catch { return [] }
    const at = (k) => (new RegExp('^' + k + ':[ \\t]*(?:[>|][-+]?[ \\t]*\\r?\\n[ \\t]+)?(.+)$', 'm').exec(head)?.[1] ?? '').trim().replace(/^(["'])(.*)\1$/, '$2')
    return [{ name: at('name') || n, what: at('description'), own: OWN.has(n) }]
  })
}
const nightOn = (env) => { try { recover(env) } catch {} return Boolean(readJson(runningFile(env))) }
async function installed(env, claude) {
  const r = await claudePlugin(['list', '--json'], env, claude, 60000); let l = null; try { l = JSON.parse(r.out) } catch {}
  if (!r.ok || !Array.isArray(l)) return { why: r.missing || /not recognized|not found/i.test(r.err) ? 'Claude Code wasn\'t found on this computer.' : 'Claude Code couldn\'t list its plugins. ' + firstLine(r.err || r.out) }
  return { list: l.filter((p) => ID.test(p?.id ?? '') && !p.id.endsWith('@builtin')).map((p) => ({ id: p.id, name: p.id.split('@')[0], from: p.id.split('@')[1], version: p.version || '', path: p.installPath || '', on: Boolean(p.enabled), kind: kindOf(p), unused: Boolean(p.noteDetails?.some((x) => /shadowed/.test(x.type))), broken: Boolean(p.errors?.length) })) }
}
const firstLine = (s) => String(s).replace(/\u001b\[[\d;]*m/g, '').trim().split('\n').pop().replace(/^[×✘✖]\s*/, '').slice(0, 240)
const RISK = ['hooks', 'servers', 'helpers']
/** What is inside an installed plugin. Asked by its id, Claude Code describes the newest one on the list, which may not be the installed one yet; asked for its
 *  folder, it describes the installed one, without what only the list says about it. The same version: the first. Else the installed one, with the higher of the
 *  two for what starts by itself or connects: rather a warning too many. here: only what is known about the installed one. */
async function look(p, env, claude) {
  const read = async (args, before) => { const d = await claudePlugin(args, env, claude, 30000, before); return d.ok ? inside(d.out) : null }
  const [listed, here] = await Promise.all([read(['details', p.id]), p.path ? read(['details', p.name + '@inline'], ['--plugin-dir', p.path]) : null])
  if (!here || (listed && listed.version === p.version)) return { here: listed, shown: listed }
  return { here, shown: { ...here, ...Object.fromEntries(RISK.map((k) => [k, Math.max(here[k], listed?.[k] ?? 0)])) } }
}
/** Everything in the window: { night, plugins, singles } or with why when the plugins can't be read. */
export async function list(env = process.env, claude = ['claude']) {
  const r = await installed(env, claude), out = { night: nightOn(env), plugins: r.list || [], singles: singles(env), ...(r.why ? { why: r.why } : {}) }
  const todo = out.plugins.filter((p) => !p.unused); await Promise.all([1, 2, 3, 4].map(async () => { for (let p; (p = todo.shift());) { p.inside = (await look(p, env, claude)).shown; delete p.path } }))
  out.plugins.sort((a, b) => a.name.localeCompare(b.name)); return out
}
/** Does one thing to one installed plugin, then looks whether it really happened. */
export async function change(word, id, env = process.env, claude = ['claude']) {
  if (nightOn(env)) return { ok: false, why: 'A Night Shift is running. You can change plugins when it has ended.' }
  const before = await installed(env, claude); if (before.why) return { ok: false, why: before.why }
  const p = before.list.find((x) => x.id === id && ['yours', 'account'].includes(x.kind) && !x.unused); if (!p) return { ok: false, why: 'That plugin isn\'t installed, or can\'t be changed here.' }
  if (p.kind === 'account' && !['on', 'off'].includes(word)) return { ok: false, why: 'This plugin comes from your Claude account. It is updated and removed there.' }
  const run = (...a) => claudePlugin(a, env, claude), scope = p.kind === 'yours' ? ['--scope', 'user'] : []
  // The same plugin can also come from the Claude account. Only one is used: when this one goes, that one takes its place.
  const twin = (l) => l.some((x) => x.name === p.name && x.id !== id && x.on && !x.unused)
  if (word === 'on' || word === 'off') {
    const r = await run(word === 'on' ? 'enable' : 'disable', id, ...scope), l = (await installed(env, claude)).list || [], q = l.find((x) => x.id === id && x.kind === p.kind)
    return q && q.on === (word === 'on') ? { ok: true, twin: word === 'off' && twin(l) } : { ok: false, why: 'It couldn\'t be switched ' + word + '. ' + firstLine(r.err || r.out) }
  }
  if (word === 'remove') { const r = await run('uninstall', id, ...scope), q = await installed(env, claude); return q.list && !q.list.some((x) => x.id === id && x.kind === 'yours') ? { ok: true, twin: twin(q.list) } : { ok: false, why: 'It couldn\'t be removed. ' + firstLine(r.err || r.out) } }
  if (word === 'update') {
    const was = (await look(p, env, claude)).here, m = await run('marketplace', 'update', p.from), r = await run('update', id, ...scope, '--json'); let x = null; try { x = JSON.parse(r.out.trim().split('\n').pop()) } catch {}
    if (!r.ok || x?.outcome !== 'ok') return { ok: false, why: 'It couldn\'t be updated. ' + (x?.shownCommand ? 'It wants to run a command of its own; Chatdeck doesn\'t allow that.' : firstLine(x?.message || r.err || r.out)) }
    if (x.updateOutcome === 'up_to_date') return m.ok ? { ok: true, same: true, version: x.newVersion } : { ok: false, why: 'Couldn\'t look for a newer version. ' + firstLine(m.err || m.out) }
    // An update may bring programs or connections that weren't there when it was turned on.
    const q = (await installed(env, claude)).list?.find((y) => y.id === id && y.kind === 'yours'), is = q && (await look(q, env, claude)).shown; return { ok: true, version: x.newVersion, more: !is || RISK.some((k) => is[k] > (was?.[k] ?? 0)) }
  }
  return { ok: false, why: 'Unknown word.' }
}
if (process.argv[1] && (() => { try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1])) } catch { return false } })())
  Promise.resolve().then(() => (process.argv[2] === 'list' ? list() : change(process.argv[2], JSON.parse(process.argv[3] || '{}').id))).catch((e) => ({ ok: false, why: e.message })).then((r) => console.log(JSON.stringify(r)))
