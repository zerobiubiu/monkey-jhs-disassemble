/**
 * dev-sandbox.ts —— 本地开发验证服务（双子域 + 离线依赖 + 跨站 GM 存储桥）。
 *
 * 用途：把 `dev-sandbox/fixtures/*.html` 与最新 `dist/monkey-jhs-disassemble.user.js`
 * 组合成可直接用浏览器打开的仿真站点，验证跨子域实时同步、状态标签、瀑布流分页等。
 *
 * 关键约束：
 * - 全程离线：7 个 `@require` 库从本机 `node_modules` 提供，不请求 CDN；
 * - 不改夹具文件：分页偏移、脚本注入只在内存里改写响应；
 * - 站点识别靠 Host（`javdb.localhost` / `missav.ws.localhost`），兼容 `?site=` 与路径前缀兜底；
 * - GM 存储由服务端统一持有，SSE 把 `GM_setValue` 实时广播给另一子域的页面。
 *
 * 用法：`bun run scripts/dev-sandbox.ts`（`SANDBOX_PORT` 覆盖端口，默认 4179）。
 * 说明见 `dev-sandbox/README.md`。
 */

import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { listStyleRelKeys, styleResourceName } from '../arch/external-styles-plugin';

/* --------------------------------------------------------------------------
 * Bun 运行时不随仓库提供类型定义（tsc -p scripts/tsconfig.json 的 types 只有 node），
 * 这里显式声明本文件用到的最小形态，避免引入任何新依赖。
 * ------------------------------------------------------------------------ */
interface BunFileHandle {
    exists(): Promise<boolean>;
    text(): Promise<string>;
    arrayBuffer(): Promise<ArrayBuffer>;
    stream(): ReadableStream<Uint8Array>;
}
declare const Bun: {
    serve(options: {
        port: number;
        hostname?: string;
        fetch(req: Request): Response | Promise<Response>;
    }): { port: number; stop(force?: boolean): void };
    file(filePath: string): BunFileHandle;
    write(filePath: string, data: string): Promise<number>;
    gzipSync(data: Uint8Array): Uint8Array;
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE_DIR = path.join(ROOT, 'dev-sandbox/fixtures');
const DIST_FILE = path.join(ROOT, 'dist/monkey-jhs-disassemble.user.js');
const PORT = Number(process.env.SANDBOX_PORT || 4179);

/** 7 个 @require 库（名称与顺序对齐 tests/e2e/run-userscript-smoke.ts 的 CDN 映射）。 */
const LIB_FILES: Record<string, string> = {
    'jquery.min.js': 'node_modules/jquery/dist/jquery.min.js',
    'tabulator.min.js': 'node_modules/tabulator-tables/dist/js/tabulator.min.js',
    'layer.js': 'node_modules/layui-layer/dist/layer.js',
    'md5.min.js': 'node_modules/blueimp-md5/js/md5.min.js',
    'toastify.js': 'node_modules/toastify-js/src/toastify.js',
    'localforage.min.js': 'node_modules/localforage/dist/localforage.min.js',
    'viewer.min.js': 'node_modules/viewerjs/dist/viewer.min.js',
    'layer.css': 'node_modules/layui-layer/layer.css',
    'toastify.css': 'node_modules/toastify-js/src/toastify.css',
    'viewer.css': 'node_modules/viewerjs/dist/viewer.min.css',
    'tabulator.css': 'node_modules/tabulator-tables/dist/css/tabulator_semanticui.min.css',
    'shoelace-light.css': 'node_modules/@shoelace-style/shoelace/dist/themes/light.css',
    'shoelace-dark.css': 'node_modules/@shoelace-style/shoelace/dist/themes/dark.css'
};

/** 按顺序插入的脚本（与冒烟测试的 @require 顺序一致）。 */
const SCRIPT_ORDER = [
    'jquery.min.js',
    'tabulator.min.js',
    'layer.js',
    'md5.min.js',
    'toastify.js',
    'localforage.min.js',
    'viewer.min.js'
];

const STYLE_ORDER = ['layer.css', 'toastify.css', 'viewer.css'];

type Site = 'javdb' | 'missav';

/* --------------------------------------------------------------------------
 * GM 存储桥
 * ------------------------------------------------------------------------ */

const gmStore = new Map<string, unknown>();
const sseClients = new Set<{
    clientId: string;
    controller: ReadableStreamDefaultController<Uint8Array>;
    heartbeat: NodeJS.Timeout;
}>();
const encoder = new TextEncoder();

/** 可选持久化：`SANDBOX_GM_STATE=<file>` 时把 GM 存储落到临时文件（默认纯内存）。 */
const STATE_FILE = process.env.SANDBOX_GM_STATE || '';

function sameValue(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    try {
        return JSON.stringify(a) === JSON.stringify(b);
    } catch {
        return false;
    }
}

function persistState(): void {
    if (!STATE_FILE) return;
    void Bun.write(STATE_FILE, JSON.stringify(Object.fromEntries(gmStore))).catch(() => {
        /* 持久化失败不影响开发流程 */
    });
}

function broadcast(event: { key: string; oldValue?: unknown; newValue?: unknown; deleted?: boolean; from?: string }): void {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of sseClients) {
        if (event.from && client.clientId === event.from) continue;
        try {
            client.controller.enqueue(encoder.encode(payload));
        } catch {
            clearInterval(client.heartbeat);
            sseClients.delete(client);
        }
    }
}

