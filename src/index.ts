// CLI 入口（保留）：登录 → 全量拉取 → 全量导出 todo-export.json
// 图形界面见 Electron 版（npm run dev）；CLI 适合无头/自动化场景
import * as path from 'path';
import { createClient, acquireToken } from './core/auth';
import { fetchEverything } from './core/graph';
import { buildCleanExport } from './core/transform';
import * as fs from 'fs';

async function main() {
  const outFile = path.join(process.cwd(), 'todo-export.json');

  console.log('正在登录微软账号…');
  const cacheFile = path.join(process.cwd(), '.msal-cache.json');
  const pca = createClient(cacheFile);
  const { token } = await acquireToken(pca, (info) => console.log('\n' + info.message + '\n'));
  console.log('登录成功，开始拉取数据…');

  const raw = await fetchEverything(token);

  // CLI 无勾选交互，默认全量导出
  const selection = new Map<string, Set<string>>(
    raw.lists.map((list: any) => [list.id, new Set<string>(list.tasks.map((t: any) => t.id as string))]),
  );
  const doc = buildCleanExport(raw, selection);
  fs.writeFileSync(outFile, JSON.stringify(doc, null, 2), 'utf-8');

  const taskCount = raw.lists.reduce((n: number, l: any) => n + l.tasks.length, 0);
  console.log(`\n导出完成：${raw.lists.length} 个列表，共 ${taskCount} 个任务`);
  console.log(`文件：${outFile}`);
}

main().catch((err) => {
  console.error('导出失败：', err.message ?? err);
  process.exit(1);
});
