// 认证模块：MSAL 公共客户端 + 设备码流，token 缓存持久化到本地文件
import { PublicClientApplication } from '@azure/msal-node';
import type { DeviceCodeRequest, AccountInfo } from '@azure/msal-node';
import * as fs from 'fs';
import { CLIENT_ID, AUTHORITY, SCOPES } from './config';

// 缓存插件：启动时读入，写库时落盘，避免每次都要重新登录
function loadCachePlugin(cacheFile: string) {
  return {
    beforeCacheAccess: async (cacheContext: any) => {
      if (fs.existsSync(cacheFile)) {
        cacheContext.tokenCache.deserialize(fs.readFileSync(cacheFile, 'utf-8'));
      }
    },
    afterCacheAccess: async (cacheContext: any) => {
      if (cacheContext.cacheHasChanged) {
        fs.writeFileSync(cacheFile, cacheContext.tokenCache.serialize());
      }
    },
  };
}

export function createClient(cacheFile: string): PublicClientApplication {
  return new PublicClientApplication({
    auth: { clientId: CLIENT_ID, authority: AUTHORITY },
    cache: { cachePlugin: loadCachePlugin(cacheFile) },
  });
}

// 设备码信息：回调给调用方自行决定如何展示
export interface DeviceCodeInfo {
  userCode: string;
  verificationUri: string;
  message: string;
}

// 优先静默取 token（缓存未过期时无感），失败则走设备码流
// onDeviceCode：设备码提示的展示回调，CLI 打印、Electron 推送到渲染层
export async function acquireToken(
  pca: PublicClientApplication,
  onDeviceCode: (info: DeviceCodeInfo) => void,
): Promise<{ token: string; account: AccountInfo | null }> {
  const accounts: AccountInfo[] = await pca.getTokenCache().getAllAccounts();
  const first = accounts[0];
  if (first) {
    try {
      const silent = await pca.acquireTokenSilent({ account: first, scopes: SCOPES });
      if (silent) return { token: silent.accessToken, account: silent.account };
    } catch {
      // 静默失败属正常路径，继续走设备码流
    }
  }

  const request: DeviceCodeRequest = {
    scopes: SCOPES,
    deviceCodeCallback: (response) => {
      onDeviceCode({
        userCode: response.userCode,
        verificationUri: response.verificationUri,
        message: response.message,
      });
    },
  };
  const result = await pca.acquireTokenByDeviceCode(request);
  if (!result) throw new Error('设备码登录未返回结果');
  return { token: result.accessToken, account: result.account };
}
