// 渲染层逻辑：列表渲染、勾选状态、过滤与导出、多语言切换
// 说明：本文件运行在隔离上下文，只能通过 window.todoApi 与主进程通信
import { t, getLang, setLang } from './i18n';
import type { Lang } from './i18n';

interface UiTask {
  id: string;
  title: string;
  status: string;
  hasReminder: boolean;
  hasRecurrence: boolean;
  due: string | null;
}

interface UiList {
  id: string;
  name: string;
  tasks: UiTask[];
}

declare const window: any;
const api = window.todoApi;

let data: { account: { displayName: string }; lists: UiList[] } | null = null;

const $ = (id: string) => document.getElementById(id)!;
const btnFetch = $('btn-fetch') as HTMLButtonElement;
const btnExport = $('btn-export') as HTMLButtonElement;
const statusEl = $('status');
const container = $('list-container');

function setStatus(text: string): void {
  statusEl.textContent = text;
}

// 把 data-i18n 标注的静态文案刷成当前语言（仅适用于纯文本键）
function applyStaticTranslations(): void {
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n as any;
    const value = t(key);
    if (typeof value === 'string') el.textContent = value;
  });
  ($('btn-lang') as HTMLButtonElement).textContent = t('langToggle') as string;
  document.documentElement.lang = getLang();
  // 同步主进程：窗口标题、保存对话框等系统级文案在主进程侧本地化
  document.title = t('appTitle') as string;
  api.setLang(getLang());
}

// 设备码弹窗：展示验证码，用户确认后自动复制 + 打开浏览器
let pendingLogin: { userCode: string; verificationUri: string } | null = null;

api.onDeviceCode((info: { userCode: string; verificationUri: string; message: string }) => {
  pendingLogin = { userCode: info.userCode, verificationUri: info.verificationUri };
  $('modal-code').textContent = info.userCode;
  $('modal-uri').textContent = info.verificationUri;
  $('login-modal').classList.remove('hidden');
});

api.onDeviceCodeClear(() => {
  $('login-modal').classList.add('hidden');
  pendingLogin = null;
});

$('btn-open-login').addEventListener('click', () => {
  if (pendingLogin) api.openLogin(pendingLogin);
});

// 仓库链接：阻止窗口内跳转，交给主进程用系统浏览器打开
$('repo-link').addEventListener('click', (e) => {
  e.preventDefault();
  api.openRepo();
});

// 语言切换：静态文案 + 动态列表全部重绘
$('btn-lang').addEventListener('click', () => {
  setLang((getLang() === 'zh-CN' ? 'en-US' : 'zh-CN') as Lang);
  applyStaticTranslations();
  if (data) renderLists();
});

// 勾选状态读取：返回 { listId: 选中的 taskId[] }
function collectSelection(): Record<string, string[]> {
  const selection: Record<string, string[]> = {};
  container.querySelectorAll<HTMLElement>('.list-block').forEach((block) => {
    const listId = block.dataset.listId!;
    const ids: string[] = [];
    block.querySelectorAll<HTMLInputElement>('.task-check').forEach((chk) => {
      if (chk.checked && !chk.closest<HTMLElement>('.task-row')!.classList.contains('hidden')) {
        ids.push(chk.dataset.taskId!);
      }
    });
    if (ids.length > 0) selection[listId] = ids;
  });
  return selection;
}

function refreshSummary(): void {
  const selection = collectSelection();
  const total = Object.values(selection).reduce((n, ids) => n + ids.length, 0);
  $('summary').textContent = (t('selected') as (n: number) => string)(total);
  btnExport.disabled = total === 0;
}

function taskVisible(task: UiTask): boolean {
  const hideCompleted = ($('chk-hide-completed') as HTMLInputElement).checked;
  const onlyRemindable = ($('chk-only-remindable') as HTMLInputElement).checked;
  if (hideCompleted && task.status === 'completed') return false;
  if (onlyRemindable && !task.hasReminder && !task.hasRecurrence && !task.due) return false;
  return true;
}

