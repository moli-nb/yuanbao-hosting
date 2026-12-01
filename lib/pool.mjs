// 账号池：持久化 + 随机取号 + 自动补充 + 定时维护
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { signupAnon } from './yuanbao.mjs';
import { DEVICE_PROFILES } from './qimei2.mjs';

const DIR = new URL('../data', import.meta.url).pathname;
if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true });
const PATH = DIR + '/pool.json';

let pool = existsSync(PATH) ? JSON.parse(readFileSync(PATH, 'utf8')) : [];
let creating = null;  // 串行化，避免并发 vm 实例 OOM

const save = () => writeFileSync(PATH, JSON.stringify(pool, null, 2));
const now = () => Math.floor(Date.now() / 1000);
const isValid = a => a.expireAt && a.expireAt > now() + 300;

/** 新建账号（串行） */
export function createAccount(profileIndex) {
  if (creating) return creating;
  creating = (async () => {
    try {
      const idx = profileIndex ?? Math.floor(Math.random() * DEVICE_PROFILES.length);
      const a = await signupAnon(idx);
      pool.push(a);
      save();
      return a;
    } finally {
      creating = null;
    }
  })();
  return creating;
}

/** 取号：优先使用次数最少的 */
export async function pickAccount() {
  const valid = pool.filter(isValid);
  if (!valid.length) return createAccount();
  const min = Math.min(...valid.map(a => a.used || 0));
  const cands = valid.filter(a => (a.used || 0) === min);
  const a = cands[Math.floor(Math.random() * cands.length)];
  a.used = (a.used || 0) + 1;
  save();
  return a;
}

export function markFail(name) {
  const a = pool.find(x => x.name === name);
  if (a) { a.failCount = (a.failCount || 0) + 1; save(); }
}

export function getAccount(name) { return pool.find(a => a.name === name); }

/** 清理过期超过 7 天的账号 */
export function prunePool() {
  const before = pool.length;
  pool = pool.filter(a => a.expireAt && a.expireAt > now() - 7 * 86400);
  const n = before - pool.length;
  if (n > 0) save();
  return n;
}

export function listPool() {
  const t = now();
  return {
    total: pool.length,
    valid: pool.filter(isValid).length,
    accounts: pool.map(a => ({
      name: a.name, userId: a.userId, profile: a.profile,
      daysLeft: a.expireAt ? Math.round((a.expireAt - t) / 86400) : 0,
      used: a.used || 0, failCount: a.failCount || 0,
    })),
  };
}

/** 定时维护 */
export function startMaintainer(minPool = 3, intervalMs = 30 * 60 * 1000) {
  const tick = async () => {
    try {
      const n = prunePool();
      if (n) console.log(`[维护] 清理 ${n} 个过期号`);
      const p = listPool();
      if (p.valid < minPool) {
        const need = minPool - p.valid;
        console.log(`[维护] 补 ${need} 个`);
        for (let i = 0; i < need; i++) {
          try { await createAccount(); } catch (e) { console.error('[维护] 失败:', e.message); }
        }
      }
    } catch (e) { console.error('[维护] 异常:', e.message); }
  };
  tick();
  const t = setInterval(tick, intervalMs);
  if (t.unref) t.unref();
  return t;
}
