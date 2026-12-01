// 账号池：持久化 + 随机取号 + 自动补充
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { signupAnon } from './yuanbao.mjs';
import { DEVICE_PROFILES } from './devices.mjs';

const DATA_DIR = new URL('../data', import.meta.url).pathname;
if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
const POOL_PATH = DATA_DIR + '/pool.json';

let pool = existsSync(POOL_PATH) ? JSON.parse(readFileSync(POOL_PATH, 'utf8')) : [];
let creating = null;

const save = () => writeFileSync(POOL_PATH, JSON.stringify(pool, null, 2));

/** 新建账号（串行，避免并发 OOM） */
export function createAccount(profileIndex) {
  if (creating) return creating;
  creating = (async () => {
    try {
      const idx = profileIndex == null ? Math.floor(Math.random() * DEVICE_PROFILES.length) : profileIndex;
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

/** 取一个可用账号（优先使用次数少的） */
export async function pickAccount() {
  const now = Math.floor(Date.now() / 1000);
  const valid = pool.filter(a => a.expireAt && a.expireAt > now + 300);
  if (valid.length) {
    const min = Math.min(...valid.map(a => a.used || 0));
    const cands = valid.filter(a => (a.used || 0) === min);
    const a = cands[Math.floor(Math.random() * cands.length)];
    a.used = (a.used || 0) + 1;
    save();
    return a;
  }
  return createAccount();
}

/** 标记失败 */
export function markFail(name) {
  const a = pool.find(x => x.name === name);
  if (a) { a.failCount = (a.failCount || 0) + 1; save(); }
  return a;
}

export function getAccount(name) { return pool.find(a => a.name === name); }

/** 清理过期账号 */
export function prunePool() {
  const now = Math.floor(Date.now() / 1000);
  const before = pool.length;
  pool = pool.filter(a => a.expireAt && a.expireAt > now - 7 * 86400);
  const removed = before - pool.length;
  if (removed > 0) save();
  return removed;
}

/** 池状态 */
export function listPool() {
  const now = Math.floor(Date.now() / 1000);
  return {
    total: pool.length,
    valid: pool.filter(a => a.expireAt && a.expireAt > now + 300).length,
    accounts: pool.map(a => ({
      name: a.name, userId: a.userId, profile: a.profile,
      daysLeft: a.expireAt ? Math.round((a.expireAt - now) / 86400) : 0,
      used: a.used || 0, failCount: a.failCount || 0,
    })),
  };
}

/** 定时维护：清理过期 + 补足数量 */
export function startMaintainer(minPool = 3, intervalMs = 30 * 60 * 1000) {
  const tick = async () => {
    try {
      const removed = prunePool();
      if (removed) console.log(`[维护] 清理过期账号 ${removed} 个`);
      const p = listPool();
      if (p.valid < minPool) {
        const need = minPool - p.valid;
        console.log(`[维护] 可用 ${p.valid}，补充 ${need} 个`);
        for (let i = 0; i < need; i++) {
          try { await createAccount(); } catch (e) { console.error('[维护] 建号失败:', e.message); }
        }
      }
    } catch (e) { console.error('[维护] 异常:', e.message); }
  };
  tick();
  const timer = setInterval(tick, intervalMs);
  if (timer.unref) timer.unref();
  return timer;
}
