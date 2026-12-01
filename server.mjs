// 元宝文件床 —— 命令行版
import { readFileSync } from 'node:fs';
import { start } from './lib/app.mjs';

const ROOT = new URL('.', import.meta.url).pathname;
const cfg = JSON.parse(readFileSync(ROOT + 'config.json', 'utf8'));

start({
  port: cfg.port, host: cfg.host, baseUrl: cfg.baseUrl,
  minPool: cfg.minPool, maxSizeMB: cfg.maxSizeMB,
  dataDir: ROOT + 'data',
});