/** 写入一个键并广播；`deleted=true` 表示删除。 */
function writeGm(key: string, value: unknown, from?: string): void {
    const oldValue = gmStore.get(key);
    if (value === undefined) gmStore.delete(key);
    else gmStore.set(key, value);
    if (sameValue(oldValue, value)) return;
    broadcast({ key, oldValue, newValue: value, deleted: value === undefined, from });
    persistState();
}

/* --------------------------------------------------------------------------
 * 演示数据
 * ------------------------------------------------------------------------ */

/** 列存快照（status → 四列并行数组），与 car-status-columnar.ts 的 toColumnar 输出同构。
 *  hasWatch 评分用 v3 口径：0..5 = 明确星级，-1 = 未知评分。 */
function buildSeedColumnar(iso: string): Record<string, unknown> {
    return {
        filter: {
            carNums: ['DEMO-008'],
            urls: ['DEMO08'],
            update_date: [iso]
        },
        favorite: {
            carNums: ['DEMO-004'],
            urls: ['DEMO04'],
            update_date: [iso]
        },
        hasWatch: {
            carNums: ['DEMO-001', 'DEMO-002', 'DEMO-003', 'DEMO-006'],
            urls: ['DEMO01', 'DEMO02', 'DEMO03', 'DEMO06'],
            update_date: [iso, iso, iso, iso],
            scores: [4, 0, -1, 5]
        }
    };
}

const SEED_CAR_STATUS_COUNT = 6;

const SEED_MISSAV_SAVED = {
    byCarNum: {
        'DEMO-001': ['demo-001', 'demo-001-chinese-subtitle'],
        'DEMO-004': ['demo-004']
    }
};

function gzipBase64(value: unknown): string {
    const json = JSON.stringify(value);
    return Buffer.from(Bun.gzipSync(new TextEncoder().encode(json))).toString('base64');
}

function seedGmStore(): void {
    // 每次 seed 取新的修订号：消费侧会跳过 revision 小于已应用水位的载荷，
    // 固定为进程启动时刻会让后续点击「注入演示数据」被静默忽略。
    const now = Date.now();
    const iso = new Date(now).toISOString();
    const revision = now;
    writeGm(
        'jhs_car_status_data',
        {
            data: gzipBase64(buildSeedColumnar(iso)),
            hwm: iso,
            count: SEED_CAR_STATUS_COUNT,
            ts: revision,
            revision,
            mode: 'snapshot',
            ready: true,
            schemaVersion: 3
        },
        'seed'
    );
    writeGm('jhs_car_status_delta', [], 'seed');
    writeGm('jhs_car_list_rev', 1, 'seed');
    writeGm('jhs_car_status_synced_rev', 1, 'seed');
    writeGm('jhs_car_status_last_sync', revision, 'seed');

    writeGm(
        'jhs_missav_saved_data',
        {
            data: gzipBase64(SEED_MISSAV_SAVED),
            revision,
            count: 3,
            carCount: 2,
            ts: revision,
            ready: true
        },
        'seed'
    );
    writeGm('jhs_missav_saved_revision', revision, 'seed');
}

/* --------------------------------------------------------------------------
 * 页面脚本（服务端注入；客户端代码刻意不用模板字符串，便于整段内联）
 * ------------------------------------------------------------------------ */

