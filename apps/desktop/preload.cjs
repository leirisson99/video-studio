const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("barra", {
  acao: (nome) => ipcRenderer.send("barra:acao", nome),
  aoMudar: (fn) => ipcRenderer.on("barra:estado", (_e, s) => fn(s)),
});
