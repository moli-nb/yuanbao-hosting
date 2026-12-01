// 轻量 HTTP 客户端（仅 https，支持跟随重定向）
import { request } from 'node:https';

/**
 * 发请求，返回 { status, headers, buf, final? }
 * @param {string} url
 * @param {object} opt { method, headers, body, follow }
 */
export function httpReq(url, opt = {}) {
  const { method = 'GET', headers = {}, body = null, follow = 0 } = opt;
  const u = new URL(url);
  return new Promise((resolve, reject) => {
    const h = { 'accept-encoding': 'identity', ...headers };
    let payload = null;
    if (body != null) {
      payload = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
      h['content-length'] = payload.length;
    }
    const r = request(
      { host: u.hostname, port: u.port || 443, path: u.pathname + u.search, method, headers: h, timeout: 60000 },
      res => {
        const chunks = [];
        res.on('data', d => chunks.push(d));
        res.on('end', async () => {
          const out = { status: res.statusCode, headers: res.headers, buf: Buffer.concat(chunks) };
          if (follow > 0 && [301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
            try {
              out.final = await httpReq(new URL(res.headers.location, url).href, { method: 'GET', follow: follow - 1 });
            } catch (e) { out.finalErr = e.message; }
          }
          resolve(out);
        });
      }
    );
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', reject);
    if (payload) r.write(payload);
    r.end();
  });
}
