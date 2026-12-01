// ==UserScript==
// @name         元宝文件床
// @namespace    https://github.com/moli-nb/yuanbao-hosting
// @version      1.4.0
// @description  在元宝网页上传文件/图片
// @author       moli-nb
// @match        https://yuanbao.tencent.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const CSS = `
  #yb-fab{position:fixed;right:16px;bottom:96px;z-index:2147483000;height:30px;padding:0 13px;border-radius:15px;background:#6750a4;color:#fff;border:none;box-shadow:0 2px 8px rgba(0,0,0,.22);cursor:pointer;font-size:12px;font-weight:500;line-height:30px;user-select:none;touch-action:manipulation}
  #yb-fab:hover{background:#7c66b5}
  #yb-panel{position:fixed;z-index:2147483001;width:280px;overflow:hidden;background:#fef7ff;color:#1d1b20;border-radius:16px;box-shadow:0 8px 28px rgba(0,0,0,.24);font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans SC",sans-serif;display:flex;flex-direction:column;transition:transform .2s,opacity .16s}
  #yb-panel.yb-hidden{transform:scale(.9);opacity:0;pointer-events:none}
  #yb-head{display:flex;align-items:center;padding:11px 13px;cursor:move;user-select:none;touch-action:manipulation;border-bottom:1px solid #e7e0eb;flex-shrink:0}
  #yb-title{font-weight:600;font-size:13px;flex:1}
  #yb-body{padding:12px 13px 13px;overflow-y:auto;flex:1}
  .yb-status{font-size:11px;font-family:ui-monospace,monospace;padding:8px 10px;border-radius:8px;margin-bottom:10px;background:#ece6f0;color:#49454f;white-space:pre-line;word-break:break-all;line-height:1.55}
  .yb-status.ok{background:#e8f5e9;color:#2e7d32}
  .yb-status.err{background:#ffebee;color:#b3261e}
  .yb-input,.yb-textarea{width:100%;box-sizing:border-box;border:1px solid #79747e;border-radius:8px;padding:8px 10px;font-size:11px;font-family:ui-monospace,monospace;background:#fff;color:#1d1b20}
  .yb-drop{border:2px dashed #79747e;border-radius:10px;padding:18px 10px;text-align:center;cursor:pointer;background:#ece6f0;font-size:12px;color:#49454f;margin-top:9px;transition:background .16s,border-color .16s}
  .yb-drop:hover,.yb-drop.over{background:#eaddff;border-color:#6750a4}
  .yb-btn{width:100%;border:none;border-radius:18px;padding:9px;font-size:13px;font-weight:500;background:#6750a4;color:#fff;cursor:pointer;margin-top:10px}
  .yb-btn:disabled{opacity:.5;cursor:not-allowed}
  .yb-btn.tonal{background:#eaddff;color:#6750a4}
  .yb-bar{height:5px;background:#ece6f0;border-radius:3px;overflow:hidden;margin-top:9px;display:none}
  .yb-bar.on{display:block}
  .yb-bar>i{display:block;height:100%;width:0;background:#6750a4;transition:width .2s}
  .yb-result{display:none;margin-top:10px}
  .yb-result.on{display:block}
  .yb-row{display:flex;gap:6px}
  .yb-row input{flex:1;min-width:0}
  .yb-row .yb-btn{width:auto;padding:8px 12px;margin:0;font-size:12px}
  .yb-log{background:#1d1b20;color:#cfcbd4;border-radius:8px;padding:9px;font-size:10px;font-family:ui-monospace,monospace;max-height:110px;overflow-y:auto;margin-top:9px;white-space:pre-wrap;word-break:break-all;display:none}
  .yb-log.on{display:block}
  .yb-log .ok{color:#8bd450}
  .yb-log .err{color:#ff8a80}
  `;

  const el = (t, c, x) => {
    const e = document.createElement(t);
    if (c) e.className = c;
    if (x != null) e.textContent = x;
    return e;
  };

  function ck() {
    const o = {};
    document.cookie.split(';').forEach(p => {
      const t = p.trim();
      const i = t.indexOf('=');
      if (i > 0) o[t.slice(0, i)] = t.slice(i + 1);
    });
    return o;
  }

  const st = el('style');
  st.textContent = CSS;
  document.head.appendChild(st);

  const fab = el('button', null, '上传');
  fab.id = 'yb-fab';
  document.body.appendChild(fab);

  const panel = el('div');
  panel.id = 'yb-panel';
  panel.className = 'yb-hidden';
  document.body.appendChild(panel);

  const head = el('div');
  head.id = 'yb-head';
  const title = el('span', null, '元宝文件床');
  title.id = 'yb-title';
  head.append(title);
  panel.appendChild(head);

  const body = el('div');
  body.id = 'yb-body';
  panel.appendChild(body);

  const status = el('div', 'yb-status', '检测中…');
  body.appendChild(status);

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

  const upBtn = el('button', 'yb-btn', '开始上传');
  upBtn.disabled = true;
  body.appendChild(upBtn);

  const result = el('div', 'yb-result');
  const row = el('div', 'yb-row');
  const resInput = el('input', 'yb-input');
  resInput.readOnly = true;
  const copyBtn = el('button', 'yb-btn tonal', '复制');
  row.append(resInput, copyBtn);
  result.appendChild(row);
  body.appendChild(result);

  const logBox = el('div', 'yb-log');
  body.appendChild(logBox);

  const log = (m, t) => {
    logBox.classList.add('on');
    const l = el('div', t, '[' + new Date().toLocaleTimeString() + '] ' + m);
    logBox.appendChild(l);
    logBox.scrollTop = logBox.scrollHeight;
  };

  let file = null;

  function refresh() {
    const c = ck();
    const q = c._qimei_uuid42 || '';
    if (!q) {
      status.className = 'yb-status err';
      status.textContent = '未检测到设备标识，请先打开元宝页面';
    } else {
      status.className = 'yb-status ok';
      status.textContent = '设备 ' + q.slice(0, 24) + '…\n登录态由浏览器自动携带';
    }
    upBtn.disabled = !q || !file;
  }

  drop.onclick = () => fileInput.click();
  fileInput.onchange = e => { setFile(e.target.files[0]); e.target.value = ''; };
  ['dragenter', 'dragover'].forEach(v => drop.addEventListener(v, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(v => drop.addEventListener(v, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => setFile(e.dataTransfer.files[0]));

  function setFile(f) {
    file = f;
    if (f) drop.textContent = f.name + ' (' + (f.size / 1024).toFixed(1) + ' KB)';
    refresh();
  }

  upBtn.onclick = async () => {
    if (!file) return log('请先选择文件', 'err');
    const c = ck();
    if (!c._qimei_uuid42) return log('缺少 _qimei_uuid42', 'err');

    upBtn.disabled = true;
    logBox.innerHTML = '';
    bar.classList.add('on');
    barInner.style.width = '0%';
    result.classList.remove('on');

    const H = {
      'content-type': 'application/json',
      'origin': 'https://yuanbao.tencent.com',
      'referer': 'https://yuanbao.tencent.com/',
      'accept': 'application/json, text/plain, */*',
      'x-requested-with': 'XMLHttpRequest',
      'x-device-id': c._qimei_uuid42,
      'x-hy93': c._qimei_uuid42,
      'x-instance-id': '5',
      'x-platform': 'Android',
      'x-source': 'web',
      'x-webversion': '2.95.1',
    };

    try {
      log('申请上传信息…');
      const r1 = await fetch('/api/resource/genUploadInfo', {
        method: 'POST',
        credentials: 'include',
        headers: H,
        body: JSON.stringify({ fileName: file.name, docFrom: 'localDoc', docOpenId: '', needAuth: true }),
      });

      if (!r1.ok) {
        log('genUploadInfo 失败 HTTP ' + r1.status, 'err');
        log((await r1.text()).slice(0, 200), 'err');
        return;
      }

      const info = await r1.json();
      if (!info.cosURL) return log('未返回 cosURL', 'err');
      log('已获取 cosURL', 'ok');
      barInner.style.width = '40%';

      log('上传到 COS…');
      const r2 = await fetch(info.cosURL, {
        method: 'PUT',
        headers: { 'Authorization': info.putAuthorization, 'content-type': file.type || 'application/octet-stream' },
        body: file,
      });

      if (!r2.ok) return log('PUT 失败 HTTP ' + r2.status, 'err');
      barInner.style.width = '100%';
      log('上传成功', 'ok');

      result.classList.add('on');
      resInput.value = info.resourceUrl;
      setTimeout(() => bar.classList.remove('on'), 600);
    } catch (e) {
      log('异常: ' + e.message, 'err');
    } finally {
      upBtn.disabled = false;
      refresh();
    }
  };

  copyBtn.onclick = async () => {
    try { await navigator.clipboard.writeText(resInput.value); }
    catch { resInput.select(); document.execCommand('copy'); }
    copyBtn.textContent = '已复制';
    setTimeout(() => copyBtn.textContent = '复制', 1200);
  };

  let open = false;
  const setOpen = v => {
    open = v;
    if (open) fitPanel();
    panel.classList.toggle('yb-hidden', !open);
  };

  function fitPanel() {
    const fr = fab.getBoundingClientRect();
    const vw = innerWidth, vh = innerHeight;
    const pw = 280, gap = 8;
    const headH = head.offsetHeight || 42;

    panel.style.maxHeight = 'none';
    body.style.maxHeight = 'none';
    body.style.overflowY = 'visible';
    const naturalH = panel.offsetHeight;

    const above = fr.top - gap;
    const below = vh - fr.bottom - gap;

    let top, useH = naturalH;

    if (naturalH <= above) {
      top = fr.top - naturalH - gap;
    } else if (naturalH <= below) {
      top = fr.bottom + gap;
    } else if (above >= below) {
      useH = Math.max(140, above);
      top = fr.top - useH - gap;
    } else {
      useH = Math.max(140, below);
      top = fr.bottom + gap;
    }

    if (useH < naturalH) {
      panel.style.maxHeight = useH + 'px';
      body.style.maxHeight = (useH - headH) + 'px';
      body.style.overflowY = 'auto';
    }

    let left = fr.right - pw;
    if (left < 8) left = 8;
    if (left + pw > vw - 8) left = vw - pw - 8;

    top = Math.max(8, Math.min(vh - 8 - useH, top));

    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
  }

  fab.onclick = () => { if (!fab._dragged) setOpen(!open); };

  function drag(handle, target, key) {
    let sx = 0, sy = 0, ox = 0, oy = 0, act = false, mov = false, rafPending = false;

    const down = (x, y) => {
      act = true; mov = false;
      sx = x; sy = y;
      const r = target.getBoundingClientRect();
      ox = r.left; oy = r.top;
    };

    const move = (x, y, e) => {
      if (!act) return;
      const dx = x - sx, dy = y - sy;
      if (!mov && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) { mov = true; target.style.transition = 'none'; }
      if (!mov) return;
      if (e && e.cancelable) e.preventDefault();
      let nx = Math.max(4, Math.min(innerWidth - target.offsetWidth - 4, ox + dx));
      let ny = Math.max(4, Math.min(innerHeight - target.offsetHeight - 4, oy + dy));
      target.style.left = nx + 'px';
      target.style.top = ny + 'px';
      target.style.right = 'auto';
      target.style.bottom = 'auto';
      if (open && target === fab && !rafPending) {
        rafPending = true;
        requestAnimationFrame(() => { rafPending = false; fitPanel(); });
      }
    };

    const up = () => {
      if (!act) return;
      act = false;
      target.style.transition = '';
      if (mov) {
        handle._dragged = true;
        GM_setValue(key, JSON.stringify({ left: target.style.left, top: target.style.top }));
        setTimeout(() => { handle._dragged = false; }, 400);
        if (open) fitPanel();
      }
    };

    handle.addEventListener('mousedown', e => { if (e.button === 0) down(e.clientX, e.clientY); });
    document.addEventListener('mousemove', e => move(e.clientX, e.clientY, e));
    document.addEventListener('mouseup', up);

    handle.addEventListener('touchstart', e => { const t = e.touches[0]; if (t) down(t.clientX, t.clientY); }, { passive: true });
    handle.addEventListener('touchmove', e => { const t = e.touches[0]; if (t) move(t.clientX, t.clientY, e); }, { passive: false });
    handle.addEventListener('touchend', up);
    handle.addEventListener('touchcancel', up);

    try {
      const s = JSON.parse(GM_getValue(key, 'null'));
      if (s && s.left && s.top) {
        target.style.left = s.left;
        target.style.top = s.top;
        target.style.right = 'auto';
        target.style.bottom = 'auto';
      }
    } catch (_) {}
  }

  drag(fab, fab, 'yb_fab_pos');
  drag(head, panel, 'yb_panel_pos');

  document.addEventListener('click', e => {
    if (!open) return;
    if (panel.contains(e.target) || fab.contains(e.target)) return;
    setOpen(false);
  }, true);

  refresh();
  let n = 0;
  const t = setInterval(() => { refresh(); if (++n > 10) clearInterval(t); }, 500);
})();