const GM_SHIM_SOURCE = `(function () {
  'use strict';
  var boot = window.__SANDBOX_BOOT__ || {};
  var store = new Map(Object.entries(boot.initial || {}));
  var listeners = new Map();
  var seq = 1;
  var clientId = boot.clientId || ('c' + Math.random().toString(36).slice(2));
  var postQueue = Promise.resolve();

  window.__SANDBOX_CLIENT_ID__ = clientId;
  window.__SANDBOX_MENUS__ = window.__SANDBOX_MENUS__ || [];

  function notify(key, oldValue, newValue, remote) {
    listeners.forEach(function (entry) {
      if (entry.key !== key) return;
      try { entry.fn(key, oldValue, newValue, remote); }
      catch (err) { console.error('[sandbox GM listener]', err); }
    });
  }

  function post(pathname, payload) {
    postQueue = postQueue.then(function () {
      return fetch(pathname, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(function () {});
    });
  }

  // 本页写入：先同步更新本地缓存（GM_getValue 立即可见），再异步同步到服务端。
  globalThis.GM_setValue = function (key, value) {
    var k = String(key);
    var oldValue = store.get(k);
    store.set(k, value);
    if (JSON.stringify(oldValue) !== JSON.stringify(value)) notify(k, oldValue, value, false);
    post('/__gm/set', { key: k, value: value, clientId: clientId });
  };
  globalThis.GM_getValue = function (key, fallback) {
    var k = String(key);
    return store.has(k) ? store.get(k) : fallback;
  };
  globalThis.GM_deleteValue = function (key) {
    var k = String(key);
    if (!store.has(k)) return;
    var oldValue = store.get(k);
    store.delete(k);
    notify(k, oldValue, undefined, false);
    post('/__gm/delete', { key: k, clientId: clientId });
  };
  globalThis.GM_listValues = function () { return Array.from(store.keys()); };
  globalThis.GM_addValueChangeListener = function (key, fn) {
    var id = seq++;
    listeners.set(id, { key: String(key), fn: fn });
    return id;
  };
  globalThis.GM_removeValueChangeListener = function (id) { listeners.delete(id); };
  globalThis.GM_registerMenuCommand = function (name, fn) {
    var item = { id: seq++, name: String(name), fn: fn };
    window.__SANDBOX_MENUS__.push(item);
    try { window.dispatchEvent(new CustomEvent('sandbox:menu-registered', { detail: item })); } catch (e) {}
    return item.id;
  };
  globalThis.GM_unregisterMenuCommand = function (id) {
    window.__SANDBOX_MENUS__ = window.__SANDBOX_MENUS__.filter(function (m) { return m.id !== id; });
  };
  globalThis.GM_log = function () { console.log.apply(console, arguments); };
  globalThis.GM_addStyle = function (css) {
    var style = document.createElement('style');
    style.textContent = String(css);
    (document.head || document.documentElement).appendChild(style);
    return style;
  };
  globalThis.GM_openInTab = function (url) {
    var win = window.open(url, '_blank');
    return {
      close: function () { try { win && win.close(); } catch (e) {} },
      get closed() { return !win || win.closed; }
    };
  };
  globalThis.GM_info = {
    script: { name: 'JavDB Power Tools (sandbox)', version: 'sandbox', namespace: 'sandbox' },
    scriptHandler: 'sandbox',
    version: 'sandbox'
  };
  globalThis.GM_getResourceText = function (name) {
    var resources = (window.__SANDBOX_BOOT__ && window.__SANDBOX_BOOT__.resources) || {};
    return resources[name] || '';
  };
  globalThis.unsafeWindow = globalThis;

  globalThis.GM_xmlhttpRequest = function (details) {
    var d = details || {};
    var controller = new AbortController();
    var timedOut = false;
    var timer = d.timeout ? setTimeout(function () { timedOut = true; controller.abort(); }, d.timeout) : null;
    var headers = Object.assign({}, d.headers || {});
    var body = d.data;
    var method = String(d.method || 'GET').toUpperCase();
    if (body && typeof body === 'object' && !(body instanceof FormData) && !(body instanceof URLSearchParams) && !(body instanceof ArrayBuffer) && !(body instanceof Blob)) {
      body = new URLSearchParams(body).toString();
      var hasType = Object.keys(headers).some(function (k) { return k.toLowerCase() === 'content-type'; });
      if (!hasType) headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }
    fetch(d.url, {
      method: method,
      headers: headers,
      body: method === 'GET' || method === 'HEAD' ? undefined : body,
      credentials: 'include',
      signal: controller.signal
    }).then(function (res) {
      return res.text().then(function (text) {
        var response = text;
        if (d.responseType === 'arraybuffer') response = new TextEncoder().encode(text).buffer;
        var data = {
          status: res.status,
          statusText: res.statusText,
          responseText: text,
          response: response,
          finalUrl: res.url,
          responseHeaders: Array.from(res.headers.entries()).map(function (pair) { return pair[0] + ': ' + pair[1]; }).join('\\r\\n')
        };
        try { if (d.onreadystatechange) d.onreadystatechange(Object.assign({ readyState: 4 }, data)); } catch (e) {}
        try { if (d.onload) d.onload(data); } catch (e) {}
      });
    }).catch(function (err) {
      var info = { status: 0, statusText: timedOut ? 'timeout' : 'network error', error: err };
      try {
        if (timedOut && d.ontimeout) d.ontimeout(info);
        else if (d.onerror) d.onerror(info);
      } catch (e) {}
    }).then(function () { if (timer) clearTimeout(timer); });
    return { abort: function () { controller.abort(); } };
  };

  // 跨子域实时同步：SSE 把其它页面的 GM_setValue 当作 remote=true 的变更事件。
  try {
    var es = new EventSource('/__gm/events?client=' + encodeURIComponent(clientId));
    es.onmessage = function (evt) {
      if (!evt.data) return;
      var msg;
      try { msg = JSON.parse(evt.data); } catch (e) { return; }
      if (!msg || typeof msg.key !== 'string') return;
      var oldValue = store.get(msg.key);
      if (msg.deleted) store.delete(msg.key);
      else store.set(msg.key, msg.newValue);
      notify(msg.key, oldValue, msg.deleted ? undefined : msg.newValue, true);
    };
  } catch (err) {
    console.warn('[sandbox] SSE 不可用，跨站实时同步关闭', err);
  }
})();
`;

