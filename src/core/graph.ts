// Graph 拉取模块：全量遍历任务列表与任务，处理分页
import { GRAPH_BASE } from './config';

// 带分页的 GET 全量收集：跟随 @odata.nextLink 直到无下一页
async function fetchAllPages(url: string, token: string): Promise<any[]> {
  const items: any[] = [];
  let next: string | null = url;
  while (next) {
    const res = await fetch(next, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Graph 请求失败 ${res.status}: ${body.slice(0, 300)}`);
    }
    const data = (await res.json()) as any;
    items.push(...(data.value ?? []));
    next = data['@odata.nextLink'] ?? null;
  }
  return items;
}

export interface RawExport {
  account: any;
  lists: any[];
}

// 全量拉取：账号信息 + 所有列表 + 每个列表的全部任务（含子任务展开）
export async function fetchEverything(token: string): Promise<RawExport> {
  const meRes = await fetch(`${GRAPH_BASE}/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!meRes.ok) throw new Error(`获取账号信息失败 ${meRes.status}`);
  const account = await meRes.json();

  const lists = await fetchAllPages(`${GRAPH_BASE}/me/todo/lists`, token);
  console.log(`发现 ${lists.length} 个任务列表`);

  for (const list of lists) {
    // $expand=checklistItems 让子任务随任务一起返回，减少请求数
    const url = `${GRAPH_BASE}/me/todo/lists/${list.id}/tasks?$expand=checklistItems&$top=100`;
    list.tasks = await fetchAllPages(url, token);
    console.log(`  - ${list.displayName}: ${list.tasks.length} 个任务`);
  }

  return { account, lists };
}
