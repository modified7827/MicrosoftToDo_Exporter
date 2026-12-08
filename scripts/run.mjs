// 启动脚本：以干净环境拉起 Electron
// 背景：本机全局环境变量 ELECTRON_RUN_AS_NODE=1 会强制 Electron 退化为纯 Node，
// 导致 require('electron') 失效；启动时从子进程环境中剔除该变量
import { spawn } from 'child_process';
import electronPath from 'electron';

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, ['.', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env,
});

child.on('close', (code) => process.exit(code ?? 0));