const CONSOLE_SOURCE = `(function () {
  'use strict';
  if (window.__JHS_SANDBOX_CONSOLE__) return;
  window.__JHS_SANDBOX_CONSOLE__ = true;

  var THEME_KEY = 'jhs-sandbox-theme';
  try {
    var savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === 'dark' || savedTheme === 'light') document.documentElement.dataset.theme = savedTheme;
  } catch (e) {}

  var CARS = [
    { carNum: 'DEMO-001', url: '/v/DEMO01', status: 'hasWatch', score: 4, names: '示例作品一', updateDate: '2026-10-01' },
    { carNum: 'DEMO-002', url: '/v/DEMO02', status: 'hasWatch', score: 0, names: '示例作品二', updateDate: '2026-10-02' },
    { carNum: 'DEMO-003', url: '/v/DEMO03', status: 'hasWatch', names: '示例作品三', updateDate: '2026-10-03' },
    { carNum: 'DEMO-004', url: '/v/DEMO04', status: 'favorite', names: '示例作品四', updateDate: '2026-10-04' },
    { carNum: 'DEMO-006', url: '/v/DEMO06', status: 'hasWatch', score: 5, names: '示例作品六', updateDate: '2026-10-06' },
    { carNum: 'DEMO-008', url: '/v/DEMO08', status: 'filter', names: '示例作品八', updateDate: '2026-10-08' }
  ];
  var RATINGS = {
    'DEMO-001': { rating: 4, updatedAt: Date.now() },
    'DEMO-006': { rating: 5, updatedAt: Date.now() }
  };

  var CSS = [
    '#jhs-sandbox-console{position:fixed;bottom:8px;left:8px;z-index:2147483000;font:12px/1.45 system-ui,-apple-system,"Microsoft YaHei",sans-serif;color:#e5e7eb;background:rgba(15,23,42,.94);border:1px solid rgba(148,163,184,.35);border-radius:8px;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:min(680px,calc(100vw - 16px))}',
    '#jhs-sandbox-console *{box-sizing:border-box}',
    '#jhs-sandbox-console .sxb-head{display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid rgba(148,163,184,.25)}',
    '#jhs-sandbox-console.collapsed .sxb-body{display:none}',
    '#jhs-sandbox-console .sxb-body{padding:6px 8px 8px;display:flex;flex-direction:column;gap:6px;max-height:min(60vh,440px);overflow:auto}',
    '#jhs-sandbox-console .sxb-row{display:flex;flex-wrap:wrap;gap:4px;align-items:center}',
    '#jhs-sandbox-console .sxb-label{color:#94a3b8;width:52px;flex:0 0 auto}',
    '#jhs-sandbox-console button{font:inherit;color:inherit;background:rgba(51,65,85,.85);border:1px solid rgba(148,163,184,.35);border-radius:4px;padding:2px 7px;cursor:pointer;line-height:1.5}',
    '#jhs-sandbox-console button:hover{background:rgba(71,85,105,.95)}',
    '#jhs-sandbox-console button.sxb-primary{background:#2563eb;border-color:#3b82f6}',
    '#jhs-sandbox-console .sxb-tip{color:#93c5fd;flex:1;min-width:80px;text-align:right}',
    '#jhs-sandbox-console .sxb-menus button{max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
  ].join('\\n');

  var style = document.createElement('style');
  style.textContent = CSS;
  (document.head || document.documentElement).appendChild(style);

  var ROUTES = {
    javdb: [
      ['首页', '/'],
      ['列表', '/tags'],
      ['详情', '/v/DEMO01'],
      ['演员', '/actors/DEMO'],
      ['清单', '/lists/DEMO']
    ],
    missav: [
      ['首页', '/dm247/cn'],
      ['中字', '/dm278/cn/chinese-subtitle'],
      ['热播', '/dm301/cn/today-hot'],
      ['收藏', '/cn/saved'],
      ['详情', '/cn/demo-001']
    ]
  };

  var root = document.createElement('div');
  root.id = 'jhs-sandbox-console';
  root.innerHTML = '<div class="sxb-head"><strong>沙箱控制台</strong><span class="sxb-tip"></span><button data-act="collapse" title="折叠/展开">–</button></div>' +
    '<div class="sxb-body">' +
    '<div class="sxb-row"><span class="sxb-label">JavDB</span><span class="sxb-nav" data-site="javdb"></span></div>' +
    '<div class="sxb-row"><span class="sxb-label">MissAV</span><span class="sxb-nav" data-site="missav"></span></div>' +
    '<div class="sxb-row"><span class="sxb-label">操作</span>' +
    '<button class="sxb-primary" data-act="seed">注入演示数据</button>' +
    '<button data-act="settings">设置弹窗</button>' +
    '<button data-act="theme">切换主题</button>' +
    '<button data-act="reset">清空 GM</button>' +
    '<button data-act="reload">重载</button></div>' +
    '<div class="sxb-row"><span class="sxb-label">菜单</span><span class="sxb-menus">（等待油猴菜单注册）</span></div>' +
    '</div>';

  function mount() {
    (document.body || document.documentElement).appendChild(root);

    var tipEl = root.querySelector('.sxb-tip');
    var tipTimer = null;
    function tip(text, ms) {
      tipEl.textContent = text;
      if (tipTimer) clearTimeout(tipTimer);
      tipTimer = setTimeout(function () { tipEl.textContent = ''; }, ms || 2600);
    }

    var settingsBtn = root.querySelector('[data-act="settings"]');
    if (location.hostname.indexOf('missav') !== -1) {
      settingsBtn.disabled = true;
      settingsBtn.title = 'MissAV 站点无设置入口';
    }

    Array.prototype.forEach.call(root.querySelectorAll('.sxb-nav'), function (box) {
      var site = box.getAttribute('data-site');
      ROUTES[site].forEach(function (route) {
        var btn = document.createElement('button');
        btn.textContent = route[0];
        btn.addEventListener('click', function () { nav(site, route[1]); });
        box.appendChild(btn);
      });
    });

    function targetOrigin(site) {
      var host = location.hostname;
      var port = location.port ? ':' + location.port : '';
      if (host === 'localhost' || host.slice(-10) === '.localhost') {
        var base = host === 'localhost' ? 'localhost' : host.replace(/^(javdb\\.|missav\\.ws\\.)/, '');
        return location.protocol + '//' + (site === 'missav' ? 'missav.ws' : 'javdb') + '.' + base + port;
      }
      return null;
    }

    function nav(site, route) {
      var origin = targetOrigin(site);
      if (origin) {
        location.href = origin + route;
        return;
      }
      // IP / 自定义主机无法解析子域：退回 ?site= 参数（子页面相对链接会丢失该参数，属已知限制）。
      location.href = location.origin + route + (route.indexOf('?') === -1 ? '?' : '&') + 'site=' + site;
    }

    root.querySelector('[data-act="collapse"]').addEventListener('click', function () {
      root.classList.toggle('collapsed');
    });
    root.querySelector('[data-act="reload"]').addEventListener('click', function () { location.reload(); });
    root.querySelector('[data-act="theme"]').addEventListener('click', function () {
      var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
      tip('主题：' + next);
    });
    root.querySelector('[data-act="reset"]').addEventListener('click', function () {
      fetch('/__gm/reset', { method: 'POST' }).then(function () {
        tip('GM 已清空，即将重载…');
        setTimeout(function () { location.reload(); }, 500);
      }).catch(function () { tip('清空失败'); });
    });
    root.querySelector('[data-act="settings"]').addEventListener('click', function () {
      var btn = document.querySelector('#setting-btn, #mini-setting-btn');
      if (btn) { btn.click(); return; }
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS', altKey: true, bubbles: true, cancelable: true }));
      tip('已派发 Alt+S（MissAV 站点无设置入口）');
    });
    root.querySelector('[data-act="seed"]').addEventListener('click', function () { seed(tip); });

    renderMenus();
    window.addEventListener('sandbox:menu-registered', renderMenus);
    // 启动序列是异步的：菜单可能在控制台挂载之后才注册，轮询兜底。
    setInterval(renderMenus, 1000);

    function renderMenus() {
      var box = root.querySelector('.sxb-menus');
      var menus = window.__SANDBOX_MENUS__ || [];
      box.textContent = '';
      if (!menus.length) { box.textContent = '（等待油猴菜单注册）'; return; }
      menus.forEach(function (menu) {
        var btn = document.createElement('button');
        btn.textContent = menu.name;
        btn.title = menu.name;
        btn.addEventListener('click', function () {
          try {
            var ret = menu.fn();
            if (ret && typeof ret.then === 'function') ret.catch(function (err) { console.error(err); tip('菜单执行失败：' + (err && err.message || err)); });
          } catch (err) {
            console.error(err);
            tip('菜单执行失败：' + (err && err.message || err));
          }
        });
        box.appendChild(btn);
      });
    }
  }

  async function seed(tip) {
    try {
      await fetch('/__gm/seed', { method: 'POST' });
      if (location.hostname.indexOf('missav') === -1 && typeof localforage !== 'undefined') {
        var lf = localforage.createInstance({ driver: localforage.INDEXEDDB, name: 'JAV-JHS', version: 1, storeName: 'appData' });
        await lf.setItem('car_list', CARS);
        await lf.setItem('jhsRatingDisplay_data', RATINGS);
        try { localStorage.setItem('jdb:rating_cache_v2', JSON.stringify(RATINGS)); } catch (e) {}
      }
      tip('演示数据已写入，即将刷新…');
      setTimeout(function () { location.reload(); }, 600);
    } catch (err) {
      tip('注入失败：' + (err && err.message || err));
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
`;

