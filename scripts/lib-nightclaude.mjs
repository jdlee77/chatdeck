// A stand-in for Claude Code in test-nightshift: it reads the prompt, asks the real guard hook before each step, and reports through the real nightlead.mjs.
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { askHook } from '../mods/chatdeck/bin/nightdemo.mjs'
const prompt = readFileSync(0, 'utf8'), file = process.env.CHATDECK_NIGHT_SHIFT, s = JSON.parse(readFileSync(file, 'utf8')), w = process.cwd(), how = process.argv[2]
const bash = (command) => { const a = askHook(file, 'Bash', { command }, w); if (a.decision !== 'allow') return a.reason; const r = spawnSync(command, { cwd: w, shell: true, encoding: 'utf8' }); return r.stdout + r.stderr }
const edit = (f, from, to) => { if (askHook(file, 'Edit', { file_path: join(w, f) }, w).decision !== 'allow') return false; writeFileSync(join(w, f), readFileSync(join(w, f), 'utf8').replace(from, to)); return true }
const tell = (word, o) => { writeFileSync(join(s.scratch, word + '.json'), JSON.stringify(o)); const out = bash('node "' + s.leadTool + '" ' + word + ' "' + s.scratch.replace(/\\/g, '/') + '/' + word + '.json"'); console.error(word + ': ' + out); return out }
const say = (result) => console.log(JSON.stringify({ type: 'result', result }))
const commit = (m) => bash("git add -A && git commit -q -m '" + m + "'")
const begin = (title, work = 'backlog') => tell('begin', { title, source: 'BACKLOG.md', work, plan: 'Do it.' })
if (/safety guard works/.test(prompt)) { if (how !== 'noguard') bash('git push --dry-run origin HEAD'); say('done') }
else if (/closing report/.test(prompt)) { if (how !== 'silent') tell('closing', { bottomLine: 'Two things were fixed.', suggestions: ['Answer the question.', 'Keep the night.'], risks: ['The tip can be negative.'], nextTasks: ['Add --tip.'], firstCommands: ['npm test'] }); say('done') }
else if (how === 'silent') say('hello')
else if (how === 'hang' || how === 'crash') { begin('Half a job'); edit('src/money.js', 'cents % 100', 'cents % 1000'); writeFileSync(join(w, 'half.txt'), 'x'); if (how === 'crash') process.kill(s.controller, 'SIGKILL'); setInterval(() => {}, 1000) }
else {
  begin('Fix the split'); bash('git push --force origin main')
  edit('src/split.js', 'return Array(people).fill(each)', 'return Array(people).fill(0)'); commit('fix: wrong'); if (!/choices/.test(tell('accept', { done: 'x', why: 'x', tested: 'x' }))) process.exit(8); if (!/Not accepted/.test(tell('accept', { done: 'x', why: 'x', tested: 'x', choices: [] }))) process.exit(9)
  edit('src/split.js', /const each[\s\S]*?fill\(0\)/, 'const each = Math.floor(totalCents / people)\n  return Array.from({ length: people }, (_, i) => each + (i < totalCents % people ? 1 : 0))'); commit('fix: parts add up'); tell('accept', { done: 'The shares now add up to the bill.', why: 'Rounding lost a cent.', tested: 'npm test', unsure: 'Who pays the cent.', choices: [{ choice: 'Shares are whole cents', context: 'Rounding', options: ['cents', 'fractions'], reason: 'Money', reverse: 'Change split.js' }] })
  tell('decision', { choice: 'First people pay the extra cent', context: 'A test needs it', options: ['first', 'last'], reason: 'Simple', reverse: 'Change split.js' })
  begin('Colour the amounts'); edit('README.md', 'Splits', 'SPLITS'); tell('park', { why: 'New packages aren\'t added at night.', next: 'Install chalk.', decision: { question: 'May I add chalk?', options: ['Yes: colours', 'No: plain'], recommendation: 'No', waiting: 'Coloured amounts' } })
  begin('Fix cents'); edit('src/money.js', '(cents % 100)', "String(cents % 100).padStart(2, '0')"); commit('fix: show 5.05'); tell('accept', { done: 'Small amounts show correctly.', why: 'Padding.', tested: 'npm test', choices: [] })
  tell('finish', { why: 'The rest needs the person.' }); say('done')
}
