// What the setup says on each operating system (lib/setup.js). Only words and commands; docs/GETTING-STARTED.md says the same at more length.
export const SYSTEMS = {
  win32: {
    name: 'Windows', about: 'Windows 10 or 11', palette: 'Ctrl+Shift+P', alt: 'Ctrl+Alt', where: 'PowerShell',
    install: { node: 'winget install OpenJS.NodeJS.LTS', claude: 'irm https://claude.ai/install.ps1 | iex', git: 'winget install Git.Git' },
    awake: ['Open Settings > System > Power & battery (or Power), then the screen and sleep times. For plugged in, set the screen to 5 or 10 minutes, and sleep and hibernate to Never.'],
    open: { label: 'Open Windows settings', run: ['explorer', ['ms-settings:powersleep']] },
  },
  darwin: {
    name: 'Mac', about: 'With an Apple chip (M1 or newer)', palette: 'Cmd+Shift+P', alt: 'Control+Option', where: 'Terminal',
    install: { node: null, claude: 'curl -fsSL https://claude.ai/install.sh | bash', git: 'xcode-select --install' },
    awake: ['Open System Settings > Lock Screen. Let the display turn off after 5 or 10 minutes on the power adapter.', 'Then turn on "Prevent automatic sleeping when the display is off". On a MacBook it is under Battery > Options, on other Macs under Energy.'],
    open: { label: 'Open System Settings', run: ['open', ['-b', 'com.apple.systempreferences']] },
  },
  linux: {
    name: 'Linux', about: 'Ubuntu, Debian, Fedora, Arch and others', palette: 'Ctrl+Shift+P', alt: 'Ctrl+Alt', where: 'a terminal',
    install: { node: null, claude: 'curl -fsSL https://claude.ai/install.sh | bash', git: 'sudo apt install git' },
    awake: ['Open your system\'s Settings > Power. Set Screen Blank to 5 or 10 minutes, and turn Automatic Suspend off for plugged in. Desktops other than GNOME have the same two choices under other names.'],
    open: { label: 'Open Power settings', run: ['gnome-control-center', ['power']], gnome: true },
  },
}
export const systemOf = (platform) => (platform === 'macos' ? 'darwin' : platform === 'windows' ? 'win32' : SYSTEMS[platform] ? platform : 'linux')
const GIT = { apt: 'sudo apt install git', dnf: 'sudo dnf install git', pacman: 'sudo pacman -S git', zypper: 'sudo zypper install git' }
/** The command that installs something on a system; pm: the package manager found on this computer. null: there is a web page for it. */
export const installLine = (os, what, pm) => (os === 'linux' && what === 'git' && GIT[pm]) || SYSTEMS[os].install[what] || null