/* --------------------------------------------------------------------------
 * HTML 夹具分发与改写
 * ------------------------------------------------------------------------ */

function normalizePathname(pathname: string): string {
    if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
    return pathname;
}

function pickFixture(site: Site, pathname: string): string | null {
    const p = normalizePathname(pathname);
    if (site === 'javdb') {
        if (p === '/') return 'javdb-home.html';
        if (p === '/tags' || p === '/search' || p === '/top250') return 'javdb-list.html';
        if (p.startsWith('/v/')) return 'javdb-detail.html';
        if (p.startsWith('/actors/')) return 'javdb-actor.html';
        if (p.startsWith('/lists/')) return 'javdb-self-list.html';
        return null;
    }
    if (p === '/' || p === '/cn' || p === '/dm247/cn') return 'missav-home.html';
    if (p === '/dm278/cn/chinese-subtitle') return 'missav-chinese-subtitle.html';
    if (p === '/dm301/cn/today-hot') return 'missav-today-hot.html';
    if (p === '/cn/saved') return 'missav-saved.html';
    if (/^\/cn\/[^/]+$/.test(p)) return 'missav-detail.html';
    return null;
}

const LIST_FIXTURES: Record<string, true> = {
    'javdb-home.html': true,
    'javdb-list.html': true,
    'javdb-actor.html': true,
    'javdb-self-list.html': true,
    'missav-chinese-subtitle.html': true,
    'missav-today-hot.html': true
};

