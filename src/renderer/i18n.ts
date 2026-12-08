// 界面多语言：默认中文，English 可选；选择持久化到 localStorage
export type Lang = 'zh-CN' | 'en-US';

// 键值均为界面文案；带参数文案用函数表达
const dict = {
  'zh-CN': {
    appTitle: 'To Do 导出工具',
    fetch: '登录并拉取任务',
    export: '导出选中项',
    modalTitle: '微软账号登录',
    step1: '点击下方按钮：验证码自动复制，浏览器自动打开登录页',
    step2: '在浏览器页面粘贴验证码并完成登录授权',
    step3: '完成后回到本窗口，自动继续拉取任务',
    codeLabel: '你的验证码',
    openLogin: '复制验证码并打开浏览器',
    modalHint: '如果浏览器没有自动打开，请手动访问',
    hideCompleted: '隐藏已完成',
    onlyRemindable: '只看待提醒/重复任务',
    selected: (n: number) => `已选 ${n} 个任务`,
    taskCount: (visible: number, total: number) => `${visible}/${total} 个任务`,
    signingIn: '正在登录微软账号（如需验证请按提示操作）…',
    fetched: (name: string, lists: number, count: number) =>
      `已拉取 ${name} 的 ${lists} 个列表，共 ${count} 个任务`,
    fetchFail: (msg: string) => `拉取失败：${msg}`,
    exporting: '正在导出…',
    exportOk: (path: string) => `导出成功：${path}`,
    exportCancel: '已取消导出',
    exportFail: (msg: string) => `导出失败：${msg}`,
    badgeRecurrence: '重复',
    badgeReminder: '提醒',
    badgeDue: '截止',
    langToggle: 'EN',
  },
  'en-US': {
    appTitle: 'To Do Exporter',
    fetch: 'Sign in & Load Tasks',
    export: 'Export Selected',
    modalTitle: 'Microsoft Account Sign-in',
    step1: 'Click the button below: the code is copied and the browser opens automatically',
    step2: 'Paste the code in the browser and complete sign-in',
    step3: 'Return here — loading continues automatically',
    codeLabel: 'Your code',
    openLogin: 'Copy code & open browser',
    modalHint: 'If the browser did not open, visit',
    hideCompleted: 'Hide completed',
    onlyRemindable: 'Only reminders/recurring',
    selected: (n: number) => `${n} task${n === 1 ? '' : 's'} selected`,
    taskCount: (visible: number, total: number) => `${visible}/${total} tasks`,
    signingIn: 'Signing in to your Microsoft account…',
    fetched: (name: string, lists: number, count: number) =>
      `Loaded ${count} tasks in ${lists} lists for ${name}`,
    fetchFail: (msg: string) => `Load failed: ${msg}`,
    exporting: 'Exporting…',
    exportOk: (path: string) => `Exported: ${path}`,
    exportCancel: 'Export canceled',
    exportFail: (msg: string) => `Export failed: ${msg}`,
    badgeRecurrence: 'Recurring',
    badgeReminder: 'Reminder',
    badgeDue: 'Due',
    langToggle: '中文',
  },
} as const;

export type I18nKey = keyof (typeof dict)['zh-CN'];

let current: Lang = (localStorage.getItem('lang') as Lang) || 'zh-CN';

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  current = lang;
  localStorage.setItem('lang', lang);
}

// 取文案；函数型文案直接返回函数供调用方传参
export function t<K extends I18nKey>(key: K): (typeof dict)['zh-CN'][K] {
  return dict[current][key] as (typeof dict)['zh-CN'][K];
}
