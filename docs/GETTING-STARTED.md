# Getting started with Chatdeck

This guide takes you from nothing installed to your first conversation. You don't need to be a developer. Plan on copying a few commands and answering a few questions.

- [What you're installing](#what-youre-installing)
- [Set up on Windows](#set-up-on-windows)
- [Set up on macOS or Linux](#set-up-on-macos-or-linux)
- [Your first five minutes](#your-first-five-minutes)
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

### 3. Connect the keys and the status bar

This step edits two settings files. The easy way is to let Claude Code do it: run `claude` in PowerShell and paste this.

```text
Finish setting up Chatdeck for me on Windows. Make a backup copy of each file before you change it, keep everything else in it, and show me the changes.
1. Merge the "layout:chatdeck" section of chatdeck\keys.json (in my home folder) into .config\herdr-app\keys.json (in my home folder). Create that file if it isn't there.
2. In .claude\settings.json (in my home folder), set statusLine to {"type": "command", "command": "node \"<my home folder with forward slashes>/.config/herdr-app/mods/chatdeck/bin/statusline.mjs\"", "padding": 0}. If I already have a status line, ask me before replacing it.
3. Check that .local\bin in my home folder is on my user PATH, and add it if it isn't.
```

To do it by hand instead, follow steps 4 and 5 under [Install in the README](../README.md#install).

### 4. Check it and switch to it

Open a new PowerShell window:

```powershell
herdr-app check "$HOME\.config\herdr-app\mods\chatdeck"
```

It should say `check passed`. In Herdr, press **Ctrl+Shift+L** until you see Chatdeck: a sidebar with **Dashboard**, **Coordination** and **Spaces**.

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

Then do steps 4 to 6 under [Install in the README](../README.md#install): the keys, the status line and the check.

## Your first five minutes

1. **Add a space.** Click **+** next to **Spaces** and pick the folder of a project. A space is one project.
2. **Start a conversation.** Click **+** next to the space, then type what you want in the box at the bottom. The first time in a folder, Claude Code asks whether you trust it. If the chat stays empty, choose **Terminal** at the top right, answer there, and go back to **Chat**.
3. **Copy what you need.** Every code block has a **Copy** button, and every reply has **Copy reply** under it. The **Copy** button at the top also works in Terminal view: it lists recent code, the whole conversation and the terminal's text.
4. **Answer when it asks.** An agent that needs your permission turns amber, and the question appears in the chat.
5. **Tidy up.** Right-click a conversation and choose **Hide** for "not now" or **Archive** for "done". The broom next to **Spaces** archives old ones together. None of these deletes anything.

Useful keys: **Ctrl+Shift+K** searches all chats, **Ctrl+Shift+B** shows or hides the sidebar, and **Ctrl+Alt+1**, **2** and **3** switch between Chat, Split and Terminal.

## Updating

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
| Ctrl+Shift+L doesn't show Chatdeck | Run the check in step 4 of the Windows setup. If it passes, close Herdr and open it again. |
| The installer says "skipped (already there)" | That part is already installed. To replace it with a newer one, use the commands under [Updating](#updating). |
| The bar at the bottom stays empty | It fills in after the agent's first reply. If it's still empty, the status line isn't connected: do step 3 again, then start a new conversation. |
| "No messages yet", but the agent is running | Look at **Terminal** view: it is probably waiting for an answer there. |
| Dragging in the terminal doesn't select text | Hold **Shift** while you drag. The selection is copied when you let go. |
| Ctrl+Shift+K and the other keys do nothing | The keys weren't added: do step 3 again. |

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
- **Terminal:** the text window underneath the chat. Anything the chat can't show is there.
