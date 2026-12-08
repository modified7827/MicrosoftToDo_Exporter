// 预加载脚本：以最小面积暴露主进程能力给渲染层
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('todoApi', {
  fetchLists: () => ipcRenderer.invoke('todo:fetch'),
  exportSelected: (selection: Record<string, string[]>) =>
    ipcRenderer.invoke('todo:export', selection),
  openLogin: (payload: { userCode: string; verificationUri: string }) =>
    ipcRenderer.invoke('todo:open-login', payload),
  setLang: (lang: string) => ipcRenderer.invoke('todo:set-lang', lang),
  openRepo: () => ipcRenderer.invoke('todo:open-repo'),
  onDeviceCode: (callback: (info: { userCode: string; verificationUri: string; message: string }) => void) => {
    ipcRenderer.on('todo:device-code', (_event, info) => callback(info));
  },
  onDeviceCodeClear: (callback: () => void) => {
    ipcRenderer.on('todo:device-code-clear', () => callback());
  },
});
