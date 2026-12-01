// 元宝 API：建号 / 上传 / 取回
import { createQimei, teHeaders } from './qimei2.mjs';
import { httpReq } from './http.mjs';
import { DEVICE_PROFILES } from './devices.mjs';

const HOST = 'https://yuanbao.tencent.com';
const AGENT_ID = 'naQivTmsDa';

/** 匿名建号 */
export async function signupAnon(profileIndex) {
  const env = createQimei({ storage: {}, profileIndex });
  const te = teHeaders(env);
  const p = env.sb.__profile;
  const st = env.store;

  const r = await httpReq(`${HOST}/api/anon/login`, {
    method: 'POST',
    headers: {
      'user-agent': p.ua,
      'origin': HOST,
      'referer': `${HOST}/chat/${AGENT_ID}`,
      'x-source': 'web',
      'x-device-id': te.h38,
      'x-hy93': te.h38,
      'x-uskey': te.uskey,
      'x-bus-params-md5': te.busParamsMd5,
      'x-timestamp': String(te.timestamp),
      'cookie': `_qimei_uuid42=${st._qimei_uuid42}; _qimei_i_3=${st._qimei_i_3}`,
      'content-type': 'application/json',
    },
    body: { device_type: 6 },
  });

  let userId = '', token = '';
  for (const sc of (r.headers['set-cookie'] || [])) {
    const kv = sc.split(';')[0];
    if (kv.startsWith('hy_user=') && kv.length > 9) userId = kv.slice(8);
    if (kv.startsWith('hy_token=') && kv.length > 10) token = kv.slice(9);
  }
  if (!token) throw new Error(`建号失败 status=${r.status} rsp=${r.headers['rsp-code']}`);

  let expireAt = 0;
  try { const j = JSON.parse(r.buf.toString()); if (j.expireAt) expireAt = j.expireAt; } catch {}

  return {
    name: 'a_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    qimei: st._qimei_uuid42,
    i3: st._qimei_i_3 || '',
    userId, token, expireAt,
    profile: p.name,
    ua: p.ua,
    android: p.android,
    createdAt: Date.now(),
    used: 0, failCount: 0,
  };
}

function apiHeaders(acc) {
  return {
    'user-agent': acc.ua || DEVICE_PROFILES[0].ua,
    'origin': HOST,
    'referer': `${HOST}/`,
    'accept': 'application/json, text/plain, */*',
    'x-requested-with': 'XMLHttpRequest',
    'x-device-id': acc.qimei,
    'x-hy93': acc.qimei,
    'x-instance-id': '5',
    'x-platform': 'Android',
    'x-source': 'web',
    'x-webversion': '2.95.1',
    'cookie': `_qimei_uuid42=${acc.qimei}; hy_user=${acc.userId}; hy_token=${acc.token}; hy_source=web`,
  };
}

/** 完整上传流程 */
export async function upload(acc, fileName, contentType, buffer) {
  const g = await httpReq(`${HOST}/api/resource/genUploadInfo`, {
    method: 'POST',
    headers: { ...apiHeaders(acc), 'content-type': 'application/json' },
    body: { fileName, docFrom: 'localDoc', docOpenId: '', needAuth: true },
  });
  if (g.status !== 200) throw new Error(`genUploadInfo ${g.status}: ${g.buf.toString().slice(0, 120)}`);
  const info = JSON.parse(g.buf.toString());
  if (!info.cosURL) throw new Error('genUploadInfo 未返回 cosURL');

  const p = await httpReq(info.cosURL, {
    method: 'PUT',
    headers: { 'Authorization': info.putAuthorization, 'content-type': contentType },
    body: buffer,
  });
  if (p.status !== 200) throw new Error(`PUT ${p.status}`);

  return {
    cosURL: info.cosURL, resourceUrl: info.resourceUrl,
    resourceID: info.resourceID, getAuthorization: info.getAuthorization,
  };
}

/** 取文件：先签名直取，失败走 cookie 回源 */
export async function fetchFile(acc, meta) {
  if (meta.getAuthorization && meta.cosURL) {
    const r = await httpReq(meta.cosURL, { headers: { 'Authorization': meta.getAuthorization } });
    if (r.status === 200) return r;
  }
  if (meta.resourceUrl && acc) {
    const r = await httpReq(meta.resourceUrl, {
      headers: {
        'cookie': `_qimei_uuid42=${acc.qimei}; hy_user=${acc.userId}; hy_token=${acc.token}; hy_source=web`,
        'accept': '*/*',
      },
      follow: 3,
    });
    if (r.final && r.final.status === 200) return r.final;
    if (r.status === 200) return r;
  }
  throw new Error('文件不可用');
}
