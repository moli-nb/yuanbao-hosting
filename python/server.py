#!/usr/bin/env python3
"""元宝文件床 —— Python 版
依赖：Python 3.8+，requests
部署：pip install requests && python3 server.py

账号池由 Node 版生成后复制到 data/pool.json
"""
import json
import os
import random
import re
import secrets
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse

import requests

HOST = 'https://yuanbao.tencent.com'
DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
CFG = {'port': 8787, 'host': '0.0.0.0', 'baseUrl': '', 'minPool': 3, 'maxSizeMB': 50}

os.makedirs(DIR, exist_ok=True)


def jload(name, default=None):
    p = os.path.join(DIR, name)
    if not os.path.exists(p):
        return default if default is not None else {}
    try:
        with open(p, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return default if default is not None else {}


def jsave(name, data):
    with open(os.path.join(DIR, name), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def devices():
    for p in (os.path.join(DIR, '..', 'devices.json'), os.path.join(DIR, 'devices.json')):
        if os.path.exists(p):
            try:
                with open(p, 'r', encoding='utf-8') as f:
                    d = json.load(f)
                if isinstance(d, list) and d:
                    return d
            except Exception:
                pass
    return [{'ua': 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131.0.6778.135 Mobile Safari/537.36'}]


def pick_acc():
    pool = jload('pool.json', [])
    now = int(time.time())
    ok = [a for a in pool if a.get('expireAt', 0) > now + 300]
    if not ok:
        raise RuntimeError('号池为空或全过期，请先用 Node 版建号')
    a = random.choice(ok)
    for x in pool:
        if x['name'] == a['name']:
            x['used'] = x.get('used', 0) + 1
    jsave('pool.json', pool)
    return a


def find_acc(name):
    for a in jload('pool.json', []):
        if a.get('name') == name:
            return a
    return None


def acc_headers(acc):
    ua = acc.get('ua') or devices()[0]['ua']
    ck = f"_qimei_uuid42={acc['qimei']}; hy_user={acc['userId']}; hy_token={acc['token']}; hy_source=web"
    return {
        'user-agent': ua, 'origin': HOST, 'referer': HOST + '/',
        'accept': 'application/json, text/plain, */*', 'x-requested-with': 'XMLHttpRequest',
        'x-device-id': acc['qimei'], 'x-hy93': acc['qimei'],
        'x-instance-id': '5', 'x-platform': 'Android', 'x-source': 'web',
        'x-webversion': '2.95.1', 'cookie': ck,
    }


def upload_file(acc, name, mime, data):
    r = requests.post(
        HOST + '/api/resource/genUploadInfo',
        headers={**acc_headers(acc), 'content-type': 'application/json'},
        json={'fileName': name, 'docFrom': 'localDoc', 'docOpenId': '', 'needAuth': True},
        timeout=60,
    )
    if r.status_code != 200:
        raise RuntimeError(f'genUploadInfo {r.status_code}')
    info = r.json()
    if not info.get('cosURL'):
        raise RuntimeError('无 cosURL')
    p = requests.put(
        info['cosURL'],
        headers={'Authorization': info['putAuthorization'], 'content-type': mime},
        data=data, timeout=60,
    )
    if p.status_code != 200:
        raise RuntimeError(f'PUT {p.status_code}')
    return info


def fetch_file(acc, meta):
    if meta.get('getAuthorization'):
        r = requests.get(meta['cosURL'], headers={'Authorization': meta['getAuthorization']}, timeout=60)
        if r.status_code == 200:
            return r.content
    if acc:
        ck = f"_qimei_uuid42={acc['qimei']}; hy_user={acc['userId']}; hy_token={acc['token']}; hy_source=web"
        r = requests.get(meta['resourceUrl'], headers={'cookie': ck, 'accept': '*/*'}, timeout=60, allow_redirects=True)
        if r.status_code == 200:
            return r.content
    raise RuntimeError('文件不可用')


def parse_multipart(body, boundary):
    delim = b'--' + boundary.encode('latin1')
    parts = []
    pos = body.find(delim)
    while pos != -1:
        start = pos + len(delim)
        if body[start:start + 2] == b'--':
            break
        if body[start:start + 2] == b'\r\n':
            start += 2
        nxt = body.find(delim, start)
        if nxt == -1:
            break
        end = nxt - 2
        if end > start:
            h_end = body.find(b'\r\n\r\n', start)
            if h_end != -1 and h_end < end:
                h = body[start:h_end].decode('latin1')
                nm = re.search(r'name="([^"]*)"', h)
                fn = re.search(r'filename="([^"]*)"', h)
                ct = re.search(r'Content-Type:\s*([^\r\n]*)', h, re.I)
                parts.append({
                    'filename': fn.group(1) if fn else None,
                    'contentType': ct.group(1).strip() if ct else 'application/octet-stream',
                    'data': body[h_end + 4:end],
                })
        pos = nxt
    return parts


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        path = urlparse(self.path).path
        try:
            if path == '/health':
                now = int(time.time())
                pool = jload('pool.json', [])
                return self._json(200, {'ok': True, 'pool': sum(1 for a in pool if a.get('expireAt', 0) > now + 300)})

            if path == '/accounts':
                now = int(time.time())
                pool = jload('pool.json', [])
                return self._json(200, {
                    'total': len(pool),
                    'valid': sum(1 for a in pool if a.get('expireAt', 0) > now + 300),
                    'accounts': [{'name': a.get('name'), 'userId': a.get('userId'),
                                  'daysLeft': int(round((a.get('expireAt', 0) - now) / 86400))} for a in pool],
                })

            if path.startswith('/f/'):
                meta = jload('files.json', {'files': {}}).get('files', {}).get(path[3:])
                if not meta:
                    return self._json(404, {'ok': False, 'error': 'not found'})
                content = fetch_file(find_acc(meta.get('account')), meta)
                self.send_response(200)
                self.send_header('Content-Type', meta.get('contentType') or 'application/octet-stream')
                self.send_header('Content-Length', str(len(content)))
                self.send_header('Cache-Control', 'public, max-age=3600')
                self.end_headers()
                self.wfile.write(content)
                return

            if path.startswith('/info/'):
                meta = jload('files.json', {'files': {}}).get('files', {}).get(path[6:])
                if not meta:
                    return self._json(404, {'ok': False, 'error': 'not found'})
                return self._json(200, meta)

            self._json(404, {'ok': False, 'error': 'POST /upload | GET /f/<id>'})
        except Exception as e:
            self._json(500, {'ok': False, 'error': str(e)})

    def do_POST(self):
        if urlparse(self.path).path != '/upload':
            return self._json(404, {'ok': False, 'error': 'not found'})
        try:
            m = re.search(r'boundary=([^;]+)', self.headers.get('Content-Type', ''))
            if not m:
                return self._json(400, {'ok': False, 'error': '需要 multipart/form-data'})
            boundary = m.group(1).strip('"')
            limit = CFG['maxSizeMB'] * 1024 * 1024
            chunks, total = [], 0
            while True:
                c = self.rfile.read(65536)
                if not c:
                    break
                total += len(c)
                if total > limit:
                    return self._json(413, {'ok': False, 'error': f'超过 {CFG["maxSizeMB"]}MB 限制'})
                chunks.append(c)
            parts = parse_multipart(b''.join(chunks), boundary)
            f = next((p for p in parts if p['filename']), None)
            if not f:
                return self._json(400, {'ok': False, 'error': '没有文件字段'})

            name = os.path.basename(f['filename'])
            acc = pick_acc()
            info = upload_file(acc, name, f['contentType'], f['data'])

            db = jload('files.json', {'files': {}})
            fid = secrets.token_hex(8)
            db.setdefault('files', {})[fid] = {
                'id': fid, 'fileName': name, 'contentType': f['contentType'], 'size': len(f['data']),
                'cosURL': info['cosURL'], 'resourceUrl': info['resourceUrl'],
                'resourceID': info['resourceID'], 'getAuthorization': info['getAuthorization'],
                'account': acc['name'], 'createdAt': int(time.time()),
            }
            jsave('files.json', db)

            base = CFG['baseUrl'] or f"http://{self.headers.get('Host', 'localhost')}"
            return self._json(200, {'ok': True, 'id': fid, 'url': f"{base.rstrip('/')}/f/{fid}", 'size': len(f['data'])})
        except Exception as e:
            return self._json(500, {'ok': False, 'error': str(e)})


if __name__ == '__main__':
    now = int(time.time())
    pool = jload('pool.json', [])
    valid = sum(1 for a in pool if a.get('expireAt', 0) > now + 300)
    print(f'元宝文件床启动 http://{CFG["host"]}:{CFG["port"]}')
    print(f'号池: {len(pool)} 个 / 可用 {valid}')
    HTTPServer((CFG['host'], CFG['port']), Handler).serve_forever()
