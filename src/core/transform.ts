// 转换模块：把 Graph 原始任务瘦身为主要信息，供导出与 UI 复用
//
// 字段取舍原则：
//   保留 —— 标题、备注、重要性、状态、分类、截止/提醒/开始时间、重复规则、子任务、id
//   去除 —— @odata.* 注解、创建/修改/完成时间戳、isReminderOn（由 reminder 隐含）、包装层级
//   id 保留的理由：跨快照 diff（OpenClaw 更新定时任务）需要稳定对照，虽非人类可读但机器必要

export interface DateTimeTimeZone {
  dateTime: string;
  timeZone: string;
}

export interface CleanSubtask {
  title: string;
  checked: boolean;
}

export interface CleanTask {
  id: string;
  title: string;
  note?: string;
  importance: string;
  status: string;
  categories: string[];
  due?: DateTimeTimeZone;
  reminder?: DateTimeTimeZone;
  start?: DateTimeTimeZone;
  recurrence?: object;
  subtasks: CleanSubtask[];
}

export function cleanTask(task: any): CleanTask {
  const out: CleanTask = {
    id: task.id,
    title: task.title,
    importance: task.importance,
    status: task.status,
    categories: task.categories ?? [],
    subtasks: (task.checklistItems ?? []).map((item: any) => ({
      title: item.displayName,
      checked: !!item.isChecked,
    })),
  };

  // 备注拍平：body.contentType 几乎总是 text，包装层级无导出价值
  const note = task.body?.content?.trim?.();
  if (note) out.note = note;

  if (task.dueDateTime) out.due = task.dueDateTime;
  if (task.reminderDateTime) out.reminder = task.reminderDateTime;
  if (task.startDateTime) out.start = task.startDateTime;
  if (task.recurrence) out.recurrence = task.recurrence;

  return out;
}

// 组装瘦身后的导出文档；selection 为空表示全量
export function buildCleanExport(
  raw: { account: any; lists: any[] },
  selection: Map<string, Set<string>>, // listId -> 选中的 taskId 集合
): object {
  return {
    exportedAt: new Date().toISOString(),
    formatVersion: 2,
    account: { displayName: raw.account.displayName },
    lists: raw.lists
      .filter((list) => selection.has(list.id))
      .map((list) => {
        const picked = selection.get(list.id)!;
        return {
          name: list.displayName,
          tasks: list.tasks.filter((t: any) => picked.has(t.id)).map(cleanTask),
        };
      })
      .filter((list) => list.tasks.length > 0),
  };
}
