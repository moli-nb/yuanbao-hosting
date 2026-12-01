// 元宝文件床 —— Web 版（带界面）
import { start } from '../lib/app.mjs';

const ROOT = new URL('.', import.meta.url).pathname;

start({
  port: Number(process.env.PORT || 8788),
  host: process.env.HOST || '0.0.0.0',
  baseUrl: process.env.BASE_URL || '',
  minPool: Number(process.env.MIN_POOL || 3),
  maxSizeMB: Number(process.env.MAX_SIZE_MB || 50),
  dataDir: ROOT + 'data',
  publicDir: ROOT + 'public',
});
