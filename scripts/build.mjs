// 构建脚本：esbuild 打包主进程/预加载/渲染层，拷贝静态资源到 dist
import { build } from 'esbuild';
import fs from 'fs';

fs.rmSync('dist', { recursive: true, force: true });

// 主进程与预加载：CJS 格式（Electron 预加载脚本对 ESM 支持有限，CJS 最稳）
await build({
  entryPoints: ['src/main/main.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: 'dist/main/main.js',
  external: ['electron'],
});

await build({
  entryPoints: ['src/main/preload.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: 'dist/main/preload.js',
  external: ['electron'],
});

// 渲染层：iife，无 node 依赖
await build({
  entryPoints: ['src/renderer/renderer.ts'],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  outfile: 'dist/renderer/renderer.js',
});

fs.mkdirSync('dist/renderer', { recursive: true });
fs.copyFileSync('src/renderer/index.html', 'dist/renderer/index.html');
fs.copyFileSync('src/renderer/style.css', 'dist/renderer/style.css');

console.log('构建完成');
