// 应用配置：非机密项；client ID 在 secrets.ts（不进仓库）
export { CLIENT_ID } from '../secrets';

// 仅限个人账号的租户端点（consumers）
export const AUTHORITY = 'https://login.microsoftonline.com/consumers';

// 只读权限，按设计文档不申请写权限
export const SCOPES = ['Tasks.Read', 'User.Read'];

export const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
