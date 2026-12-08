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

// 演示/截图模式：TODO_DEMO=1 时 todo:fetch 返回模拟数据，不登录、不联网；
// TODO_SHOT=<目录> 时自动走一遍界面流程并截取中英文两张界面图
const DEMO = !!process.env.TODO_DEMO;
const SHOT_DIR = process.env.TODO_SHOT;

// 截图模式使用一次性干净 profile：避免本地语言偏好等残留影响初始状态
if (SHOT_DIR) {
  const shotProfile = path.join(app.getPath('temp'), 'todo-shot-profile');
  fs.rmSync(shotProfile, { recursive: true, force: true });
  app.setPath('userData', shotProfile);
}

// 模拟数据：仅供截图与演示，中英两套内容，覆盖重复/提醒/截止/已完成等徽标组合
function mockTree(lang: 'zh' | 'en') {
  const task = (id: string, title: string, opts: Partial<{ status: string; hasReminder: boolean; hasRecurrence: boolean; due: string }> = {}) => ({
    id,
    title,
    status: opts.status ?? 'notStarted',
    hasReminder: !!opts.hasReminder,
    hasRecurrence: !!opts.hasRecurrence,
    due: opts.due ?? null,
  });
  const lists = lang === 'zh'
    ? [
      {
        id: 'list-work', name: '工作', tasks: [
          task('w1', '周五前提交季度复盘报告', { hasReminder: true, due: '2026-12-11T18:00:00' }),
          task('w2', '每周一站会同步进度', { hasRecurrence: true, hasReminder: true }),
          task('w3', 'Review 上游服务的接口变更', { due: '2026-12-10T12:00:00' }),
          task('w4', '整理客户反馈清单并发给产品组', {}),
          task('w5', '完成信息安全年度培训', { status: 'completed' }),
          task('w6', '预约下季度 1:1 面谈', {}),
        ],
      },
      {
        id: 'list-life', name: '生活', tasks: [
          task('l1', '缴纳水电燃气费', { hasRecurrence: true, hasReminder: true }),
          task('l2', '周六上午羽毛球馆预订', { hasReminder: true }),
          task('l3', '给爸妈打电话', { hasRecurrence: true }),
          task('l4', '更换空气净化器滤芯', { due: '2026-12-20T10:00:00' }),
          task('l5', '体检报告取件', { status: 'completed' }),
        ],
      },
      {
        id: 'list-shopping', name: '购物清单', tasks: [
          task('s1', '牛奶、鸡蛋、全麦面包', {}),
          task('s2', '洗衣液和厨房纸', {}),
          task('s3', '机械键盘轴体（Gateron 茶轴）', {}),
        ],
      },
      {
        id: 'list-study', name: '学习', tasks: [
          task('st1', '读完《Designing Data-Intensive Applications》第 5 章', { due: '2026-12-15T21:00:00' }),
          task('st2', '每周三晚英语听力练习 30 分钟', { hasRecurrence: true }),
          task('st3', '整理 TypeScript 类型体操笔记', {}),
        ],
      },
    ]
    : [
      {
        id: 'list-work', name: 'Work', tasks: [
          task('w1', 'Submit quarterly review report by Friday', { hasReminder: true, due: '2026-12-11T18:00:00' }),
          task('w2', 'Weekly Monday standup sync', { hasRecurrence: true, hasReminder: true }),
          task('w3', 'Review upstream API changes', { due: '2026-12-10T12:00:00' }),
          task('w4', 'Compile customer feedback for the product team', {}),
          task('w5', 'Complete annual security training', { status: 'completed' }),
          task('w6', 'Schedule next quarter 1:1 meeting', {}),
        ],
      },
      {
        id: 'list-life', name: 'Life', tasks: [
          task('l1', 'Pay utility bills', { hasRecurrence: true, hasReminder: true }),
          task('l2', 'Book badminton court Saturday morning', { hasReminder: true }),
          task('l3', 'Call parents', { hasRecurrence: true }),
          task('l4', 'Replace air purifier filter', { due: '2026-12-20T10:00:00' }),
          task('l5', 'Pick up health check report', { status: 'completed' }),
        ],
      },
      {
        id: 'list-shopping', name: 'Shopping List', tasks: [
          task('s1', 'Milk, eggs, whole wheat bread', {}),
          task('s2', 'Laundry detergent & kitchen towels', {}),
          task('s3', 'Keyboard switches (Gateron Brown)', {}),
        ],
      },
      {
        id: 'list-study', name: 'Study', tasks: [
          task('st1', 'Finish DDIA chapter 5', { due: '2026-12-15T21:00:00' }),
          task('st2', 'English listening practice, 30 min every Wednesday', { hasRecurrence: true }),
          task('st3', 'Organize TypeScript type gymnastics notes', {}),
        ],
      },
    ];
  return { account: { displayName: 'Demo User' }, lists };
}

function cacheFile(): string {
  return path.join(app.getPath('userData'), '.msal-cache.json');
}

function createWindow(): void {
  // 去掉标题栏下方的默认菜单（File/Edit/View…），本工具不需要
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 960,
    // 截图模式加高窗口，一屏容纳更多任务，出图信息更完整
    height: SHOT_DIR ? 900 : 720,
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
    // demo 按当前界面语言返回对应内容，截图时英文界面配英文内容
    if (DEMO) return mockTree(currentLang === 'en-US' ? 'en' : 'zh');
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

// 截图自动化：点击拉取 → 等渲染 → 截中文界面 → 切英文 → 再截 → 退出
async function runScreenshotFlow(dir: string): Promise<void> {
  if (!win) return;
  fs.mkdirSync(dir, { recursive: true });
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const click = async (id: string) => {
    try {
      const r = await win!.webContents.executeJavaScript(
        `document.getElementById('${id}').click(); document.documentElement.lang`,
      );
      console.log(`click ${id} -> lang=${r}`);
    } catch (err) {
      console.error(`click ${id} 失败:`, err);
    }
  };

  // 合成器帧未就绪时 capturePage 会抛 UnknownVizError，属时序问题，重试等待即可
  const capture = async (file: string) => {
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        const img = await win!.webContents.capturePage();
        fs.writeFileSync(path.join(dir, file), img.toPNG());
        return;
      } catch (err: any) {
        if (!String(err?.message ?? err).includes('UnknownVizError') || attempt === 5) throw err;
        await wait(600);
      }
    }
  };

  await wait(800);
  await click('btn-fetch');
  await wait(2500);
  await capture('app-zh.png');

  // 切英文后重新拉取：demo 会按英文界面返回英文内容，再截图
  await click('btn-lang');
  await wait(600);
  await click('btn-fetch');
  await wait(1500);
  await capture('app-en.png');

  console.log('截图完成：', dir);
  app.quit();
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  if (SHOT_DIR) {
    win?.webContents.once('did-finish-load', () => {
      runScreenshotFlow(SHOT_DIR).catch((err) => {
        console.error('截图失败：', err);
        app.quit();
      });
    });
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
