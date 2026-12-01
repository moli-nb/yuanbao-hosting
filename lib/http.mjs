// HTTP 客户端 + multipart 解析
import { request } from 'node:https';

/** 发请求，返回 { status, headers, buf, final? } */
export function httpReq(url, o = {}) {
  const { method = 'GET', headers = {}, body = null, follow = 0 } = o;
  const u = new URL(url);
  return new Promise((resolve, reject) => {
    const h = { 'accept-encoding': 'identity', ...headers };
    let payload = null;
    if (body != null) {
      payload = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
      h['content-length'] = payload.length;
    }
    const r = request({ host: u.hostname, port: u.port || 443, path: u.pathname + u.search, method, headers: h, timeout: 60000 }, res => {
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
    });
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', reject);
    if (payload) r.write(payload);
    r.end();
  });
}

/** 解析 multipart/form-data（Buffer 版，不做 toString） */
export function parseMultipart(body, boundary) {
  const parts = [];
  const delim = Buffer.from('--' + boundary, 'latin1');
  const dcrlf = Buffer.from('\r\n\r\n', 'latin1');
  let pos = body.indexOf(delim);
  while (pos !== -1) {
    let start = pos + delim.length;
    if (body[start] === 0x2d && body[start + 1] === 0x2d) break;
    if (body[start] === 0x0d && body[start + 1] === 0x0a) start += 2;
    const next = body.indexOf(delim, start);
    if (next === -1) break;
    const end = next - 2;
    if (end > start) {
      const hEnd = body.indexOf(dcrlf, start);
      if (hEnd !== -1 && hEnd < end) {
        const hdrs = body.slice(start, hEnd).toString('latin1');
        parts.push({
          name: (hdrs.match(/name="([^"]*)"/) || [])[1] || null,
          filename: (hdrs.match(/filename="([^"]*)"/) || [])[1] || null,
          contentType: (hdrs.match(/Content-Type:\s*([^\r\n]*)/i) || [])[1]?.trim() || 'application/octet-stream',
          data: body.slice(hEnd + 4, end),
        });
      }
    }
    pos = next;
  }
  return parts;
}
