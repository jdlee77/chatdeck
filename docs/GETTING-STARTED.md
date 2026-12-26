# Getting started with Chatdeck

This guide takes you from nothing installed to your first conversation, and then to adding skills and letting a team work while you're away. You don't need to be a developer. Plan on copying a few commands and answering a few questions.

- [What you're installing](#what-youre-installing)
- [Set up on Windows](#set-up-on-windows)
- [Set up on macOS or Linux](#set-up-on-macos-or-linux)
- [Your first five minutes](#your-first-five-minutes)
- [Add skills](#add-skills)
- [Let a team work while you're away](#let-a-team-work-while-youre-away)
- [Updating](#updating)
- [If something isn't right](#if-something-isnt-right)
- [Going back, or removing it](#going-back-or-removing-it)
- [Words you'll see](#words-youll-see)

## What you're installing

| Piece | What it does |
| --- | --- |
| [Claude Code](https://code.claude.com/docs/en/setup) | The AI agent that does the work. It needs a paid Claude plan or an API account. |
| [Herdr](https://herdr.dev/download/) | The app your agents run in. It keeps them running when you close the window. |
| Chatdeck (this) | A layout for Herdr that shows Claude Code as a chat instead of a terminal. |
| [Node.js](https://nodejs.org) 18 or newer | Runs Chatdeck's helper programs. You never open it yourself. |
| [Git](https://git-scm.com/downloads) | Downloads Chatdeck and its updates. |

## Set up on Windows

Open **PowerShell** from the Start menu (the prompt starts with `PS`). Paste one command at a time and press Enter. You don't need "Run as administrator".

### 1. Install Git, Node.js, Claude Code and Herdr

Skip any you already have.

```powershell
winget install Git.Git
```

```powershell
winget install OpenJS.NodeJS.LTS
```

```powershell
irm https://claude.ai/install.ps1 | iex
```

```powershell
powershell -c "irm https://releases.herdr.dev/app/install.ps1 | iex"
```

**Close PowerShell and open it again**, so it finds what you installed. Then check that each of these prints a version number:

```powershell
git --version
```

```powershell
node --version
```

```powershell
claude --version
```

Run `claude` once and sign in when it asks. Type `/exit` to leave. Then open **Herdr** once from the Start menu, so it creates its settings folder.

### 2. Install Chatdeck

```powershell
git clone https://github.com/jdlee77/chatdeck "$HOME\chatdeck"
```

```powershell
powershell -ExecutionPolicy Bypass -File "$HOME\chatdeck\install.ps1"
```

It lists what it added and never overwrites anything. If it asks about Matt Pocock's skills, that's an optional extra: press Enter to skip it.

### 3. Open Chatdeck and follow the setup

In Herdr, press **Ctrl+Shift+L** until you see Chatdeck: a sidebar with **Dashboard**, **Coordination** and **Spaces**. A setup opens by itself and takes you through five steps:

1. **Check what's installed.** Anything missing is named, with where to get it.
2. **Add the keys.** Press **Add keys**.
3. **Connect the status bar.** Press **Connect**. If you already have a status line in Claude Code, it shows you and asks before replacing it.
4. **Keep the computer awake.** Only for Night Shift. On Windows it reads your sleep and screen times, and **Open Windows settings** takes you to the right page. It changes nothing itself.
5. **Start your first conversation.** Pick a project folder.

**Add keys** and **Connect** each change one settings file and keep a copy of the old one. You can skip a step or close the setup at any time: **Set up Chatdeck** stays at the bottom of the sidebar until you finish. Later, press **Ctrl+Shift+P** and type "set up".

## Set up on macOS or Linux

Install [Git](https://git-scm.com/downloads), [Node.js](https://nodejs.org), [Claude Code](https://code.claude.com/docs/en/setup) and [Herdr](https://herdr.dev/download/). Open Herdr once, and run `claude` once to sign in. Then, in a terminal:

```bash
git clone https://github.com/jdlee77/chatdeck ~/chatdeck
```

`install.ps1` is for Windows, so here you copy the files yourself. On a first install, paste this whole block:

```bash
mkdir -p ~/.config/herdr-app/layouts ~/.config/herdr-app/mods ~/.claude/skills ~/.local/bin
cp ~/chatdeck/layouts/chatdeck.* ~/.config/herdr-app/layouts/
cp -R ~/chatdeck/mods/chatdeck ~/chatdeck/mods/chatdeck-toast ~/.config/herdr-app/mods/
cp -R ~/chatdeck/claude/skills/* ~/.claude/skills/
cp ~/chatdeck/bin/team ~/.local/bin/
```

Then [open Chatdeck and follow the setup](#3-open-chatdeck-and-follow-the-setup).

## Your first five minutes

If the setup already started your first conversation, go to step 3.

1. **Add a space.** Click **+** next to **Spaces** and pick the folder of a project. A space is one project.
2. **Start a conversation.** Click **+** next to the space, then type what you want in the box at the bottom. The first time in a folder, Claude Code asks whether you trust it. If the chat stays empty, choose **Terminal** at the top right, answer there, and go back to **Chat**.
3. **Copy what you need.** Every code block has a **Copy** button, and every reply has **Copy reply** under it. The **Copy** button at the top also works in Terminal view: it lists recent code, the whole conversation and the terminal's text.
4. **Answer when it asks.** An agent that needs your permission turns amber, and the question appears in the chat.
5. **Tidy up.** Right-click a conversation and choose **Hide** for "not now" or **Archive** for "done". The broom next to **Spaces** archives old ones together. None of these deletes anything.

Useful keys: **Ctrl+Shift+K** searches all chats, **Ctrl+Shift+B** shows or hides the sidebar, and **Ctrl+Alt+1**, **2** and **3** switch between Chat, Split and Terminal.

## Add skills

A skill is a set of instructions that Claude uses when a task fits. A plugin is a package of skills, and some plugins also bring programs or connections to other services.

Click **Skills** at the bottom of the sidebar:

1. **See what you have.** Each plugin says in plain words what is inside. Turn it on or off, update it or remove it.
2. **Add more.** Choose one under **Suggested**, or search Anthropic's official list with one English word. Being on that list doesn't prove that a plugin is safe.
3. **Look before you turn it on.** A new plugin arrives switched off. Read what is inside, then choose **Turn on** or **Remove**.

A change counts from your next new conversation. While a Night Shift runs, you can look but not change anything.

## See what it costs and what it brings

Click **Reports** at the bottom of the sidebar. The first time, counting can take a minute or two.

1. **Look at a week.** Click a bar to see that week, or **All weeks**. The dollar value is what the same use would cost without a subscription; you don't pay it.
2. **Was Night Shift worth it?** You see what each task you kept really cost, with the work that came to nothing counted in. Click a shift to open its briefing.
3. **Set a budget.** For each project, choose how much of your weekly limit it may use. The page warns you when it goes over. It doesn't stop anything.

A project's share is an estimate: use in the Claude app or on another computer can't be told apart.

## Let a team work while you're away

**Night Shift** gives one project to a small team for a few hours: a lead who plans and checks, and one to four workers. They work on a separate copy. Nothing reaches your project until you choose to keep it.

### Before the first one

- **The project** is in git, with everything committed and a copy somewhere else, such as GitHub.
- **It has tests, and they are harmless.** The team runs them. A guard checks the team's commands, but not what your tests do, so don't use a project whose tests touch real data, send messages or cost money. Without tests, the team only writes documents, research and tests.
- **It has a list.** Put a file named `BACKLOG.md` in the project with small, clear tasks, the most important first, and commit it. You can ask an agent to write it with you.

Try a copy of a project first, for an hour or so.

### Keep the computer awake, but let the monitor turn off

These are two different things. When the **monitor** is off, the team keeps working. When the **computer** sleeps, the shift stops. Set this once:

1. Press the Windows key, type **power**, and open **Power & sleep settings**. Or open **Settings > System > Power & battery** (just **Power** on many desktop computers).
2. Open **Screen, sleep, & hibernate timeouts**. Some versions call it **Screen and sleep**.
3. Choose these:

| Windows setting, plugged in | Set it to | Why |
| --- | --- | --- |
| Turn my screen off after | 5 or 10 minutes | The monitor turns off, so nothing burns in. The shift goes on. |
| Make my device sleep after | Never | A sleeping computer stops the shift. |
| Make my device hibernate after, if it's there | Never | The same. |

4. Check it: press **Ctrl+Shift+P**, type "set up", and go to step 4. **Sleep** and **Screen** should each have a ✓.

**On a laptop,** keep the charger in and the lid open: closing the lid normally puts it to sleep. If you want to close it, open **Control Panel > Power Options > Choose what closing the lid does** and set **Plugged in** to **Do nothing**.

**Turn the monitor off by waiting,** or with the monitor's own button. The computer's power button, and **Sleep** in the Start menu, put the whole computer to sleep.

**Night View** works with this: it goes black after 2 minutes, then Windows turns the monitor off. Move the mouse to see how the shift is going.

On a Mac, let the display turn off under **System Settings > Lock Screen**, and turn on preventing automatic sleep when the display is off, under **Energy** (or **Battery > Options**).

### Start it

1. Click **Night Shift** in the sidebar. Choose the project, a **profile** and the end time, and check the commands the team may run. Under **Leave alone**, name anything it mustn't touch.
2. Press **Start**, and stay until the first tasks appear. The shift stops after using the share of your weekly allowance its profile allows (15% to begin with). If it can't read your usage, the window says so, and only the end time and **Stop** end it.
3. Leave the computer plugged in, awake ([the settings](#keep-the-computer-awake-but-let-the-monitor-turn-off)), and open if it's a laptop. You can close Herdr. **Stop** in the Night Shift window ends the shift early and still gives you a briefing.

A **profile** is a named set of choices: how many workers, the longest time, how much of your weekly and 5-hour limits it may use, whether it may read the internet, and notes for every shift. **Overnight** is for a whole night, **After reset** for a few hours, **Light** for one hour with one worker. Press **Profiles** in the Night Shift window to change, copy or add one. Choices you made for a project before there were profiles are kept as a profile with the project's name.

### When you're close to your usage limit

At 80% of your 5-hour limit, a small card asks whether to prepare tasks for later. You can also press **Reset Lists** in the Night Shift window at any time.

1. Check which projects are ticked. If files aren't saved yet, press **Save first**: a shift only sees saved (committed) work.
2. Press **After the reset** (the shift starts by itself) or **Tonight** (you start it). The project's conversations write at most 5 small tasks. They may ask you to allow one command.
3. When the list is there, take out what you don't want, put the most important first and answer the questions. Press **Approve**.
4. **After the reset:** check the profile and the commands, then press **Start after the reset**. **Tonight:** press **Set up the shift**, and then **Start** when you leave. Either way the team works through that list and nothing else.

**Several projects in one go:** approve a list for each, tick them all in **Reset Lists** and press **After the reset** or **Tonight**. One page shows them in order.

1. Use **Up** and **Down** to put the most important first, and **Leave out** to skip one.
2. Check what each may run. **Change** opens its commands, what to leave alone, and notes.
3. Press **Start**. They run one after another and share one end time and the limits of the profile.

While they run, **Stop after this one** finishes the current project and leaves the rest. **Stop** ends it all. When everything is done, one page says how each project went, with a button to its briefing. A project that didn't start keeps its list.

**What happens with After the reset:** when your 5-hour limit resets, a notice shows a 5-minute countdown with **Start now**, **Wait an hour** and **Cancel**. If you don't answer, the shift starts. You can close Chatdeck, but leave the computer on and awake. If it was asleep, the shift starts when it wakes, up to 2 hours late. After a restart it doesn't start; Chatdeck tells you, and your list is kept. The sidebar shows the start time beside **Night Shift**; click it to delay or cancel.

Nothing runs before you approve the list and press one of those start buttons. What wasn't finished stays on the list. When you keep a night, its finished tasks come off. To change when the card appears, open **Profiles**, change **After reset**, and set **Speak up at**. Empty means never.

To watch, click the eye beside **Night Shift**. It's only there while a shift runs. **Night View** shows who is doing what on a dark screen. Move the mouse for the brightness slider, and press **Esc** to close it.

Night View goes black after 2 minutes without the mouse, so nothing burns into your screen. Move the mouse to look again. **Black after**, beside the slider, changes the time. The taskbar and the mouse pointer can stay visible, so also [let Windows turn off the monitor](#keep-the-computer-awake-but-let-the-monitor-turn-off).

### In the morning

The **Morning Briefing** opens by itself. It says what was done, what needs your decision and what to try yourself.

| Button | What it does |
| --- | --- |
| **Start my day** | Opens a conversation that has read the night's notes. It doesn't keep or discard anything. |
| **Keep all** | Tests the work again, then adds it to your project on this computer. Nothing goes to GitHub. |
| **Keep some…** | The same, for the tasks you tick. |
| **Discard** | Sets the work aside for 30 days, in case you change your mind. |
| **Decide later** | Closes the briefing. Click **Night Shift** to open it again. |

After you keep a night, the briefing shows one command that takes all of it out again.

The [README](../README.md#night-shift) says more about what the team can and can't do.

## Updating

Don't update while a Night Shift is running.

On Windows, run these two commands. Your conversations, settings, layout and keys stay as they are, and the old files are kept in `.config\herdr-app\chatdeck-data\backups`.

```powershell
git -C "$HOME\chatdeck" pull
```

```powershell
powershell -ExecutionPolicy Bypass -File "$HOME\chatdeck\install.ps1" -Update
```

Herdr picks up the new version by itself. When a new release is published, **Update to x.y.z** also appears at the bottom of the sidebar, and one click does the same.

On macOS and Linux, paste this instead (the sidebar button needs PowerShell there):

```bash
git -C ~/chatdeck pull
cp -R ~/chatdeck/mods/chatdeck ~/chatdeck/mods/chatdeck-toast ~/.config/herdr-app/mods/
cp -R ~/chatdeck/claude/skills/* ~/.claude/skills/
cp ~/chatdeck/bin/team ~/.local/bin/
```

## If something isn't right

| What you see | What to do |
| --- | --- |
| `git`, `node`, `claude` or `herdr-app` is "not recognized" | Close PowerShell and open it again. If that doesn't help, restart the computer, then install that piece again. |
| "running scripts is disabled on this system" | Use the full command above, with `-ExecutionPolicy Bypass`. |
| Ctrl+Shift+L doesn't show Chatdeck | In a new PowerShell window, run `herdr-app check "$HOME\.config\herdr-app\mods\chatdeck"`. If it says `check passed`, close Herdr and open it again. |
| The installer says "skipped (already there)" | That part is already installed. To replace it with a newer one, use the commands under [Updating](#updating). |
| The bar at the bottom stays empty | It fills in after the agent's first reply. If it's still empty, the status line isn't connected: press Ctrl+Shift+P, choose **Set up Chatdeck**, then start a new conversation. |
| "No messages yet", but the agent is running | Look at **Terminal** view: it is probably waiting for an answer there. |
| Dragging in the terminal doesn't select text | Hold **Shift** while you drag. The selection is copied when you let go. |
| A Night Shift stopped in the middle of the night | The computer probably slept or restarted. See [Keep the computer awake](#keep-the-computer-awake-but-let-the-monitor-turn-off). |
| There's no eye beside Night Shift | It's only there while a shift runs. |
| A Night Shift won't start | The window says why in red. Often something in the project isn't ready yet, such as git. |
| Ctrl+Shift+K and the other keys do nothing | The keys weren't added: press Ctrl+Shift+P and choose **Set up Chatdeck**. |

Still stuck? Start a conversation, describe what you see, and paste the output of `herdr-app status`.

## Going back, or removing it

To use another layout, press **Ctrl+Shift+L**. Your agents keep running, and Chatdeck stays installed.

To remove Chatdeck, switch to another layout first. Then:

1. Delete `chatdeck.json` and `chatdeck.svg` from `.config/herdr-app/layouts`, and the `chatdeck` and `chatdeck-toast` folders from `.config/herdr-app/mods`.
2. Remove `statusLine` from `.claude/settings.json`.

Your conversations belong to Claude Code and stay where they are. Leave `.config/herdr-app/chatdeck-data` in place if you might come back: it holds your names, your hidden and archived lists, and conversations you deleted.

## Words you'll see

- **Agent:** a running Claude Code. It carries on until you stop it, even with Herdr closed.
- **Space:** one project folder and its conversations.
- **Hide:** out of the sidebar, still running.
- **Archive:** done for now. You can resume it later.
- **Coordination:** teams of agents, where a lead hands out the work. You don't need it to start.
- **Night Shift:** a team that works on one project while you're away. Nothing it does reaches your project until you choose to keep it.
- **Profile:** a named set of choices for how a shift runs. It fits any project.
- **Reset List:** small tasks written down before you run out of usage, for a shift to do later.
- **Morning Briefing:** what a Night Shift tells you when it ends.
- **Night View:** the dark screen that shows a Night Shift at work.
- **Skill:** instructions that Claude uses when a task fits.
- **Plugin:** a package of skills, sometimes with programs or connections.
- **Terminal:** the text window underneath the chat. Anything the chat can't show is there.
