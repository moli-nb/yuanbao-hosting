// 设备指纹库 —— 从 devices.json 读取（所有语言共用同一份数据）
import { readFileSync, existsSync } from 'node:fs';

const DEVICES_PATH = new URL('../devices.json', import.meta.url);

function load() {
  if (!existsSync(DEVICES_PATH)) {
    throw new Error('缺少 devices.json，请在项目根目录运行：node scripts/gen-devices.mjs');
  }
  const raw = JSON.parse(readFileSync(DEVICES_PATH, 'utf8'));
  if (!Array.isArray(raw) || !raw.length) throw new Error('devices.json 为空或格式错误');
  return raw.map(d => ({
    brand: d.brand || 'unknown',
    model: d.model || 'unknown',
    android: String(d.android || '13'),
    chrome: String(d.chrome || '120'),
    width: d.width || 1080,
    height: d.height || 2400,
    dpr: d.dpr || 2.5,
    cores: d.cores || 8,
    memory: d.memory || 8,
    touch: 5,
    ua: d.ua,
    name: `${d.brand || 'unknown'} ${d.model || 'unknown'}`,
  }));
}

export const DEVICE_PROFILES = load();

export function pickProfile(idx) {
  if (idx == null) return DEVICE_PROFILES[Math.floor(Math.random() * DEVICE_PROFILES.length)];
  return DEVICE_PROFILES[idx % DEVICE_PROFILES.length];
}

export function pickByBrand(brand) {
  const list = DEVICE_PROFILES.filter(p => p.brand.toLowerCase() === String(brand).toLowerCase());
  if (!list.length) return pickProfile();
  return list[Math.floor(Math.random() * list.length)];
}

/**
 * 从远程 JSON 列表补充指纹（运行时追加，不写回 devices.json）
 * 远程格式：数组，每项 {brand, model, android, chrome, width, height, dpr, ua}
 */
export async function fetchRemoteDevices(url, timeoutMs = 8000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ac.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const list = await r.json();
    if (!Array.isArray(list)) throw new Error('返回不是数组');
    let n = 0;
    for (const d of list) {
      if (!d || !d.ua) continue;
      DEVICE_PROFILES.push({
        brand: d.brand || 'unknown',
        model: d.model || 'unknown',
        android: String(d.android || '13'),
        chrome: String(d.chrome || '120'),
        width: d.width || 1080,
        height: d.height || 2400,
        dpr: d.dpr || 2.5,
        cores: d.cores || 8,
        memory: d.memory || 8,
        touch: 5,
        ua: d.ua,
        name: `${d.brand || 'unknown'} ${d.model || 'unknown'}`,
      });
      n++;
    }
    return n;
  } finally {
    clearTimeout(t);
  }
}
