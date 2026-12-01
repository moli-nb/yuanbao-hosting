// QIMEI 沙箱：只加载 vendor_qimei（零依赖），用空桩 XHR 走本地初始化
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { DEVICE_PROFILES as DP } from './devices.mjs';

export { DEVICE_PROFILES, pickProfile, pickByBrand, fetchRemoteDevices } from './devices.mjs';

const SRC = readFileSync(new URL('../js/yb_v2_vendor_qimei.3c5464cd8e69a5f9.js', import.meta.url), 'utf8');

export function buildEnv(opts = {}) {
  const p = opts.profile || DP[opts.profileIndex == null ? Math.floor(Math.random() * DP.length) : opts.profileIndex % DP.length];
  const ua = opts.userAgent || p.ua;
  const sb = {};
  sb.window = sb; sb.self = sb; sb.globalThis = sb;

  const store = Object.assign({}, opts.storage || {});
  const mk = () => ({
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    key: i => Object.keys(store)[i] ?? null,
    get length() { return Object.keys(store).length; },
  });

  sb.navigator = {
    userAgent: ua, appVersion: ua.replace('Mozilla/', ''),
    platform: 'Linux armv8l', languages: ['zh-CN', 'zh'], language: 'zh-CN',
    hardwareConcurrency: p.cores, deviceMemory: p.memory, maxTouchPoints: p.touch,
    webdriver: false, onLine: true, cookieEnabled: true, doNotTrack: null, vendor: 'Google Inc.',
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
    pathname: '/', search: '', hash: '', reload() {}, assign() {}, replace() {},
  };
  sb.screen = { width: p.width, height: p.height, availWidth: p.width, availHeight: p.height - 80, colorDepth: 24, pixelDepth: 24, orientation: { type: 'portrait-primary', angle: 0 } };
  sb.devicePixelRatio = p.dpr;
  sb.innerWidth = p.width; sb.innerHeight = p.height;
  sb.outerWidth = p.width; sb.outerHeight = p.height;
  sb.__profile = p;
  sb.localStorage = mk();
  sb.sessionStorage = mk();

  // 空桩 XHR：不联网，保证 QIMEI 初始化走本地路径
  sb.XMLHttpRequest = function () {
    this.readyState = 0; this.status = 0; this.responseText = ''; this.response = '';
    this._headers = {};
    this.open = function (m, u) { this._method = m; this._url = u; this.readyState = 1; };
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
  const cache = new Map();
  const I5 = key => {
    if (!cache.has(key)) cache.set(key, new QimeiWeb({ appKey: key, disableDebugger: true, disableConsoleDetection: true }));
    return cache.get(key);
  };

  return { QimeiWeb, I5, sb, store, appKey };
}

export function teHeaders(env, appKey) {
  const inst = env.I5(appKey || env.appKey);
  const h38 = (inst.getLocalQimei36() || {}).h38 || inst.h38 || '';
  const ts = Date.now();
  const str = `h38=${h38}&timestamp=${ts}&platform=web`;
  const uskey = encodeURIComponent(inst.getUSKeySync(env.appKey, h38, str));
  const busParamsMd5 = createHash('md5').update(str).digest('hex');
  return { uskey, busParamsMd5, timestamp: ts, h38, inst };
}