// 应用过滤器：切换任务行显隐并重算汇总
function applyFilters(): void {
  if (!data) return;
  const d = data;
  container.querySelectorAll<HTMLElement>('.list-block').forEach((block) => {
    const list = d.lists.find((l) => l.id === block.dataset.listId);
    if (!list) return;
    let visibleCount = 0;
    block.querySelectorAll<HTMLElement>('.task-row').forEach((row) => {
      const task = list.tasks.find((x) => x.id === row.dataset.taskId);
      const visible = task ? taskVisible(task) : false;
      row.classList.toggle('hidden', !visible);
      if (visible) visibleCount++;
    });
    block.querySelector('.list-count')!.textContent =
      (t('taskCount') as (v: number, total: number) => string)(visibleCount, list.tasks.length);
  });
  refreshSummary();
}

function renderLists(): void {
  if (!data) return;
  container.innerHTML = '';

  for (const list of data.lists) {
    const block = document.createElement('div');
    block.className = 'list-block';
    block.dataset.listId = list.id;

    // 列表头：全选勾选框 + 名称 + 计数 + 折叠箭头
    const header = document.createElement('div');
    header.className = 'list-header';
    const listCheck = document.createElement('input');
    listCheck.type = 'checkbox';
    listCheck.className = 'list-check';
    listCheck.checked = true;
    const nameSpan = document.createElement('span');
    nameSpan.className = 'list-name';
    nameSpan.textContent = list.name;
    const countSpan = document.createElement('span');
    countSpan.className = 'list-count';
    const caret = document.createElement('span');
    caret.className = 'caret';
    caret.textContent = '▾';
    header.append(listCheck, nameSpan, countSpan, caret);

    const taskList = document.createElement('div');
    taskList.className = 'task-list';

    for (const task of list.tasks) {
      const row = document.createElement('div');
      row.className = 'task-row' + (task.status === 'completed' ? ' completed' : '');
      row.dataset.taskId = task.id;

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'task-check';
      chk.dataset.taskId = task.id;
      // 已完成任务默认不勾选：导出主要面向待办事项
      chk.checked = task.status !== 'completed';
      chk.addEventListener('change', refreshSummary);

      const title = document.createElement('span');
      title.className = 'task-title';
      title.textContent = task.title;

      const badges = document.createElement('span');
      badges.className = 'task-badges';
      const addBadge = (key: 'badgeRecurrence' | 'badgeReminder' | 'badgeDue') => {
        const b = document.createElement('span');
        b.className = 'badge';
        b.textContent = t(key) as string;
        badges.appendChild(b);
      };
      if (task.hasRecurrence) addBadge('badgeRecurrence');
      if (task.hasReminder) addBadge('badgeReminder');
      if (task.due) addBadge('badgeDue');

      row.append(chk, title, badges);
      taskList.appendChild(row);
    }

    // 列表级勾选框：一键选中/取消全部任务
    listCheck.addEventListener('change', () => {
      taskList.querySelectorAll<HTMLInputElement>('.task-check').forEach((chk) => {
        chk.checked = listCheck.checked;
      });
      refreshSummary();
    });

    // 点击头部（非勾选框）折叠展开
    header.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      taskList.classList.toggle('hidden');
      caret.textContent = taskList.classList.contains('hidden') ? '▸' : '▾';
    });

    block.append(header, taskList);
    container.appendChild(block);
  }

  $('toolbar').classList.remove('hidden');
  applyFilters();
}

btnFetch.addEventListener('click', async () => {
  btnFetch.disabled = true;
  setStatus(t('signingIn') as string);
  try {
    const result = await api.fetchLists();
    data = result;
    const count = result.lists.reduce((n: number, l: UiList) => n + l.tasks.length, 0);
    setStatus((t('fetched') as (a: string, b: number, c: number) => string)(
      result.account.displayName, result.lists.length, count,
    ));
    renderLists();
  } catch (err: any) {
    setStatus((t('fetchFail') as (m: string) => string)(err.message ?? String(err)));
  } finally {
    btnFetch.disabled = false;
  }
});

btnExport.addEventListener('click', async () => {
  const selection = collectSelection();
  setStatus(t('exporting') as string);
  try {
    const result = await api.exportSelected(selection);
    setStatus(result.canceled
      ? (t('exportCancel') as string)
      : (t('exportOk') as (p: string) => string)(result.filePath));
  } catch (err: any) {
    setStatus((t('exportFail') as (m: string) => string)(err.message ?? String(err)));
  }
});

$('chk-hide-completed').addEventListener('change', applyFilters);
$('chk-only-remindable').addEventListener('change', applyFilters);

// 初始化：应用静态文案
applyStaticTranslations();
