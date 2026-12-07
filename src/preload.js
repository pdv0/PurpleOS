'use strict';
// Narrow, explicit bridge between the PurpleOS UI and the main process.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const call = (cmd, arg) => ipcRenderer.invoke('purple', cmd, arg);
const CHANNELS = ['library', 'running', 'config', 'notifications', 'system', 'launched', 'flyout:show', 'flyout:hide', 'hub:view', 'hub:maximized', 'hub:open', 'hub:close', 'weather', 'media', 'genie', 'winhold', 'cloud'];

contextBridge.exposeInMainWorld('purple', {
  snapshot: () => call('snapshot'),
  action: (action, payload = {}) => call('action', { action, ...payload }),
  rescan: () => call('rescan'),
  flyout: (kind, opts = {}) => call('flyout', { kind, ...opts }),
  hideFlyout: () => call('hideFlyout'),
  showHub: (view) => call('showHub', { view }),
  hubWindow: (op) => call('hubWindow', { op }),
  addFolder: () => call('addFolder'),
  removeFolder: (p) => call('removeFolder', { path: p }),
  addApp: () => call('addApp'),
  addFiles: (files, pin) => call('addPaths', { paths: [...files].map((f) => webUtils.getPathForFile(f)).filter(Boolean), pin }),
  setSetting: (key, value) => call('setSetting', { key, value }),
  setNotifyPref: (key, value) => call('setNotifyPref', { key, value }),
  grantNotifications: () => call('grantNotifications'),
  revokeNotifications: () => call('revokeNotifications'),
  markNotificationsRead: () => call('markNotificationsRead'),
  clearNotifications: () => call('clearNotifications'),
  dismissNotification: (id) => call('dismissNotification', { id }),
  openSettingsUri: (uri) => call('openSettingsUri', { uri }),
  exit: () => call('exit'),
  openFolder: (which) => call('openFolder', { which }),
  weather: (op, arg = {}) => call('weather', { op, ...arg }),
  media: (cmd, app) => call('media', { cmd, app }),
  mediaCollapse: (on) => call('mediaCollapse', { on }),
  reportSlots: (slots) => call('slots', { slots }),
  chess: (op, arg = {}) => call('chess', { op, ...arg }),
  news: () => call('news'),
  cloud: (op, arg = {}) => call('cloud', { op, ...arg }),
  autoStart: () => call('autoStart'),
  openLink: (url) => call('openLink', { url }),
  on: (channel, cb) => {
    if (!CHANNELS.includes(channel)) throw new Error(`bad channel ${channel}`);
    const fn = (_e, data) => cb(data);
    ipcRenderer.on(channel, fn);
    return () => ipcRenderer.removeListener(channel, fn);
  },
});
