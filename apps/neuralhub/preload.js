"use strict";
const { contextBridge, ipcRenderer } = require("electron");

const on = (channel) => (fn) => { ipcRenderer.on(channel, (_e, payload) => fn(payload)); };

// The interface language (language.js): the texts once, before the page draws, and the series setting.
contextBridge.exposeInMainWorld("neuralLang", { ...ipcRenderer.sendSync("neural:lang"), set: (id) => ipcRenderer.invoke("neural:lang-set", String(id)) });
// New versions of the series (update-check.js): the switch and the newer version's page.
contextBridge.exposeInMainWorld("neuralUpdate", { state: () => ipcRenderer.invoke("neural:update-state"), set: (on) => ipcRenderer.invoke("neural:update-set", Boolean(on)), open: () => ipcRenderer.invoke("neural:update-open") });

contextBridge.exposeInMainWorld("hub", {
  // window
  minimize: () => ipcRenderer.send("hub:minimize"),
  toggleMaximize: () => ipcRenderer.send("hub:toggle-max"),
  hide: () => ipcRenderer.send("hub:hide"),
  quit: () => ipcRenderer.send("hub:quit"),
  onMaximized: on("hub:maximized"),
  onShown: on("hub:shown"),
  resizeStart: (edge) => ipcRenderer.send("hub:resize-start", String(edge)),
  resizeEnd: () => ipcRenderer.send("hub:resize-end"),
  scale: (step) => ipcRenderer.invoke("hub:scale", Number(step)),
  // what is known: the projects with their chats, the version, the shortcut
  info: () => ipcRenderer.invoke("hub:info"),
  onData: on("hub:data"),
  // requests to Claude: for a chat ("" = a new one in the folder); what it asks leave for; the chat shown now
  send: (chat, folder, text) => ipcRenderer.invoke("hub:send", String(chat), String(folder), String(text)),
  answer: (id, ask, yes) => ipcRenderer.send("hub:answer", String(id), String(ask), yes === true),
  stop: (id) => ipcRenderer.send("hub:stop", String(id)),
  look: (id) => ipcRenderer.invoke("hub:look", String(id)),
  seen: (id) => ipcRenderer.send("hub:seen", String(id)),
  remove: (id) => ipcRenderer.invoke("hub:remove", String(id)),
  signIn: () => ipcRenderer.invoke("hub:sign-in"),
  setMode: (mode) => ipcRenderer.invoke("hub:mode", String(mode)),
  onGo: on("hub:go"),
  // opening: a chat in the Claude app; a project's folder in NeuralNav or NeuralTerm, its PLAN.md in NeuralPad
  openChat: (id) => ipcRenderer.invoke("hub:open-chat", String(id)),
  open: (folder, where) => ipcRenderer.invoke("hub:open", String(folder), String(where)),
  copyPath: (folder) => ipcRenderer.send("hub:copy-path", String(folder)),
  // the project list
  addFolder: () => ipcRenderer.invoke("hub:add-folder"),
  rename: (folder, name) => ipcRenderer.invoke("hub:rename", String(folder), String(name)),
  setHidden: (folder, hidden) => ipcRenderer.invoke("hub:set-hidden", String(folder), Boolean(hidden)),
  moveChat: (id, folder) => ipcRenderer.invoke("hub:move-chat", String(id), String(folder)),
  // the global shortcut
  onShortcut: on("hub:shortcut"),
  onOpenShortcut: on("hub:open-shortcut"),
  recordShortcut: (on) => ipcRenderer.invoke("hub:shortcut-record", Boolean(on)),
  setShortcut: (accel) => ipcRenderer.invoke("hub:set-shortcut", String(accel)),
  // series theme
  themeInit: (theme, sync) => ipcRenderer.invoke("hub:theme-init", String(theme), Boolean(sync)),
  themeSet: (theme) => ipcRenderer.send("hub:theme-set", String(theme)),
  themeSync: (on, theme) => ipcRenderer.send("hub:theme-sync", Boolean(on), String(theme)),
  onThemeApply: on("hub:theme-apply"),
  onThemeSyncState: on("hub:theme-sync-state"),
});
