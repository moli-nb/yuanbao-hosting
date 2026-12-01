// ==UserScript==
// @name         元宝文件床
// @namespace    https://github.com/moli-nb/yuanbao-hosting
// @version      1.0.0
// @description  在元宝网页上传文件/图片，自动读取 cookie
// @author       moli-nb
// @match        https://yuanbao.tencent.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @connect      yuanbao.tencent.com
// @connect      userassets-up.yuanbao.tencent.com
// @connect      hunyuan-prod-1258344703.cos.ap-guangzhou.myqcloud.com
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const NEEDED = ['_qimei_uuid42', 'hy_user', 'hy_token'];

  const CSS = `
  #yb-fab{position:fixed;right:16px;bottom:96px;z-index:2147483000;width:52px;height:52px;border-radius:50%;background:#6750a4;color:#fff;border:none;box-shadow:0 4px 12px rgba(0,0,0,.28);cursor:grab;display:flex;align-items:center;justify-content:center;font-size:22px;user-select:none;touch-action:none;transition:transform .18s,box-shadow .18s}
  #yb-fab:hover{transform:scale(1.06);box-shadow:0 6px 18px rgba(0,0,0,.34)}
  #yb-fab:active{cursor:grabbing}
  #yb-panel{position:fixed;right:16px;bottom:160px;z-index:2147483001;width:340px;max-height:72vh;overflow:hidden;background:#fef7ff;color:#1d1b20;border-radius:20px;box-shadow:0 8px 28px rgba(0,0,0,.24);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans SC",sans-serif;font-size:14px;display:flex;flex-direction:column;transform-origin:bottom right;transition:transform .22s cubic-bezier(.2,0,0,1),opacity .18s}
  #yb-panel.yb-hidden{transform:scale(.88) translateY(12px);opacity:0;pointer-events:none}
  #yb-head{display:flex;align-items:center;gap:8px;padding:14px 16px;cursor:grab;user-select:none;touch-action:none;border-bottom:1px solid #e7e0eb;flex-shrink:0}
  #yb-head:active{cursor:grabbing}
  #yb-title{font-weight:600;font-size:15px;flex:1}
  #yb-close{border:none;background:transparent;cursor:pointer;width:28px;height:28px;border-radius:50%;font-size:18px;color:#49454f;display:flex;align-items:center;justify-content:center}
  #yb-close:hover{background:#ece6f0}
  #yb-body{padding:14px 16px 16px;overflow-y:auto}
  .yb-status{font-size:12px;font-family:ui-monospace,monospace;padding:9px 11px;border-radius:8px;margin-bottom:12px;background:#ece6f0;color:#49454f;white-space:pre-line;word-break:break-all;line-height:1.6}
  .yb-status.ok{background:#e8f5e9;color:#2e7d32}
  .yb-status.err{background:#ffebee;color:#b3261e}
  .yb-label{font-size:12px;color:#49454f;margin:10px 0 6px}
  .yb-input,.yb-textarea{width:100%;box-sizing:border-box;border:1px solid #79747e;border-radius:8px;padding:9px 11px;font-size:12px;font-family:ui-monospace,monospace;background:#fff;color:#1d1b20}
  .yb-textarea{min-height:64px;resize:vertical}
  .yb-drop{border:2px dashed #79747e;border-radius:12px;padding:22px 12px;text-align:center;cursor:pointer;background:#ece6f0;transition:background .18s,border-color .18s;font-size:13px;color:#49454f;margin-top:10px}
  .yb-drop:hover,.yb-drop.over{background:#eaddff;border-color:#6750a4}
  .yb-btn{width:100%;border:none;border-radius:20px;padding:11px;font-size:14px;font-weight:500;background:#6750a4;color:#fff;cursor:pointer;margin-top:12px}
  .yb-btn:disabled{opacity:.5;cursor:not-allowed}
  .yb-btn.tonal{background:#eaddff;color:#6750a4;margin-top:8px}
  .yb-bar{height:6px;background:#ece6f0;border-radius:3px;overflow:hidden;margin-top:10px;display:none}
  .yb-bar.on{display:block}
  .yb-bar>i{display:block;height:100%;width:0;background:#6750a4;transition:width .2s}
  .yb-result{display:none;margin-top:12px}
  .yb-result.on{display:block}
  .yb-row{display:flex;gap:6px;margin-bottom:8px}
  .yb-row input{flex:1;min-width:0}
  .yb-row .yb-btn{width:auto;padding:9px 14px;margin:0;font-size:13px}
  .yb-log{background:#1d1b20;color:#cfcbd4;border-radius:8px;padding:10px;font-size:11px;font-family:ui-monospace,monospace;max-height:120px;overflow-y:auto;margin-top:10px;white-space:pre-wrap;word-break:break-all;display:none}
  .yb-log.on{display:block}
  .yb-log .ok{color:#8bd450}
  .yb-log .err{color:#ff8a80}
  `;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  function parseCookie(str) {
    const out = {};
    String(str || '').split(/[;\n\r]/).forEach(p => {
      const t = p.trim();
      if (!t) return;
      const i = t.indexOf('=');
      if (i > 0) out[t.slice(0, i).trim()] = t.slice(i + 1).trim();
    });
    return out;
  }

  function readVisibleCookies() {
    return parseCookie(document.cookie);
  }

  const style = el('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const fab = el('button', null, '📁');
  fab.id = 'yb-fab';
  fab.title = '元宝文件床';
  document.body.appendChild(fab);

  const panel = el('div');
  panel.id = 'yb-panel';
  panel.className = 'yb-hidden';
  document.body.appendChild(panel);

  const head = el('div');
  head.id = 'yb-head';
  const title = el('span', null, '元宝文件床');
  title.id = 'yb-title';
  const closeBtn = el('button', null, '✕');
  closeBtn.id = 'yb-close';
  head.append(title, closeBtn);
  panel.appendChild(head);

  const body = el('div');
  body.id = 'yb-body';
  panel.appendChild(body);

  const status = el('div', 'yb-status', '检测中…');
  body.appendChild(status);

  const tokenWrap = el('div');
  tokenWrap.style.display = 'none';
  const tokenLabel = el('div', 'yb-label', 'hy_token（HttpOnly，需手动粘贴）');
  const tokenInput = el('textarea', 'yb-textarea');
  tokenInput.placeholder = '从抓包或开发者工具 Application → Cookies 复制 hy_token 的值';
  tokenWrap.append(tokenLabel, tokenInput);
  body.appendChild(tokenWrap);

  const drop = el('div', 'yb-drop', '点击选择 或 拖拽文件');
  body.appendChild(drop);
  const fileInput = el('input');
  fileInput.type = 'file';
  fileInput.style.display = 'none';
  body.appendChild(fileInput);

  const bar = el('div', 'yb-bar');
  const barInner = el('i');
  bar.appendChild(barInner);
  body.appendChild(bar);

  const uploadBtn = el('button', 'yb-btn', '开始上传');
  uploadBtn.disabled = true;
  body.appendChild(uploadBtn);

  const result = el('div', 'yb-result');
  const resRow = el('div', 'yb-row');
  const resInput = el('input', 'yb-input');
  resInput.readOnly = true;
  const resCopy = el('button', 'yb-btn tonal', '复制');
  resRow.append(resInput, resCopy);
  result.appendChild(resRow);
  body.appendChild(result);

  const logBox = el('div', 'yb-log');
  body.appendChild(logBox);

  function log(msg, type = '') {
    logBox.classList.add('on');
    const line = el('div', type, `[${new Date().toLocaleTimeString()}] ${msg}`);
    logBox.appendChild(line);
    logBox.scrollTop = logBox.scrollHeight;
  }

  let selectedFile = null;
  let manualToken = GM_getValue('yb_token', '') || '';
  if (manualToken) tokenInput.value = manualToken;

  function currentCookies() {
    const ck = readVisibleCookies();
    if (manualToken) ck.hy_token = manualToken;
    return ck;
  }

  function refresh() {
    const ck = currentCookies();
    const missing = NEEDED.filter(k => !ck[k]);
    const qimei = ck._qimei_uuid42 || '';

    if (!ck._qimei_uuid42 && !ck.hy_user) {
      status.className = 'yb-status err';
      status.textContent = '未检测到登录态，请先登录元宝';
      tokenWrap.style.display = 'none';
    } else if (missing.includes('hy_token')) {
      status.className = 'yb-status err';
      status.textContent = `已识别设备 ${qimei.slice(0, 20)}…\n缺少 hy_token，请手动粘贴`;
      tokenWrap.style.display = 'block';
    } else if (missing.length) {
      status.className = 'yb-status err';
      status.textContent = '缺少：' + missing.join('、');
      tokenWrap.style.display = 'none';
    } else {
      status.className = 'yb-status ok';
      status.textContent = `设备  ${qimei}\n用户  ${ck.hy_user}\ntoken ${ck.hy_token.length} 字符`;
      tokenWrap.style.display = 'none';
    }

    uploadBtn.disabled = missing.length > 0 || !selectedFile;
  }

  tokenInput.addEventListener('input', () => {
    manualToken = tokenInput.value.trim();
    GM_setValue('yb_token', manualToken);
    refresh();
  });

  drop.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', e => {
    setFile(e.target.files[0]);
    e.target.value = '';
  });
  ['dragenter', 'dragover'].forEach(ev =>
    drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); })
  );
  ['dragleave', 'drop'].forEach(ev =>
    drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); })
  );
  drop.addEventListener('drop', e => setFile(e.dataTransfer.files[0]));

  function setFile(f) {
    selectedFile = f;
    if (f) drop.textContent = `📎 ${f.name} (${(f.size / 1024).toFixed(1)} KB)`;
    refresh();
  }

  // genUploadInfo 实测不需要 uskey，只要 cookie + 基础头
  function ybHeaders(ck, extra) {
    return Object.assign({
      'content-type': 'application/json',
      'origin': 'https://yuanbao.tencent.com',
      'referer': 'https://yuanbao.tencent.com/',
      'accept': 'application/json, text/plain, */*',
      'x-requested-with': 'XMLHttpRequest',
      'x-device-id': ck._qimei_uuid42,
      'x-hy93': ck._qimei_uuid42,
      'x-instance-id': '5',
      'x-platform': 'Android',
      'x-source': 'web',
      'x-webversion': '2.95.1',
      'cookie': `_qimei_uuid42=${ck._qimei_uuid42}; hy_user=${ck.hy_user}; hy_token=${ck.hy_token}; hy_source=web`,
    }, extra);
  }

  function gmFetch(opt) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: opt.method,
        url: opt.url,
        headers: opt.headers,
        data: opt.data,
        timeout: 120000,
        onload: r => resolve(r),
        onerror: () => reject(new Error('网络请求失败（可能是跨域或未授权）')),
        ontimeout: () => reject(new Error('请求超时')),
      });
    });
  }

  uploadBtn.addEventListener('click', async () => {
    if (!selectedFile) return log('请先选择文件', 'err');
    const ck = currentCookies();
    if (!ck._qimei_uuid42) return log('缺少 _qimei_uuid42', 'err');

    uploadBtn.disabled = true;
    logBox.innerHTML = '';
    bar.classList.add('on');
    barInner.style.width = '0%';
    result.classList.remove('on');

    try {
      log('申请上传信息…');
      const r1 = await gmFetch({
        method: 'POST',
        url: 'https://yuanbao.tencent.com/api/resource/genUploadInfo',
        headers: ybHeaders(ck),
        data: JSON.stringify({
          fileName: selectedFile.name,
          docFrom: 'localDoc',
          docOpenId: '',
          needAuth: true,
        }),
      });

      if (r1.status !== 200) {
        log(`genUploadInfo 失败 HTTP ${r1.status}`, 'err');
        log(String(r1.responseText).slice(0, 200), 'err');
        return;
      }

      const info = JSON.parse(r1.responseText);
      if (!info.cosURL) {
        log('未返回 cosURL', 'err');
        return;
      }
      log('已获取 cosURL', 'ok');
      barInner.style.width = '40%';

      log('上传到 COS…');
      const r2 = await gmFetch({
        method: 'PUT',
        url: info.cosURL,
        headers: {
          'Authorization': info.putAuthorization,
          'content-type': selectedFile.type || 'application/octet-stream',
        },
        data: selectedFile,
      });

      if (r2.status !== 200) {
        log(`PUT 失败 HTTP ${r2.status}`, 'err');
        return;
      }
      barInner.style.width = '100%';
      log('上传成功', 'ok');

      result.classList.add('on');
      resInput.value = info.resourceUrl;
      setTimeout(() => bar.classList.remove('on'), 600);
    } catch (e) {
      log('异常: ' + e.message, 'err');
    } finally {
      uploadBtn.disabled = false;
      refresh();
    }
  });

  resCopy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(resInput.value);
      resCopy.textContent = '已复制';
      setTimeout(() => resCopy.textContent = '复制', 1200);
    } catch {
      resInput.select();
      document.execCommand('copy');
      resCopy.textContent = '已复制';
      setTimeout(() => resCopy.textContent = '复制', 1200);
    }
  });

  let open = false;
  function setOpen(v) {
    open = v;
    panel.classList.toggle('yb-hidden', !open);
  }
  fab.addEventListener('click', () => {
    if (fab._moved) { fab._moved = false; return; }
    setOpen(!open);
  });
  closeBtn.addEventListener('click', () => setOpen(false));

  function makeDraggable(handle, target, saveKey) {
    let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false;

    const onDown = e => {
      if (e.target.closest('#yb-close')) return;
      dragging = true;
      const p = e.touches ? e.touches[0] : e;
      sx = p.clientX; sy = p.clientY;
      const rect = target.getBoundingClientRect();
      ox = rect.left; oy = rect.top;
      handle._moved = false;
      target.style.transition = 'none';
      e.preventDefault();
    };

    const onMove = e => {
      if (!dragging) return;
      const p = e.touches ? e.touches[0] : e;
      const dx = p.clientX - sx, dy = p.clientY - sy;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) handle._moved = true;

      let nx = ox + dx, ny = oy + dy;
      nx = Math.max(4, Math.min(window.innerWidth - target.offsetWidth - 4, nx));
      ny = Math.max(4, Math.min(window.innerHeight - target.offsetHeight - 4, ny));

      target.style.left = nx + 'px';
      target.style.top = ny + 'px';
      target.style.right = 'auto';
      target.style.bottom = 'auto';
    };

    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      target.style.transition = '';
      if (handle._moved) {
        GM_setValue(saveKey, JSON.stringify({
          left: target.style.left,
          top: target.style.top,
        }));
      }
    };

    handle.addEventListener('mousedown', onDown);
    handle.addEventListener('touchstart', onDown, { passive: false });
    document.addEventListener('mousemove', onMove);
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('mouseup', onUp);
    document.addEventListener('touchend', onUp);

    try {
      const saved = JSON.parse(GM_getValue(saveKey, 'null'));
      if (saved && saved.left && saved.top) {
        target.style.left = saved.left;
        target.style.top = saved.top;
        target.style.right = 'auto';
        target.style.bottom = 'auto';
      }
    } catch {}
  }

  makeDraggable(fab, fab, 'yb_fab_pos');
  makeDraggable(head, panel, 'yb_panel_pos');

  refresh();
  let tries = 0;
  const timer = setInterval(() => {
    refresh();
    if (++tries > 10) clearInterval(timer);
  }, 500);
})();
