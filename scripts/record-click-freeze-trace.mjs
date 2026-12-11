/**
 * [INPUT]: 已打开且授权本机远程调试的 Chrome、JavDB 清单链接。
 * [OUTPUT]: 按目标卡数各一份 Chromium Performance trace（.trace.json.gz）与摘要（.summary.json），保存在本机。
 * [POS]: 性能诊断命令；不进入用户脚本产物。录制器由 2026-12-12 的临时点卡取证脚本整理入仓。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 *
 * 用法：bun run scripts/record-click-freeze-trace.mjs JAVDB_LIST_URL [--targets=120,240] [--out-dir=目录] [--cdp=ws://...] [--tail=4000] [--settle]
 * 说明：每个目标都先点「加载全部」，等卡片数达到目标且按钮仍在 loading 时用真实鼠标事件点击同一张卡片；
 *      站点会用 layer iframe 打开详情，脚本同时记录列表页与详情页。`--settle` 改为等加载终态稳定后再点击。
 * Windows 路径请写 `C:/Users/...`；Git Bash 风格 `/c/Users/...` 会被自动归一化，避免落到 `C:\c\...`。
 * 隐私：Native trace 可能包含其他标签页 URL 与脚本来源；不截屏、不上传、不读取请求体或 Cookie。
 */
