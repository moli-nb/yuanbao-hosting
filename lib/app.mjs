// 共享 HTTP 服务逻辑 —— server.mjs 与 web/server.mjs 共用
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { extname, basename, join, normalize } from 'node:path';
import { pickAccount, createAccount, listPool, getAccount, markFail, startMaintainer } from './pool.mjs';
import { upload, fetchFile } from './yuanbao.mjs';
import { parseMultipart } from './http.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};

const FILE_EXT = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp',
  'image/svg+xml': '.svg', 'text/plain': '.txt', 'application/json': '.json',
  'application/pdf': '.pdf', 'application/zip': '.zip',
};

/**
 * 启动服务
 * @param {object} opt { port, host, baseUrl, minPool, maxSizeMB, dataDir, publicDir }
 */
export function start(opt) {
  const { port, host, baseUrl = '', minPool = 3, maxSizeMB = 50, dataDir, publicDir } = opt;

  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
  const DB_PATH = dataDir + '/files.json';
  let db = existsSync(DB_PATH) ? JSON.parse(readFileSync(DB_PATH, 'utf8')) : { files: {} };
  const saveDb = () => writeFileSync(DB_PATH, JSON.stringify(db, null, 2));

  const MAX = maxSizeMB * 1024 * 1024;

  const serveStatic = (res, rel) => {
    const safe = normalize(rel).replace(/^[/\\]+/, '');
    if (safe.includes('..')) { res.writeHead(403); return res.end('forbidden'); }
    const full = join(publicDir, safe);
    if (!existsSync(full) || !statSync(full).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('not found');
    }
    const ext = extname(full).toLowerCase();
    const body = readFileSync(full);
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'content-length': body.length,
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(body);
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    const json = (code, obj) => {
      res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(obj));
    };

    try {
      if (path === '/health') {
        return json(200, { ok: true, files: Object.keys(db.files).length, pool: listPool().valid });
      }

      if (path === '/accounts') return json(200, listPool());

      if (path === '/signup' && req.method === 'POST') {
        const a = await createAccount();
        return json(200, { ok: true, name: a.name, userId: a.userId });
      }

      if (path === '/upload' && req.method === 'POST') {
        const m = (req.headers['content-type'] || '').match(/boundary=([^;]+)/);
        if (!m) return json(400, { ok: false, error: '需要 multipart/form-data' });

        const chunks = [];
        let total = 0, aborted = false;
        req.on('data', c => {
          if (aborted) return;
          total += c.length;
          if (total > MAX) {
            aborted = true;
            res.writeHead(413, { 'content-type': 'application/json; charset=utf-8', 'connection': 'close' });
            res.end(JSON.stringify({ ok: false, error: `超过 ${maxSizeMB}MB 限制` }));
            req.pause();
            return;
          }
          chunks.push(c);
        });
        req.on('end', async () => {
          if (aborted) return;
          try {
            const body = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, total);
            chunks.length = 0;
            const parts = parseMultipart(body, m[1]);
            const file = parts.find(x => x.filename);
            if (!file) return json(400, { ok: false, error: '没有文件字段' });

            const ext = extname(file.filename) || FILE_EXT[file.contentType] || '';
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

            if (listPool().valid < minPool) setImmediate(() => createAccount().catch(() => {}));

            const base = baseUrl || `http://${req.headers.host || 'localhost'}`;
            return json(200, {
              ok: true, id,
              url: `${base.replace(/\/$/, '')}/f/${id}`,
              size: file.data.length,
            });
          } catch (e) {
            return json(500, { ok: false, error: e.message });
          }
        });
        return;
      }

      if (path.startsWith('/f/')) {
        const meta = db.files[path.slice(3)];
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
        const meta = db.files[path.slice(6)];
        if (!meta) return json(404, { ok: false, error: 'not found' });
        return json(200, meta);
      }

      if (req.method === 'GET' && publicDir) {
        return serveStatic(res, path === '/' ? 'index.html' : path.slice(1));
      }

      json(404, { ok: false, error: 'not found' });
    } catch (e) {
      json(500, { ok: false, error: e.message });
    }
  });

  server.listen(port, host, () => {
    const p = listPool();
    console.log(`元宝文件床启动 http://${host}:${port}`);
    console.log(`号池: ${p.total} 个 / 可用 ${p.valid} | 最少保持 ${minPool}`);
    startMaintainer(minPool, 30 * 60 * 1000);
  });
}