const NEXT_LINK_RE = /<a\b[^>]*?(?:rel="next"|class="[^"]*\bpagination-next\b[^"]*")[^>]*>[\s\S]*?<\/a>/g;

/**
 * 分页模拟：`?page=N`（N>=2）把 DEMO-001..008 偏移为 DEMO-101..108，
 * 并把「下一页」指到 N+1；第 3 页起移除下一页链接（便于验证瀑布流终止）。
 */
function applyPagination(html: string, file: string, page: number): string {
    if (page < 2 || LIST_FIXTURES[file] !== true) return html;
    let out = html
        .replace(/DEMO-00([1-8])/g, (_m, d: string) => `DEMO-10${d}`)
        .replace(/demo-00([1-8])/g, (_m, d: string) => `demo-10${d}`)
        .replace(/\/v\/DEMO0([1-8])/g, (_m, d: string) => `/v/DEMO1${d}`);
    if (page >= 3) {
        out = out.replace(NEXT_LINK_RE, '');
    } else {
        out = out.replace(NEXT_LINK_RE, (anchor) => anchor.replace(/page=2\b/g, `page=${page + 1}`));
    }
    return out;
}

/** 把夹具里的根相对链接补成绝对 URL：DOMParser 解析下一页时基准不确定，
 *  绝对链接可彻底避免 `GM_xmlhttpRequest` 抓到 about: 之类的歧义地址。 */