import { createWriteStream as jhsClickWriter } from 'node:fs';
import * as jhsClickFs from 'node:fs/promises';
import * as jhsClickOs from 'node:os';
import * as jhsClickPath from 'node:path';
import { EventEmitter as JhsClickEvents, once as jhsClickOnce } from 'node:events';
import { Readable as JhsClickReadable } from 'node:stream';
import { pipeline as jhsClickPipe } from 'node:stream/promises';
import { setTimeout as jhsClickDelay } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const jhsClickChromeEndpoint = (async function () {
  if (!process.env.LOCALAPPDATA)
    throw new Error("未找到 Chrome 的本机调试目录");
  const state = await jhsClickFs.readFile(jhsClickPath.join(process.env.LOCALAPPDATA, "Google", "Chrome", "User Data", "DevToolsActivePort"), "utf8");
  const [port, path] = state.trim().split(/\r?\n/);
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535 || !/^\/devtools\/browser\/[a-f\d-]+$/i.test(path))
    throw new Error("Chrome 本机调试端点无效");
  return `ws://127.0.0.1:${port}${path}`;
});
const jhsClickCdp = (async function (endpoint) {
  const address = new URL(endpoint);
  if (address.protocol !== "ws:" || !["127.0.0.1", "[::1]"].includes(address.hostname) || address.username || address.password || address.search || address.hash || !/^\/devtools\/browser\/[a-f\d-]+$/i.test(address.pathname))
    throw new Error("只接入授权的本机 Chrome");
  const socket = new WebSocket(endpoint);
  const events = new JhsClickEvents;
  const stopped = new AbortController;
  const stop = () => stopped.abort(new Error("Chrome 调试连接已断开"));
  socket.addEventListener("close", stop, { once: true });
  socket.addEventListener("error", stop, { once: true });
  const opts = (ms) => ({ signal: AbortSignal.any([stopped.signal, AbortSignal.timeout(ms)]) });
  await jhsClickOnce(socket, "open", opts(50000));
  socket.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    events.emit(m.id ? `reply:${m.id}` : m.method, m);
  });
  let next = 0;
  return {
    async send(method, params = {}, sessionId, ms = 12000) {
      stopped.signal.throwIfAborted();
      const id = ++next;
      const reply = jhsClickOnce(events, `reply:${id}`, opts(ms));
      socket.send(JSON.stringify({ id, method, params, sessionId }));
      const [m] = await reply;
      if (m.error)
        throw new Error(`${method}: ${m.error.message}`);
      return m.result;
    },
    once: (name, ms) => jhsClickOnce(events, name, opts(ms)).then(([m]) => m.params),
    on: (name, fn) => {
      events.on(name, fn);
      return () => events.off(name, fn);
    },
    close: () => socket.close()
  };
});
const jhsClickPageFn = (async function (cdp, sid, func, arg, contextId) {
  const ans = await cdp.send("Runtime.evaluate", {
    expression: `(${func.toString()})(${JSON.stringify(arg)})`,
    returnByValue: true,
    awaitPromise: true,
    ...contextId === undefined ? {} : { contextId }
  }, sid);
  if (ans.exceptionDetails)
    throw new Error(ans.exceptionDetails.exception?.description ?? ans.exceptionDetails.text);
  return ans.result.value;
});
const jhsClickStartTrace = (async function (cdp) {
  await cdp.send("Tracing.start", {
    transferMode: "ReturnAsStream",
    streamFormat: "json",
    streamCompression: "gzip",
    traceConfig: { recordMode: "recordUntilFull", traceBufferSizeInKb: 98304, excludedCategories: ["*"], includedCategories: [
      "toplevel",
      "blink.user_timing",
      "loading",
      "input",
      "latencyInfo",
      "benchmark",
      "devtools.timeline",
      "v8",
      "v8.execute",
      "cc",
      "gpu",
      "disabled-by-default-devtools.timeline",
      "disabled-by-default-devtools.timeline.frame",
      "disabled-by-default-devtools.timeline.stack",
      "disabled-by-default-v8.cpu_profiler",
      "disabled-by-default-v8.gc"
    ] }
  });
});
const jhsClickSaveTrace = (async function (cdp, out) {
  const [done] = await Promise.all([cdp.once("Tracing.tracingComplete", 35000), cdp.send("Tracing.end")]);
  const handle = done.stream;
  if (!handle)
    throw new Error("Chrome 未返回 trace 数据流");
  const partial = `${out}.partial`;
  async function* stream() {
    let first = true;
    for (;; ) {
      const { data, base64Encoded, eof } = await cdp.send("IO.read", { handle, size: 262144 });
      const chunk = Buffer.from(data, base64Encoded ? "base64" : "utf8");
      if (first && (chunk[0] !== 31 || chunk[1] !== 139))
        throw new Error("Chrome 未返回 gzip trace");
      first = false;
      if (chunk.length)
        yield chunk;
      if (eof)
        break;
    }
  }
  try {
    await jhsClickPipe(JhsClickReadable.from(stream()), jhsClickWriter(partial, { flags: "wx", mode: 384 }));
    await jhsClickFs.rename(partial, out);
  } catch (error) {
    await jhsClickFs.rm(partial, { force: true });
    throw error;
  } finally {
    await cdp.send("IO.close", { handle }).catch(() => {});
  }
  return Boolean(done.dataLossOccurred);
});
const jhsClickPreflight = (function ({ expected, href }) {
  if (location.origin + location.pathname.replace(/\/$/, "") !== expected)
    return { route: false };
  const list = document.querySelector(".movie-list");
  const load = document.querySelector('.jhs-load-all-btn[data-state="idle"]:not(:disabled)');
  if (document.visibilityState !== "visible" || !list || !load?.getClientRects().length)
    return { route: true, visible: document.visibilityState === "visible", load: Boolean(load) };
  for (const a of list.querySelectorAll(":scope > .item a[href]")) {
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !/^\/v\/[\w-]+\/?$/.test(url.pathname) || href && url.origin + url.pathname.replace(/\/$/, "") !== href)
      continue;
    const area = (a.querySelector(".cover, img") ?? a).getBoundingClientRect();
    const left = Math.max(0, area.left), right = Math.min(innerWidth, area.right), top = Math.max(0, area.top), bottom = Math.min(innerHeight, area.bottom);
    if (right - left < 8 || bottom - top < 8)
      continue;
    for (const v of [0.5, 0.35, 0.65]) {
      const x = Math.round((left + right) / 2), y = Math.round(top + (bottom - top) * v);
      const hit = document.elementFromPoint(x, y);
      if (hit?.closest("a[href]") === a && !hit.closest('button,input,[role="button"],[contenteditable="true"]')) {
        return { route: true, ready: true, count: list.querySelectorAll(":scope > .item").length, href: a.href, point: { x, y } };
      }
    }
  }
  return { route: true, visible: true, load: true, card: false };
});
const jhsClickArmPage = (function ({ minimum, href, x, y }) {
  const list = document.querySelector(".movie-list");
  const load = document.querySelector('.jhs-load-all-btn[data-state="idle"]:not(:disabled)');
  if (!list || !load || document.visibilityState !== "visible")
    throw new Error("录制开始时清单页不在前台或按钮已变更");
  const count = () => list.querySelectorAll(":scope > .item").length;
  const report = (kind, extra = {}) => {
    performance.mark(`jhs-click-native:${kind}`);
    globalThis.__ompJhsClickTrace(JSON.stringify({ kind, count: count(), state: load.dataset.state, visible: document.visibilityState, t: performance.now(), ...extra }));
  };
  let reached = false, clicked = false;
  const observer = new MutationObserver(() => {
    if (count() < minimum)
      return;
    reached = true;
    observer.disconnect();
    report("threshold");
  });
  observer.observe(list, { childList: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible")
      report(clicked ? "list-hidden" : "backgrounded");
    else if (clicked)
      report("list-visible");
  });
  const match = (event) => event.target instanceof Element && event.target.closest("a[href]")?.href === href;
  const samePoint = (event) => Math.abs(x - event.clientX) <= 1 && Math.abs(y - event.clientY) <= 1;
  const hover = (event) => {
    if (!reached || !event.isTrusted || !samePoint(event))
      return;
    document.removeEventListener("pointermove", hover, true);
    report("hover", { match: match(event) });
  };
  document.addEventListener("pointermove", hover, true);
  document.addEventListener("pointerdown", (event) => {
    if (reached && event.isTrusted && samePoint(event) && match(event))
      report("pointerdown");
  }, true);
  document.addEventListener("click", (event) => {
    if (clicked || !reached || !event.isTrusted || !samePoint(event) || !match(event))
      return;
    clicked = true;
    report("click", { trusted: true });
  }, true);
  report("load");
  load.click();
  return true;
});
const jhsClickReadDetail = (function ({ expected, mark }) {
  if (location.origin + location.pathname.replace(/\/$/, "") !== expected)
    return null;
  if (mark)
    performance.mark("jhs-click-native:detail-observed");
  const nav = performance.getEntriesByType("navigation")[0];
  const fcp = performance.getEntriesByName("first-contentful-paint")[0];
  return { visible: document.visibilityState === "visible", readyState: document.readyState, now: performance.now(), nav: nav && { responseStart: nav.responseStart, responseEnd: nav.responseEnd, domContentLoaded: nav.domContentLoadedEventEnd, loadEvent: nav.loadEventEnd }, fcp: fcp?.startTime ?? null };
});
const jhsClickPathOf = (function jhsClickPathOf(value) {
    try { const u=new URL(value); return u.origin+u.pathname.replace(/\/$/,''); } catch { return ''; }
});
const jhsClickRun = (async function jhsClickRun(cdp,{url,minimum,href,dir,tail=4000}) {
    const expected=jhsClickPathOf(url);
    const u=new URL(url);
    if (!(u.origin==='https://javdb.com'||(u.protocol==='http:'&&u.hostname==='javdb.localhost')) || u.username || u.password || !/^\/lists\/[\w-]+\/?$/.test(u.pathname)) throw new Error('只允许指定的 JavDB 清单或本地夹具');
    const info={minimum,ok:false,delivery:{}};
    const output=jhsClickPath.join(dir,`${minimum}.trace.json.gz`);
    const summaryPath=jhsClickPath.join(dir,`${minimum}.summary.json`);
    const {targetId}=await cdp.send('Target.createTarget',{url:'about:blank'});
    let ses, detail, detailSession, detailContextId, traced=false, stopInbox=()=>{}, stopWindow=()=>{};
    try {
        ses=(await cdp.send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
        await cdp.send('Page.enable',{},ses);
        const nav=await cdp.send('Page.navigate',{url},ses);
        if(nav.errorText) throw new Error('测试清单导航失败：'+nav.errorText);
        await cdp.send('Page.bringToFront',{},ses);
        let ready;
        const deadline=Date.now()+18_000;
        let last;
        while(Date.now()<deadline){
            try { last=await jhsClickPageFn(cdp,ses,jhsClickPreflight,{expected,href}); } catch(e) { if(!/context|navigation/i.test(e.message)) throw e; }
            if(last?.ready) {ready=last;break;}
            await jhsClickDelay(125);
        }
        if(!ready) throw new Error(last?.route ? `清单未就绪：前台=${last.visible??false}，加载按钮=${last.load??false}，可见目标卡片=${last.card??false}` : '未打开指定清单；本轮未点击');
        if(ready.count>=minimum) throw new Error('初始卡数已达到本档阈值，不能作为加载途中对照');
        href=ready.href;
        const destination=jhsClickPathOf(href);
        const {frameTree:{frame:{id:frameId}}}=await cdp.send('Page.getFrameTree',{},ses);
        const {executionContextId}=await cdp.send('Page.createIsolatedWorld',{frameId,worldName:'omp-jhs-native-click-observation'},ses);
        await cdp.send('Runtime.enable',{},ses);
        await cdp.send('Runtime.addBinding',{name:'__ompJhsClickTrace',executionContextId},ses);
        const known=new Set((await cdp.send('Target.getTargets')).targetInfos.map(t=>t.targetId));
        const marks=new Map();
        const pulse=new JhsClickEvents();
        stopInbox=cdp.on('Runtime.bindingCalled',m=>{
            if(m.sessionId!==ses||m.params.name!=='__ompJhsClickTrace'||m.params.executionContextId!==executionContextId) return;
            const value=JSON.parse(m.params.payload);
            marks.set(value.kind,value);
            pulse.emit('update');
        });
        let pageOpenedExpected=false;
        stopWindow=cdp.on('Page.windowOpen',m=>{
            if(m.sessionId===ses&&jhsClickPathOf(m.params.url)===destination) pageOpenedExpected=true;
        });
        async function getMark(kind,timeout){
            const signal=AbortSignal.timeout(timeout);
            while(!marks.has(kind)){
                if(marks.has('backgrounded')) throw new Error('点击前测试标签进入后台');
                try{ await jhsClickOnce(pulse,'update',{signal}); }catch{ throw new Error('没有收到浏览器实际事件：'+kind); }
            }
            return marks.get(kind);
        }
        async function mouse(type, params={}) {
            const t=performance.now();
            await cdp.send('Input.dispatchMouseEvent',{type,...ready.point,...params},ses);
            info.delivery[type]=Math.round(performance.now()-t);
        }
        async function seeDetail(){
            const stop=Date.now()+9_000;
            while(Date.now()<stop){
                const {frameTree}=await cdp.send('Page.getFrameTree',{},ses);
                const frames=[...(frameTree.childFrames??[])];
                while(frames.length){
                    const {frame,childFrames}=frames.pop();
                    if(jhsClickPathOf(frame.url)===destination){
                        detail={id:targetId,own:true,mode:'iframe'};
                        detailSession=ses;
                        ({executionContextId:detailContextId}=await cdp.send('Page.createIsolatedWorld',{
                            frameId:frame.id,worldName:'omp-jhs-detail-observation'
                        },ses));
                        const seen=await jhsClickPageFn(cdp,ses,jhsClickReadDetail,{expected:destination,mark:true},detailContextId);
                        if(seen) return {mode:detail.mode,first:seen};
                    }
                    if(childFrames) frames.push(...childFrames);
                }
                const {targetInfos}=await cdp.send('Target.getTargets');
                const matching=targetInfos.filter(t=> t.type==='page' && (t.targetId===targetId||!known.has(t.targetId)) && jhsClickPathOf(t.url)===destination);
                const candidate=matching.find(t=>t.targetId===targetId||t.openerId===targetId||t.openerFrameId===frameId) ?? (matching.length===1?matching[0]:null);
                if(candidate){
                    const own=candidate.targetId===targetId||candidate.openerId===targetId||candidate.openerFrameId===frameId||pageOpenedExpected;
                    detail={id:candidate.targetId,own,mode:candidate.targetId===targetId?'same-tab':'new-tab'};
                    detailSession=detail.id===targetId?ses:(await cdp.send('Target.attachToTarget',{targetId:detail.id,flatten:true})).sessionId;
                    const firstDeadline=Date.now()+2500;
                    while(Date.now()<firstDeadline){
                        let seen;
                        try{seen=await jhsClickPageFn(cdp,detailSession,jhsClickReadDetail,{expected:destination,mark:true});}catch(e){if(!/context|navigation/i.test(e.message)) throw e;}
                        if(seen) return {mode:detail.mode,first:seen};
                        await jhsClickDelay(90);
                    }
                    throw new Error('找到详情标签，但未在预期视频页取得导航证据');
                }
                await jhsClickDelay(100);
            }
            throw new Error('已点击卡片，但未观察到同一视频的详情页导航');
        }
        info.initial=ready.count;
        await jhsClickStartTrace(cdp);
        traced=true;
        try {
            await jhsClickPageFn(cdp,ses,jhsClickArmPage,{minimum,href,...ready.point},executionContextId);
            info.threshold=await getMark('threshold',23_000);
            if(info.threshold.visible!=='visible'||info.threshold.state!=='loading') throw new Error('卡片阈值未在前台逐批加载阶段达到');
            await mouse('mouseMoved');
            info.hover=await getMark('hover',3000);
            if(!info.hover.match||info.hover.visible!=='visible'||info.hover.state!=='loading') throw new Error('鼠标未落在同一张仍处于加载中的可见卡片；没有按下');
            await mouse('mousePressed',{button:'left',buttons:1,clickCount:1});
            await mouse('mouseReleased',{button:'left',buttons:0,clickCount:1});
            info.click=await getMark('click',3000);
            const [observation]=await Promise.all([seeDetail(),jhsClickDelay(tail)]);
            info.detail={...observation,final:await jhsClickPageFn(cdp,detailSession,jhsClickReadDetail,{expected:destination,mark:false},detailContextId)};
            info.pointerdown=marks.get('pointerdown');
            info.listHidden=marks.get('list-hidden');
            info.ok=info.click.trusted&&info.click.visible==='visible'&&info.click.state==='loading'&&info.click.count>=minimum&&(minimum!==120||info.click.count===120)&&Boolean(info.detail.final);
            if(!info.ok) info.error='实际点击或导航条件不匹配，trace 仅作参考';
        } finally { info.dataLoss=await jhsClickSaveTrace(cdp,output); }
    } catch(e) {
        info.ok=false;
        info.error=String(e.message).replace(/https?:\/\/\S+/g,'<测试页>');
    } finally {
        stopInbox();
        stopWindow();
        if(detail?.id!==targetId&&detail?.own) await cdp.send('Target.closeTarget',{targetId:detail.id}).catch(()=>{});
        else if(detailSession && detailSession!==ses) await cdp.send('Target.detachFromTarget',{sessionId:detailSession}).catch(()=>{});
        await cdp.send('Target.closeTarget',{targetId}).catch(()=>{});
    }
    info.ok=info.ok&&!info.dataLoss;
    if(traced&&await Bun.file(output).exists()) info.trace=output;
    await jhsClickFs.writeFile(summaryPath,JSON.stringify(info,null,2)+'\n',{mode:0o600,flag:'wx'});
    return {info,href};
});

const usage =
    '用法：bun run scripts/record-click-freeze-trace.mjs JAVDB_LIST_URL [--targets=120,240] [--out-dir=目录] [--cdp=ws://127.0.0.1:端口/devtools/browser/ID] [--tail=4000] [--settle]';
const { values, positionals } = parseArgs({
    options: {
        targets: { type: 'string', default: '120,240' },
        'out-dir': { type: 'string' },
        cdp: { type: 'string' },
        tail: { type: 'string', default: '4000' },
        settle: { type: 'boolean', default: false }
    },
    allowPositionals: true
});
const url = positionals[0];
if (!url) {
    console.error(usage);
    process.exit(2);
}
const targets = [...new Set(String(values.targets).split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
if (!targets.length) {
    console.error('--targets 至少包含一个正整数');
    process.exit(2);
}
const tail = Number(values.tail);
if (!Number.isFinite(tail) || tail < 0) {
    console.error('--tail 必须是非负毫秒数');
    process.exit(2);
}
/** 归一化 Git Bash 风格盘符路径（/c/Users/... → C:/Users/...），避免 Windows path.resolve 生成 C:\\c\\...。 */
function normalizeWindowsPath(value) {
    if (process.platform !== 'win32') return value;
    const match = /^\/([A-Za-z])\/(.*)$/.exec(value);
    return match ? `${match[1].toUpperCase()}:/${match[2]}` : value;
}
const dir = values['out-dir']
    ? jhsClickPath.resolve(normalizeWindowsPath(values['out-dir']))
    : await jhsClickFs.mkdtemp(jhsClickPath.join(jhsClickOs.homedir(), 'Downloads', 'jhs-click-native-trace-'));
await jhsClickFs.mkdir(dir, { recursive: true });
let cdp;
let href;
let failed = false;
try {
    cdp = await jhsClickCdp(values.cdp ?? (await jhsClickChromeEndpoint()));
    for (const minimum of targets) {
        const { info, href: clicked } = await jhsClickRun(cdp, {
            url,
            minimum,
            href,
            dir,
            tail,
            settle: values.settle
        });
        console.log(JSON.stringify({ target: minimum, ...info }));
        if (!info.ok) {
            failed = true;
            break;
        }
        href ??= clicked;
    }
    console.log('输出目录：' + dir);
} catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    failed = true;
} finally {
    cdp?.close();
}
if (failed) process.exitCode = 1;
