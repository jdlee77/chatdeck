// Chatdeck's own files: where they are, and reading and writing them whole.
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'

export const dataHome = (env = process.env) => join(env.HERDR_APP_HOME || join(homedir(), '.config', 'herdr-app'), 'chatdeck-data')
export const readJson = (f, d = null) => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return d } }
/** Written beside it and moved into place, so a reader never sees half a file. */
export function writeWhole(f, text, how) { mkdirSync(dirname(f), { recursive: true }); const t = f + '.' + process.pid + '.tmp'; writeFileSync(t, text, how); renameSync(t, f) }
export const writeJson = (f, v, how) => writeWhole(f, JSON.stringify(v, null, 2) + '\n', how)