function absolutizeLinks(html: string, origin: string, pathname: string): string {
    return html
        .replace(/((?:href|src)=")\/(?!\/)/g, `$1${origin}/`)
        .replace(/href="\?/g, `href="${origin}${pathname}?`);
}

function injectSandbox(html: string): string {
    const tags = [
        ...STYLE_ORDER.map((name) => `<link rel="stylesheet" href="/__libs/${name}">`),
        '<script src="/__sandbox/gm-shim.js"></script>',
        ...SCRIPT_ORDER.map((name) => `<script src="/__libs/${name}"></script>`),
        '<script src="/__dist/monkey-jhs-disassemble.user.js"></script>',
        '<script src="/__sandbox/console.js"></script>'
    ].join('\n');
    return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${tags}\n</body>`) : html + tags;
}

/* --------------------------------------------------------------------------
 * 请求处理
 * ------------------------------------------------------------------------ */

function corsHeaders(): Record<string, string> {
    return {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
    };
}

function jsonResponse(data: unknown, status = 200): Response {
    return new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders() }
    });
}

function resolveSite(req: Request, url: URL): { site: Site; pathname: string } {
    const query = url.searchParams.get('site');
    if (query === 'javdb' || query === 'missav') return { site: query, pathname: url.pathname };
    if (url.pathname.startsWith('/__javdb/')) {
        return { site: 'javdb', pathname: `/${url.pathname.slice('/__javdb/'.length)}` };
    }
    if (url.pathname.startsWith('/__missav/')) {
        return { site: 'missav', pathname: `/${url.pathname.slice('/__missav/'.length)}` };
    }
    const host = (req.headers.get('host') || '').toLowerCase().split(':')[0];
    if (host.includes('missav')) return { site: 'missav', pathname: url.pathname };
    return { site: 'javdb', pathname: url.pathname };
}

async function serveFixture(site: Site, pathname: string, page: number, origin: string): Promise<Response> {
    const file = pickFixture(site, pathname);
    if (!file) {
        return new Response(
            `沙箱 404：${site} 未配置 ${pathname}\n可用路径见 dev-sandbox/README.md\n`,
            { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } }
        );
    }
    const fixturePath = path.join(FIXTURE_DIR, file);
    if (!(await Bun.file(fixturePath).exists())) {
        return new Response(`夹具缺失：${fixturePath}\n`, {
            status: 500,
            headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
        });
    }
    const html = injectSandbox(absolutizeLinks(applyPagination(await Bun.file(fixturePath).text(), file, page), origin, pathname));
    return new Response(html, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    });
}

async function serveLib(name: string): Promise<Response> {
    const rel = LIB_FILES[name];
    if (!rel) return new Response('未知库\n', { status: 404 });
    const abs = path.join(ROOT, rel);
    if (!(await Bun.file(abs).exists())) {
        return new Response(`库文件缺失：${rel}（先安装依赖）\n`, { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    const type = name.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8';
    return new Response(Bun.file(abs).stream(), {
        headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600' }
    });
}

async function serveDist(): Promise<Response> {
    if (!(await Bun.file(DIST_FILE).exists())) {
        return new Response('未找到 dist/monkey-jhs-disassemble.user.js，请先执行 `bun run build`\n', {
            status: 404,
            headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
        });
    }
    return new Response(Bun.file(DIST_FILE).stream(), {
        headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }
    });
}

async function serveGmShim(): Promise<Response> {
    const initial = Object.fromEntries(gmStore);
    const readLib = async (name: string): Promise<string> => {
        const rel = LIB_FILES[name];
        if (!rel) return '';
        const abs = path.join(ROOT, rel);
        return (await Bun.file(abs).exists()) ? Bun.file(abs).text() : '';
    };
    const resources: Record<string, string> = {
        // layer.css 已由 STYLE_ORDER 通过本地 /__libs/layer.css 加载，避免相对图片回源 CDN
        jhs_css_layer: '',
        jhs_css_toastify: await readLib('toastify.css'),
        jhs_css_viewer: await readLib('viewer.css'),
        jhs_css_tabulator: await readLib('tabulator.css'),
        jhs_css_shoelace_light: await readLib('shoelace-light.css'),
        jhs_css_shoelace_dark: await readLib('shoelace-dark.css')
    };
    const stylesRoot = path.join(ROOT, 'src/styles');
    for (const relKey of listStyleRelKeys(stylesRoot)) {
        const abs = path.join(stylesRoot, relKey);
        if (await Bun.file(abs).exists()) {
            resources[styleResourceName(relKey)] = await Bun.file(abs).text();
        }
    }
    const boot = { clientId: randomUUID(), initial, port: PORT, resources };
    const body = `window.__SANDBOX_BOOT__ = ${JSON.stringify(boot)};\n${GM_SHIM_SOURCE}`;
    return new Response(body, {
        headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders() }
    });
}

function serveConsole(): Response {
    return new Response(CONSOLE_SOURCE, {
        headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders() }
    });
}

