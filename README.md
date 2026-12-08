# todo-export

Microsoft To Do → JSON / OpenClaw 的导出工具（Electron 桌面应用）。
Export your Microsoft To Do tasks to clean JSON — built for the post-retirement migration to OpenClaw or anywhere else.

[English below](#english)

## 界面预览 · Screenshots

| 中文界面（默认） | English UI |
|---|---|
| ![中文界面](screenshots/app-zh.png) | ![English UI](screenshots/app-en.png) |

## 背景

- Microsoft To Do 应用将于 **2027-06-30** 全平台退役，个人账号没有官方替代方案。
- 本工具在退役窗口期内把你的任务完整导出：**本地优先、只读访问、导出即走**。

## 功能

- 微软个人账号登录（只读权限 `Tasks.Read`，不写不删）
- 图形界面展示全部列表和任务，**手动勾选**要导出的内容
- 过滤器：隐藏已完成 / 只看待提醒与重复任务
- 导出瘦身后的干净 JSON：标题、备注、重要性、状态、分类、截止/提醒时间、重复规则、子任务
- 登录体验：验证码自动复制 + 浏览器自动打开
- 中英双语界面（默认中文）
- token 本地缓存，二次使用一键拉取
- 导出的 JSON 自描述，可直接交给 OpenClaw 等 AI agent 重建定时提醒

## 快速开始

```bash
npm install
npm run dev        # 构建并启动开发版
npm start          # 直接启动（需先 build）
npm run pack       # 打包单文件 exe（输出在 release/）
```

首次使用需要在 [Entra 门户](https://entra.microsoft.com)注册应用：

1. 注册应用程序，受支持账户类型选「**仅限个人帐户**」
2. 「API 权限」→ 添加 `Microsoft Graph` → 委托权限 → **`Tasks.Read`**
3. 「身份验证」→「允许公共客户端流」设为**是**
4. 复制 `src/secrets.example.ts` 为 `src/secrets.ts`，填入应用程序(客户端) ID

> 安全说明：`src/secrets.ts`（真 client ID）与 `.msal-cache.json`（token 缓存）均被 `.gitignore`
> 拦截不进仓库，仓库内只有 `secrets.example.ts` 模板。严格说 client ID 即使公开风险也很低
> （公共客户端设计前提），真正的敏感物是 token 缓存。

## 技术结构

```
src/
├── core/       # 共享核心：MSAL 认证 / Graph 拉取 / 瘦身转换
├── main/       # Electron 主进程（token 不出主进程）
├── renderer/   # 勾选界面 + i18n
└── index.ts    # CLI 入口（无头场景可用 npm run export:cli）
```

---

## English

Export your Microsoft To Do tasks to a clean JSON file before the service retires on **2027-06-30**.

**Features**

- Sign in with a personal Microsoft account (read-only `Tasks.Read` scope)
- Browse all lists and tasks, hand-pick what to export
- Filters: hide completed / only reminders & recurring tasks
- Clean JSON output: title, notes, importance, status, categories, due/reminder times, recurrence, subtasks
- One-click login: code auto-copied, browser auto-opened
- Bilingual UI (Chinese default, English toggle)
- Token cached locally — one click on subsequent runs
- Self-describing JSON output, ready for AI agents like OpenClaw to rebuild reminders

**Setup**

```bash
npm install
npm run dev
```

Register an app in the [Entra portal](https://entra.microsoft.com) (personal accounts only,
delegated `Tasks.Read`, enable public client flows), then copy
`src/secrets.example.ts` → `src/secrets.ts` with your client ID.
