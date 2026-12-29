const { contextBridge, ipcRenderer, webUtils } = require("electron");
contextBridge.exposeInMainWorld("barra", {
  acao: (nome) => ipcRenderer.send("barra:acao", nome),
  aoMudar: (fn) => ipcRenderer.on("barra:estado", (_e, s) => fn(s)),
});
// A API de projetos só existe na tela local de projetos, nunca em páginas http.
if (location.protocol === "file:") {
  contextBridge.exposeInMainWorld("projetos", {
    listar: () => ipcRenderer.invoke("projetos:listar"),
    criar: (nome) => ipcRenderer.invoke("projetos:criar", nome),
    abrir: (pasta) => ipcRenderer.invoke("projetos:abrir", pasta),
    adicionar: () => ipcRenderer.invoke("projetos:adicionar"),
    remover: (pasta) => ipcRenderer.invoke("projetos:remover", pasta),
    pasta: (pasta) => ipcRenderer.invoke("projetos:pasta", pasta),
  });
}
// Seletor nativo de arquivos para a interface (só páginas locais do próprio servidor).
if (location.protocol === "http:" && (location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  contextBridge.exposeInMainWorld("videosStudioDesktop", {
    escolher: (tipo) => ipcRenderer.invoke("desktop:escolher", tipo),
    caminhoDoArquivo: (arquivo) => webUtils.getPathForFile(arquivo),
  });
}
