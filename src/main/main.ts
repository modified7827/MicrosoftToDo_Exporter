// Electron 主进程：窗口、IPC、认证与拉取编排
// 安全边界：token 与原始数据只存在于主进程，渲染层只拿展示所需的最小字段
import { app, BrowserWindow, ipcMain, dialog, clipboard, shell, Menu } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { createClient, acquireToken } from '../core/auth';
import { fetchEverything } from '../core/graph';
import { buildCleanExport } from '../core/transform';

// 主进程侧界面文案：渲染层语言切换时通过 IPC 同步过来
const mainTexts = {
  'zh-CN': { windowTitle: 'To Do 导出工具', saveTitle: '导出任务', jsonFilter: 'JSON 文件' },
  'en-US': { windowTitle: 'To Do Exporter', saveTitle: 'Export tasks', jsonFilter: 'JSON file' },
} as const;
type MainLang = keyof typeof mainTexts;
let currentLang: MainLang = 'zh-CN';

let win: BrowserWindow | null = null;
let cachedToken: string | null = null;
let cachedRaw: { account: any; lists: any[] } | null = null;

function cacheFile(): string {
  return path.join(app.getPath('userData'), '.msal-cache.json');
}

function createWindow(): void {
  // 去掉标题栏下方的默认菜单（File/Edit/View…），本工具不需要
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 960,
    height: 720,
    title: mainTexts[currentLang].windowTitle,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  win.loadFile(path.join(__dirname, '../renderer/index.html'));
}

// 登录：静默优先，失败走设备码；设备码提示推送到渲染层展示
async function ensureToken(): Promise<string> {
  if (cachedToken) return cachedToken;
  const pca = createClient(cacheFile());
  const { token } = await acquireToken(pca, (info) => {
    win?.webContents.send('todo:device-code', info);
  });
  cachedToken = token;
  return token;
}

function registerIpc(): void {
  // 语言同步：渲染层初始化与切换时上报，主进程据此本地化窗口标题与系统对话框
  ipcMain.handle('todo:set-lang', (_event, lang: MainLang) => {
    if (!(lang in mainTexts)) return;
    currentLang = lang;
    win?.setTitle(mainTexts[lang].windowTitle);
  });

  // 复制验证码到剪贴板并打开浏览器登录页（用户确认弹窗后由渲染层触发）
  ipcMain.handle('todo:open-login', (_event, payload: { userCode: string; verificationUri: string }) => {
    clipboard.writeText(payload.userCode);
    shell.openExternal(payload.verificationUri);
  });

  // 打开项目仓库页：URL 固定在主进程，不接受渲染层传参，避免开放跳转面
  ipcMain.handle('todo:open-repo', () => {
    shell.openExternal('https://github.com/modified7827/MicrosoftToDo_Exporter');
  });

  // 登录并全量拉取，返回渲染层所需的最小展示树
  ipcMain.handle('todo:fetch', async () => {
    const token = await ensureToken();
    const raw = await fetchEverything(token);
    cachedRaw = raw;
    win?.webContents.send('todo:device-code-clear');
    return {
      account: { displayName: raw.account.displayName },
      lists: raw.lists.map((list) => ({
        id: list.id,
        name: list.displayName,
        tasks: list.tasks.map((t: any) => ({
          id: t.id,
          title: t.title,
          status: t.status,
          hasReminder: !!t.reminderDateTime,
          hasRecurrence: !!t.recurrence,
          due: t.dueDateTime?.dateTime ?? null,
        })),
      })),
    };
  });

  // 按勾选导出：selection 为 { listId: taskId[] }
  ipcMain.handle('todo:export', async (_event, selection: Record<string, string[]>) => {
    if (!cachedRaw) throw new Error('尚未拉取数据，请先登录');
    const map = new Map(Object.entries(selection).map(([k, v]) => [k, new Set(v)]));
    const doc = buildCleanExport(cachedRaw, map);

    const result = await dialog.showSaveDialog(win!, {
      title: mainTexts[currentLang].saveTitle,
      defaultPath: 'todo-export.json',
      filters: [{ name: mainTexts[currentLang].jsonFilter, extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { canceled: true };

    fs.writeFileSync(result.filePath, JSON.stringify(doc, null, 2), 'utf-8');
    return { canceled: false, filePath: result.filePath };
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
