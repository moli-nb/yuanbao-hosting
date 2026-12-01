// 轻量版：只加载 vendor_qimei（零依赖），用预置 storage 初始化实例
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';

const SRC = readFileSync(new URL('../js/yb_v2_vendor_qimei.3c5464cd8e69a5f9.js', import.meta.url), 'utf8');

// 设备指纹模板：UA / 屏幕 / 硬件参数成套自洽
export const DEVICE_PROFILES = [
  { name: 'PGZ110', ua: 'Mozilla/5.0 (Linux; Android 15; PGZ110 Build/AP3A.240617.008) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.8059.43 Mobile Safari/537.36', android: '15', width: 1080, height: 2412, dpr: 2.5, cores: 8, memory: 8, touch: 5 },
  { name: 'SM-S9280', ua: 'Mozilla/5.0 (Linux; Android 14; SM-S9280) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.7778.219 Mobile Safari/537.36', android: '14', width: 1440, height: 3120, dpr: 3.5, cores: 8, memory: 12, touch: 5 },
  { name: 'PGT-AN10', ua: 'Mozilla/5.0 (Linux; Android 13; PGT-AN10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.7390.122 Mobile Safari/537.36', android: '13', width: 1260, height: 2720, dpr: 3, cores: 8, memory: 12, touch: 5 },
  { name: 'V2183A', ua: 'Mozilla/5.0 (Linux; Android 12; V2183A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.7103.125 Mobile Safari/537.36', android: '12', width: 1080, height: 2400, dpr: 2.5, cores: 8, memory: 8, touch: 5 },
  { name: 'Pixel9', ua: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.8000.60 Mobile Safari/537.36', android: '16', width: 1080, height: 2424, dpr: 2.625, cores: 8, memory: 12, touch: 5 },
  { name: 'Mi14', ua: 'Mozilla/5.0 (Linux; Android 14; 23127PN0CC) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.7727.116 Mobile Safari/537.36', android: '14', width: 1200, height: 2670, dpr: 3, cores: 8, memory: 12, touch: 5 },
];

export function pickProfile(idx) {
  return idx == null ? DEVICE_PROFILES[Math.floor(Math.random() * DEVICE_PROFILES.length)] : DEVICE_PROFILES[idx % DEVICE_PROFILES.length];
}

export function buildEnv(opts = {}) {
  const p = opts.profile || pickProfile(opts.profileIndex);
  const ua = opts.userAgent || p.ua;
  const sb = {};
  sb.window = sb; sb.self = sb; sb.globalThis = sb;

  const store = Object.assign({}, opts.storage || {});
  const mkStorage = () => ({
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    key: i => Object.keys(store)[i] ?? null,
    get length() { return Object.keys(store).length; },
  });

  sb.navigator = {
    userAgent: ua,
    appVersion: ua.replace('Mozilla/', ''),
    platform: 'Linux armv8l', languages: ['zh-CN', 'zh'], language: 'zh-CN',
    hardwareConcurrency: p.cores, deviceMemory: p.memory, maxTouchPoints: p.touch,
    webdriver: false, onLine: true, cookieEnabled: true, doNotTrack: null,
    vendor: 'Google Inc.',
  };
  sb.document = {
    createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, getContext: () => null, addEventListener() {}, remove() {} }),
    documentElement: { style: {}, clientWidth: p.width, clientHeight: p.height, classList: { add() {}, remove() {} } },
    addEventListener() {}, removeEventListener() {},
    cookie: opts.cookie || '', readyState: 'complete', hidden: false, visibilityState: 'visible',
    querySelectorAll: () => [], querySelector: () => null, getElementsByTagName: () => [],
    body: { appendChild() {}, removeChild() {}, classList: { add() {}, remove() {} } },
    head: { appendChild() {}, removeChild() {} },
    getElementById: () => null,
  };
  sb.location = {
    href: 'https://yuanbao.tencent.com/', protocol: 'https:', host: 'yuanbao.tencent.com',
    hostname: 'yuanbao.tencent.com', origin: 'https://yuanbao.tencent.com',
    pathname: '/', search: '', hash: '',
    reload() {}, assign() {}, replace() {},
  };
  sb.screen = { width: p.width, height: p.height, availWidth: p.width, availHeight: p.height - 80, colorDepth: 24, pixelDepth: 24, orientation: { type: 'portrait-primary', angle: 0 } };
  sb.devicePixelRatio = p.dpr;
  sb.innerWidth = p.width; sb.innerHeight = p.height;
  sb.outerWidth = p.width; sb.outerHeight = p.height;
  sb.__profile = p;
  sb.localStorage = mkStorage();
  sb.sessionStorage = mkStorage();
  // 空桩 XHR：不联网，保证 QIMEI 初始化走本地路径（建号/上传够用）
  sb.XMLHttpRequest = function () {
    this.readyState = 0; this.status = 0; this.responseText = ''; this.response = '';
    this._headers = {};
    this.open = function (method, url) { this._method = method; this._url = url; this.readyState = 1; };
    this.setRequestHeader = function (k, v) { this._headers[k] = v; };
    this.send = function () {
      const self = this;
      this.readyState = 4; this.status = 0;
      setTimeout(() => {
        if (typeof self.onreadystatechange === 'function') { try { self.onreadystatechange(); } catch (_) {} }
        if (typeof self.onerror === 'function') { try { self.onerror(new Error('blocked')); } catch (_) {} }
      }, 0);
    };
    this.abort = function () {};
    this.getResponseHeader = () => null;
    this.getAllResponseHeaders = () => '';
    this.addEventListener = () => {};
    this.removeEventListener = () => {};
  };

  sb.fetch = async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => '' });
  sb.crypto = { getRandomValues: a => { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); return a; } };
  sb.performance = { now: () => Date.now(), timing: {}, mark() {}, measure() {} };
  sb.setTimeout = setTimeout; sb.clearTimeout = clearTimeout;
  sb.setInterval = setInterval; sb.clearInterval = clearInterval;
  sb.Math = Math; sb.Date = Date; sb.JSON = JSON; sb.console = console;
  sb.Proxy = Proxy; sb.Reflect = Reflect; sb.Promise = Promise;
  sb.Uint8Array = Uint8Array; sb.Float32Array = Float32Array; sb.ArrayBuffer = ArrayBuffer;
  sb.Int8Array = Int8Array; sb.Int16Array = Int16Array; sb.Int32Array = Int32Array;
  sb.Uint16Array = Uint16Array; sb.Uint32Array = Uint32Array; sb.Float64Array = Float64Array;
  sb.DataView = DataView;
  sb.atob = s => Buffer.from(s, 'base64').toString('binary');
  sb.btoa = s => Buffer.from(s, 'binary').toString('base64');
  sb.encodeURIComponent = encodeURIComponent; sb.decodeURIComponent = decodeURIComponent;
  sb.encodeURI = encodeURI; sb.decodeURI = decodeURI;
  sb.escape = escape; sb.unescape = unescape;
  sb.Error = Error; sb.Function = Function; sb.Object = Object; sb.Array = Array;
  sb.String = String; sb.Number = Number; sb.Boolean = Boolean; sb.RegExp = RegExp;
  sb.Map = Map; sb.Set = Set; sb.WeakMap = WeakMap; sb.WeakSet = WeakSet; sb.Symbol = Symbol;
  sb.addEventListener = () => {}; sb.removeEventListener = () => {};
  sb.Image = function () { this.src = ''; };
  sb.Worker = function () {};
  sb.Blob = function () {};
  sb.URL = URL; sb.URLSearchParams = URLSearchParams;
  sb.CSS = { supports: () => false };
  sb.scrollX = 0; sb.scrollY = 0; sb.pageXOffset = 0; sb.pageYOffset = 0;
  sb.matchMedia = () => ({ matches: false, media: '', addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  sb.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 16);
  sb.cancelAnimationFrame = id => clearTimeout(id);
  sb.TextEncoder = TextEncoder; sb.TextDecoder = TextDecoder;
  sb.WebSocket = function () {};
  sb.MessageChannel = function () { this.port1 = {}; this.port2 = {}; };
  sb.Event = function () {}; sb.CustomEvent = function () {};
  sb.getComputedStyle = () => ({ getPropertyValue: () => '' });
  sb.indexedDB = undefined;
  sb.process = undefined;
  sb.Buffer = undefined;
  sb.require = undefined;
  sb.__storage = store;

  // webpack 注册表
  const modules = {};
  const chunkArr = [];
  chunkArr.push = function (chunk) {
    try {
      const [, mods] = chunk;
      if (mods) Object.assign(modules, mods);
    } catch (e) {}
    return Array.prototype.push.call(chunkArr, chunk);
  };
  sb.webpackChunk_N_E = chunkArr;

  const ctx = vm.createContext(sb);
  vm.runInContext(SRC, ctx, { filename: 'vendor_qimei.js' });

  return { sb, modules, ctx, store };
}

export function createQimei(opts = {}) {
  const { sb, modules, store } = buildEnv(opts);
  const factory = modules['372101'];
  if (!factory) throw new Error('未找到 QimeiWeb 模块');
  const mod = { exports: {} };
  factory(mod, mod.exports);
  const QimeiWeb = mod.exports;

  const appKey = opts.appKey || '7800385';
  // 单例缓存
  const cache = new Map();
  const I5 = key => {
    if (!cache.has(key)) {
      cache.set(key, new QimeiWeb({ appKey: key, disableDebugger: true, disableConsoleDetection: true }));
    }
    return cache.get(key);
  };

  return { QimeiWeb, I5, sb, store, appKey };
}

export function teHeaders(env, appKey) {
  const inst = env.I5(appKey || env.appKey);
  const local = inst.getLocalQimei36() || {};
  const h38 = local.h38 || inst.h38 || '';
  const ts = Date.now();
  const str = `h38=${h38}&timestamp=${ts}&platform=web`;
  const raw = inst.getUSKeySync(env.appKey, h38, str);
  const uskey = encodeURIComponent(raw);
  const busParamsMd5 = createHash('md5').update(str).digest('hex');
  return { uskey, busParamsMd5, timestamp: ts, h38, inst };
}
