'use strict';
// Featured applications. Each entry only *identifies* a detected app precisely
// (exact name, package family, or exact executable file name) and lists
// fallback install locations that are checked with fs.existsSync.
// Nothing here is assumed to exist - unverified apps are shown as unavailable.
const path = require('path');

const env = (k) => process.env[k] || '';
const LOCAL = env('LOCALAPPDATA');
const ROAMING = env('APPDATA');
const PF = env('ProgramFiles') || 'C:\\Program Files';
const PF86 = env('ProgramFiles(x86)') || 'C:\\Program Files (x86)';

const KNOWN_APPS = [
  {
    key: 'discord', name: 'Discord', category: 'Communication',
    names: ['Discord'], exeNames: ['discord.exe'], aumids: ['com.squirrel.Discord.Discord'],
    candidates: [
      { exe: path.join(LOCAL, 'Discord', 'Update.exe'), args: ['--processStart', 'Discord.exe'], root: path.join(LOCAL, 'Discord'), proc: 'Discord.exe' },
    ],
  },
  {
    key: 'steam', name: 'Steam', category: 'Games',
    names: ['Steam'], exeNames: ['steam.exe'],
    candidates: [{ exe: path.join(PF86, 'Steam', 'steam.exe') }, { exe: path.join(PF, 'Steam', 'steam.exe') }],
  },
  {
    key: 'spotify', name: 'Spotify', category: 'Music & Media',
    names: ['Spotify'], exeNames: ['spotify.exe'], families: ['SpotifyAB.SpotifyMusic_zpdnekdrzrea0'],
    candidates: [{ exe: path.join(ROAMING, 'Spotify', 'Spotify.exe') }],
  },
  {
    key: 'telegram', name: 'Telegram', category: 'Communication',
    names: ['Telegram', 'Telegram Desktop'], exeNames: ['telegram.exe'], aumids: ['Telegram.TelegramDesktop'],
    families: ['TelegramMessengerLLP.TelegramDesktop_t4vj0pshhgkwm'],
    candidates: [{ exe: path.join(ROAMING, 'Telegram Desktop', 'Telegram.exe') }],
  },
  {
    key: 'chrome', name: 'Google Chrome', category: 'Browsers',
    names: ['Google Chrome'], exeNames: ['chrome.exe'], aumids: ['Chrome'],
    candidates: [
      { exe: path.join(PF, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      { exe: path.join(PF86, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      { exe: path.join(LOCAL, 'Google', 'Chrome', 'Application', 'chrome.exe') },
    ],
  },
  {
    key: 'edge', name: 'Microsoft Edge', category: 'Browsers',
    names: ['Microsoft Edge'], exeNames: ['msedge.exe'], aumids: ['MSEdge'],
    candidates: [
      { exe: path.join(PF86, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
      { exe: path.join(PF, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
    ],
  },
  {
    key: 'firefox', name: 'Mozilla Firefox', category: 'Browsers',
    names: ['Firefox', 'Mozilla Firefox'], exeNames: ['firefox.exe'],
    candidates: [
      { exe: path.join(PF, 'Mozilla Firefox', 'firefox.exe') },
      { exe: path.join(PF86, 'Mozilla Firefox', 'firefox.exe') },
    ],
  },
  {
    key: 'minecraft', name: 'Minecraft Launcher', category: 'Games',
    names: ['Minecraft Launcher'], exeNames: ['minecraftlauncher.exe'],
    families: ['Microsoft.4297127D64EC6_8wekyb3d8bbwe'],
    candidates: [
      { exe: path.join(PF86, 'Minecraft Launcher', 'MinecraftLauncher.exe') },
      { exe: path.join(PF86, 'Minecraft', 'MinecraftLauncher.exe') },
    ],
  },
  {
    key: 'obs', name: 'OBS Studio', category: 'Creative',
    names: ['OBS Studio'], exeNames: ['obs64.exe', 'obs32.exe'],
    candidates: [{ exe: path.join(PF, 'obs-studio', 'bin', '64bit', 'obs64.exe') }],
  },
  {
    key: 'vscode', name: 'Visual Studio Code', category: 'Development',
    names: ['Visual Studio Code'], exeNames: ['code.exe'], aumids: ['Microsoft.VisualStudioCode'],
    candidates: [
      { exe: path.join(LOCAL, 'Programs', 'Microsoft VS Code', 'Code.exe') },
      { exe: path.join(PF, 'Microsoft VS Code', 'Code.exe') },
    ],
  },
  {
    key: 'epic', name: 'Epic Games Launcher', category: 'Games',
    names: ['Epic Games Launcher'], exeNames: ['epicgameslauncher.exe'],
    candidates: [
      { exe: path.join(PF86, 'Epic Games', 'Launcher', 'Portal', 'Binaries', 'Win64', 'EpicGamesLauncher.exe') },
      { exe: path.join(PF, 'Epic Games', 'Launcher', 'Portal', 'Binaries', 'Win64', 'EpicGamesLauncher.exe') },
    ],
  },
  {
    key: 'xbox', name: 'Xbox', category: 'Games',
    names: ['Xbox', 'Xbox Console Companion'],
    families: ['Microsoft.GamingApp_8wekyb3d8bbwe', 'Microsoft.XboxApp_8wekyb3d8bbwe'],
    candidates: [],
  },
];

// Category rules for every other detected app. First match wins.
// Unicode-aware word boundaries so Cyrillic names (e.g. "Яндекс Музыка") match.
const RULES = [
  ['Games', 'steam|epic games|game|games|gaming|launcher|roblox|minecraft|lunar client|vrchat|steamvr|rockstar|ubisoft|battle\\.net|riot|gog|playnite|ea app|xbox|игра|игры'],
  ['Communication', 'discord|telegram|whatsapp|skype|zoom|teams|slack|viber|signal|max|messenger|thunderbird|outlook|mail|почта'],
  ['Browsers', 'chrome|firefox|edge|opera|brave|vivaldi|browser|браузер|tor browser'],
  ['Music & Media', 'spotify|music|музыка|vlc|media|player|itunes|aimp|foobar|winamp|soundpad|audacity|netflix|youtube|kodi|plex|movies|photos|кино|фото|voicemod|musehub'],
  ['Creative', 'obs|blender|photoshop|gimp|krita|paint|davinci|premiere|premiereportable|after effects|figma|medal|shotcut|kdenlive|audition|fl ?studio|flstudioportable|ableton|capcut'],
  ['Development', 'code|visual studio|cursor|intellij|pycharm|webstorm|android studio|git|python|node\\.js|idle|terminal|powershell|command prompt|sublime|notepad\\+\\+|docker|postman|lm studio|zcode|claude|hermes|unity|unreal|godot|java'],
  ['Productivity', 'word|excel|powerpoint|onenote|office|libreoffice|notion|obsidian|acrobat|pdf|calendar|notepad|todo|evernote|wordpad|copilot'],
  ['System & Tools', 'windows|microsoft store|settings|control panel|task manager|registry|defender|security|afterburner|7-zip|winrar|torrent|ccleaner|explorer|calculator|snipping|vpn|surfshark|cloudflare|happ|throne|cpu-z|gpu-z|hwmonitor|virtual desktop|meta horizon|oculus|sidequest|nvidia|amd|realtek|driver|ghost toolbox|translucenttb|steelseries|rudesktop|cryptopro|this pc|run|магазин|параметры|регистрация'],
].map(([cat, words]) => [cat, new RegExp(String.raw`(?<![\p{L}\d])(?:${words})(?![\p{L}\d])`, 'iu')]);
const URL_GAME = /steam:\/\/|com\.epicgames/i;

function categorize(name, hint) {
  const s = `${name} ${hint || ''}`;
  for (const [cat, re] of RULES) if (re.test(s)) return cat;
  if (URL_GAME.test(s)) return 'Games';
  return 'Other';
}

module.exports = { KNOWN_APPS, categorize };
