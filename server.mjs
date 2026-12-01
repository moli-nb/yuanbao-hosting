// 元宝文件床 / 图床
// 每个上传随机取号；号失效自动建新号；池不足后台补充
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { extname, basename } from 'node:path';
import { pickAccount, createAccount, listPool, getAccount, markFail, startMaintainer } from './lib/pool.mjs';
import { upload, fetchFile } from './lib/yuanbao.mjs';

const ROOT = new URL('.', import.meta.url).pathname;
const cfg = JSON.parse(readFileSync(ROOT + 'config.json', 'utf8'));

const DATA_DIR = ROOT + 'data';
const DB_PATH = DATA_DIR + '/files.json';
if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
let db = existsSync(DB_PATH) ? JSON.parse(readFileSync(DB_PATH, 'utf8')) : { files: {} };
const saveDb = () => writeFileSync(DB_PATH, JSON.stringify(db, null, 2));

const MIN_POOL = cfg.minPool || 3;
const MAX_SIZE = (cfg.maxSizeMB || 50) * 1024 * 1024;

// ---- multipart 解析 ----
function parseMultipart(buf, boundary) {
  const parts = [];
  const b = '--' + boundary;
  const body = buf.toString('latin1');
  const idxs = [];
  let p = body.indexOf(b);
  while (p !== -1) { idxs.push(p); p = body.indexOf(b, p + b.length); }
  for (let i = 0; i < idxs.length - 1; i++) {
    const start = idxs[i] + b.length + 2, end = idxs[i + 1] - 2;
    if (end <= start) continue;
    const raw = body.slice(start, end);
    const hEnd = raw.indexOf('\r\n\r\n');
    if (hEnd === -1) continue;
    const hdrs = raw.slice(0, hEnd), content = raw.slice(hEnd + 4);
    parts.push({
      name: (hdrs.match(/name="([^"]*)"/) || [])[1] || null,
      filename: (hdrs.match(/filename="([^"]*)"/) || [])[1] || null,
      contentType: (hdrs.match(/Content-Type:\s*([^\r\n]*)/i) || [])[1]?.trim() || 'application/octet-stream',
      data: Buffer.from(content, 'latin1'),
    });
  }
  return parts;
}

const MIME_EXT = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp',
  'image/svg+xml': '.svg', 'text/plain': '.txt', 'application/json': '.json',
  'application/pdf': '.pdf', 'application/zip': '.zip',
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  const json = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };

  try {
    if (path === '/health') return json(200, { ok: true, files: Object.keys(db.files).length, pool: listPool().valid });

    if (path === '/accounts') return json(200, listPool());

    if (path === '/signup' && req.method === 'POST') {
      const a = await createAccount();
      return json(200, { ok: true, name: a.name, userId: a.userId });
    }

    if (path === '/upload' && req.method === 'POST') {
      const ct = req.headers['content-type'] || '';
      const m = ct.match(/boundary=([^;]+)/);
      if (!m) return json(400, { ok: false, error: '需要 multipart/form-data' });

      const chunks = [];
      let total = 0, aborted = false;
      req.on('data', c => {
        if (aborted) return;
        total += c.length;
        if (total > MAX_SIZE) {
          aborted = true;
          res.writeHead(413, { 'content-type': 'application/json; charset=utf-8', 'connection': 'close' });
          res.end(JSON.stringify({ ok: false, error: `超过 ${cfg.maxSizeMB || 50}MB 限制` }));
          req.pause();
          return;
        }
        chunks.push(c);
      });
      req.on('end', async () => {
        if (aborted) return;
        try {
          const parts = parseMultipart(Buffer.concat(chunks), m[1]);
          const file = parts.find(x => x.filename);
          if (!file) return json(400, { ok: false, error: '没有文件字段' });
          const ext = extname(file.filename) || MIME_EXT[file.contentType] || '';
          const fileName = basename(file.filename) || ('file' + ext);

          let acc = await pickAccount();
          let up;
          try {
            up = await upload(acc, fileName, file.contentType, file.data);
          } catch (e) {
            markFail(acc.name);
            acc = await createAccount();
            up = await upload(acc, fileName, file.contentType, file.data);
          }

          const id = randomBytes(8).toString('hex');
          db.files[id] = {
            id, fileName, contentType: file.contentType, size: file.data.length,
            cosURL: up.cosURL, resourceUrl: up.resourceUrl, resourceID: up.resourceID,
            getAuthorization: up.getAuthorization, gotAuthAt: Date.now(),
            account: acc.name, userId: acc.userId, createdAt: Date.now(),
          };
          saveDb();

          if (listPool().valid < MIN_POOL) setImmediate(() => createAccount().catch(() => {}));

          return json(200, { ok: true, id, url: `${cfg.baseUrl}/f/${id}`, size: file.data.length });
        } catch (e) {
          return json(500, { ok: false, error: e.message });
        }
      });
      return;
    }

    if (path.startsWith('/f/')) {
      const id = path.slice(3);
      const meta = db.files[id];
      if (!meta) return json(404, { ok: false, error: 'not found' });
      const acc = getAccount(meta.account);
      const r = await fetchFile(acc, meta);
      res.writeHead(200, {
        'content-type': meta.contentType || r.headers['content-type'] || 'application/octet-stream',
        'content-length': r.buf.length,
        'cache-control': 'public, max-age=3600',
        'content-disposition': `inline; filename="${encodeURIComponent(meta.fileName)}"`,
      });
      res.end(r.buf);
      return;
    }

    if (path.startsWith('/info/')) {
      const id = path.slice(6);
      const meta = db.files[id];
      if (!meta) return json(404, { ok: false, error: 'not found' });
      return json(200, meta);
    }

    json(404, { ok: false, error: 'POST /upload 上传 | GET /f/<id> 取文件 | POST /signup 建号 | GET /accounts 池' });
  } catch (e) {
    json(500, { ok: false, error: e.message });
  }
});

server.listen(cfg.port, cfg.host, () => {
  const p = listPool();
  console.log(`元宝文件床启动 http://${cfg.host}:${cfg.port}`);
  console.log(`号池: ${p.total} 个 / 可用 ${p.valid} | 最少保持 ${MIN_POOL}`);
  startMaintainer(MIN_POOL, cfg.maintainIntervalMs || 30 * 60 * 1000);
});