function serveGmEvents(url: URL): Response {
    const clientId = url.searchParams.get('client') || randomUUID();
    const heartbeat = setInterval(() => {
        for (const client of sseClients) {
            if (client.clientId !== clientId) continue;
            try { client.controller.enqueue(encoder.encode(': ping\n\n')); }
            catch {
                clearInterval(client.heartbeat);
                sseClients.delete(client);
            }
        }
    }, 15000);

    const stream = new ReadableStream<Uint8Array>({
        start(controller) {
            sseClients.add({ clientId, controller, heartbeat });
            controller.enqueue(encoder.encode(': connected\n\n'));
        },
        cancel() {
            clearInterval(heartbeat);
            for (const client of sseClients) {
                if (client.clientId === clientId) sseClients.delete(client);
            }
        }
    });
    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-store',
            Connection: 'keep-alive',
            ...corsHeaders()
        }
    });
}

async function readJson(req: Request): Promise<Record<string, unknown>> {
    try {
        const parsed: unknown = await req.json();
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
        return {};
    }
}

async function handleGm(req: Request, url: URL): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders() });

    if (url.pathname === '/__gm/all' && req.method === 'GET') {
        return jsonResponse(Object.fromEntries(gmStore));
    }
    if (url.pathname === '/__gm/events' && req.method === 'GET') {
        return serveGmEvents(url);
    }
    if (url.pathname === '/__gm/set' && req.method === 'POST') {
        const body = await readJson(req);
        const key = typeof body.key === 'string' ? body.key : '';
        if (!key) return jsonResponse({ ok: false, error: 'key 必须是非空字符串' }, 400);
        writeGm(key, body.value, typeof body.clientId === 'string' ? body.clientId : undefined);
        return jsonResponse({ ok: true });
    }
    if (url.pathname === '/__gm/delete' && req.method === 'POST') {
        const body = await readJson(req);
        const key = typeof body.key === 'string' ? body.key : '';
        if (!key) return jsonResponse({ ok: false, error: 'key 必须是非空字符串' }, 400);
        writeGm(key, undefined, typeof body.clientId === 'string' ? body.clientId : undefined);
        return jsonResponse({ ok: true });
    }
    if (url.pathname === '/__gm/seed' && req.method === 'POST') {
        seedGmStore();
        return jsonResponse({ ok: true, keys: gmStore.size });
    }
    if (url.pathname === '/__gm/reset' && req.method === 'POST') {
        const cleared = gmStore.size;
        for (const key of Array.from(gmStore.keys())) writeGm(key, undefined);
        return jsonResponse({ ok: true, cleared });
    }
    return jsonResponse({ ok: false, error: '未知的 GM 路由' }, 404);
}

const server = Bun.serve({
    port: PORT,
    hostname: '0.0.0.0',
    async fetch(req: Request): Promise<Response> {
        const url = new URL(req.url);

        if (url.pathname.startsWith('/__gm/')) return handleGm(req, url);
        if (url.pathname === '/__sandbox/gm-shim.js') return await serveGmShim();
        if (url.pathname === '/__sandbox/console.js') return serveConsole();
        if (url.pathname === '/__dist/monkey-jhs-disassemble.user.js') return serveDist();
        if (url.pathname.startsWith('/__libs/')) {
            return serveLib(decodeURIComponent(url.pathname.slice('/__libs/'.length)));
        }

        // 默认 localhost 的 href 不含 javdb，发行版据此不注册任何 JavDB 插件；
        // 页面请求一律跳到对应子域（IP 主机无法解析 *.localhost，保留 ?site= 兜底）。
        const host = (req.headers.get('host') || '').toLowerCase().split(':')[0];
        if (host === 'localhost') {
            const targetHost = url.searchParams.get('site') === 'missav' ? 'missav.ws.localhost' : 'javdb.localhost';
            return new Response(null, {
                status: 302,
                headers: {
                    Location: `http://${targetHost}:${PORT}${url.pathname}${url.search}`,
                    'Cache-Control': 'no-store'
                }
            });
        }

        const { site, pathname } = resolveSite(req, url);
        const page = Math.max(1, Math.floor(Number(url.searchParams.get('page') || '1')) || 1);
        return serveFixture(site, pathname, page, url.origin);
    }
});

console.log(`沙箱服务已启动：http://localhost:${server.port}`);
console.log(`  JavDB   http://javdb.localhost:${server.port}/`);
console.log(`  MissAV  http://missav.ws.localhost:${server.port}/dm247/cn`);
console.log('  首次使用先点控制台「注入演示数据」；Ctrl+C 停止。');