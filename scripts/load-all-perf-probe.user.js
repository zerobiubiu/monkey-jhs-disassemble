// ==UserScript==
// @name         JavDB 加载全部卡顿诊断
// @namespace    https://github.com/zerobiubiu/monkey-jhs-disassemble
// @version      1.0.0
// @description  只读性能探针：自动点击「加载全部」，记录长任务、LoAF、帧间隔、MutationObserver 回调与 CSS 合成提示；不修改服务器/清单数据。
// @match        https://javdb.com/*
// @match        https://*.javdb.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

/**
 * 使用：
 * 1. Tampermonkey 安装本脚本（必须在主脚本之前注入；@run-at document-start）。
 * 2. 打开清单页，确认「加载全部」按钮处于 idle；若已自动加载完/按钮消失，刷新后重试或先切到点击模式。
 * 3. Console 执行：__JHS_PERF__.start()
 * 4. 等待自动报告；Console 会打印 tables，JSON 会尝试复制到剪贴板。
 *
 * 可选：
 *   __JHS_PERF__.start({ click: false })  自己点按钮，脚本只观测
 *   __JHS_PERF__.download()               下载最近一次报告 JSON
 *   __JHS_PERF__.lastReport               最近一次报告对象
 *
 * 说明：只读探针。只覆盖「加载全部」到 success/partial/error 后 1.2s，
 * 不自动滚动、不模拟鼠标悬停；加载完成后的滚动/悬停卡顿请在 DevTools
 * Performance 手动录制，否则报告可能显示正常但漏掉真实瓶颈。
 * MutationObserver 包装会增加少量调试开销，但能定位
 * 「哪个观察者、哪个选择器、哪段脚本」在阻塞。
 */
(() => {
    'use strict';

    if (window.__JHS_PERF__) return;

    const PROBE_VERSION = '1.0.0';
    const NativeMutationObserver = window.MutationObserver;
    const moStats = new Map();
    let nextMoId = 0;
    let active = false;
    let currentPhase = 'preclick';

    const now = () => performance.now();

    /** 从构造 MutationObserver 的调用栈提取来源（脚本/函数）。 */
    function captureOrigin() {
        const stack = String(new Error().stack || '');
        const lines = stack
            .split('\n')
            .map((line) => line.trim())
            .filter(
                (line) =>
                    line &&
                    !line.includes('captureOrigin') &&
                    !line.includes('JhsPerfMutationObserver') &&
                    !/^Error\b/.test(line)
            );
        return lines.slice(0, 3).join(' | ') || 'unknown';
    }

    /** Mutation 目标的可读签名。 */
    function labelTarget(node) {
        if (!node) return 'null';
        if (node === document) return '#document';
        if (node === document.body) return 'body';
        if (node.nodeType === Node.TEXT_NODE) return '#text';
        if (node instanceof Element) {
            const cls = Array.from(node.classList || []).slice(0, 3).join('.');
            return `${node.tagName.toLowerCase()}${cls ? '.' + cls : ''}`;
        }
        return node.nodeName || 'node';
    }

    /** 记录一个 MutationObserver 回调。 */
    function recordMutation(id, origin, records, syncMs, asyncMs) {
        if (!active) return;
        let entry = moStats.get(id);
        if (!entry) {
            entry = {
                id,
                origin,
                calls: 0,
                syncMs: 0,
                asyncMs: 0,
                maxSyncMs: 0,
                maxAsyncMs: 0,
                records: 0,
                targets: new Map()
            };
            moStats.set(id, entry);
        }
        entry.calls++;
        entry.syncMs += syncMs;
        entry.maxSyncMs = Math.max(entry.maxSyncMs, syncMs);
        entry.asyncMs += asyncMs;
        entry.maxAsyncMs = Math.max(entry.maxAsyncMs, asyncMs);
        entry.records += records.length;
        for (const mutation of records) {
            const key = labelTarget(mutation.target);
            entry.targets.set(key, (entry.targets.get(key) || 0) + 1);
        }
    }

    // 在 document-start 包装 MutationObserver：必须早于主脚本创建观察者。
    if (NativeMutationObserver) {
        window.MutationObserver = class JhsPerfMutationObserver extends NativeMutationObserver {
            constructor(callback) {
                const id = ++nextMoId;
                const origin = captureOrigin();
                super(function (records, observer) {
                    if (!active) return callback.call(this, records, observer);
                    const started = now();
                    let result;
                    try {
                        result = callback.call(this, records, observer);
                    } catch (error) {
                        recordMutation(id, origin, records, now() - started, 0);
                        throw error;
                    }
                    const syncMs = now() - started;
                    if (result && typeof result.then === 'function') {
                        result.then(
                            () => recordMutation(id, origin, records, syncMs, now() - started),
                            () => recordMutation(id, origin, records, syncMs, now() - started)
                        );
                    } else {
                        recordMutation(id, origin, records, syncMs, 0);
                    }
                    return result;
                });
            }
        };
    }

    /** 等待加载全部按钮出现。 */
    function waitForButton(timeoutMs) {
        return new Promise((resolve) => {
            const started = now();
            const timer = setInterval(() => {
                const btn = document.querySelector('.jhs-load-all-btn');
                if (btn) {
                    clearInterval(timer);
                    resolve(btn);
                } else if (now() - started >= timeoutMs) {
                    clearInterval(timer);
                    resolve(null);
                }
            }, 100);
        });
    }

    /** 统计 rAF 帧间隔。 */
    function summarizeGaps(gaps) {
        if (!gaps.length) {
            return { frames: 0, p50: 0, p95: 0, max: 0, over16: 0, over50: 0, over100: 0 };
        }
        const values = gaps.map((item) => item.gap).sort((a, b) => a - b);
        return {
            frames: values.length,
            p50: +values[Math.floor(values.length * 0.5)].toFixed(2),
            p95: +values[Math.floor(values.length * 0.95)].toFixed(2),
            max: +values[values.length - 1].toFixed(2),
            over16: values.filter((value) => value > 16.7).length,
            over50: values.filter((value) => value > 50).length,
            over100: values.filter((value) => value > 100).length
        };
    }

    /** 统计 CSS 规则里可能触发合成/高成本匹配的 selector。 */
    function inspectCss() {
        const entries = [];
        const hasRules = [];
        const tokens = [
            ['backdrop-filter', /backdrop-filter\s*:/i],
            ['filter', /(^|[;{\s])filter\s*:/i],
            ['will-change', /will-change\s*:/i]
        ];

        const visit = (rules) => {
            for (const rule of rules) {
                try {
                    if (!rule.selectorText && rule.cssRules && rule.cssRules.length) {
                        visit(rule.cssRules);
                        continue;
                    }
                    if (!rule.selectorText || !rule.cssText) continue;
                    const props = tokens
                        .filter(([, re]) => re.test(rule.cssText))
                        .map(([name]) => name);
                    if (props.length) {
                        let count = 0;
                        try {
                            count = document.querySelectorAll(rule.selectorText).length;
                        } catch {
                            count = -1;
                        }
                        if (count > 0) {
                            entries.push({
                                selector: rule.selectorText.slice(0, 180),
                                props: props.join(','),
                                matches: count
                            });
                        }
                    }
                    if (rule.selectorText.includes(':has(')) {
                        hasRules.push(rule.selectorText.slice(0, 120));
                    }
                } catch {
                    /* 单条规则不可读或选择器不支持，继续下一条 */
                }
            }
        };

        for (const sheet of Array.from(document.styleSheets)) {
            try {
                visit(sheet.cssRules);
            } catch {
                /* 跨域样式表不可读，忽略 */
            }
        }
        entries.sort((a, b) => b.matches - a.matches);
        return {
            compositingRules: entries.slice(0, 20),
            hasRules: hasRules.length,
            hasExamples: hasRules.slice(0, 10),
            computed: inspectComputedHints()
        };
    }

    /** 抽样计算样式里的合成/绘制提示（500 张卡时只看前 500/300 个）。 */
    function inspectComputedHints() {
        const inspect = (selector, limit) => {
            const elements = Array.from(document.querySelectorAll(selector)).slice(0, limit);
            const result = { sampled: elements.length, backdrop: 0, filter: 0, willChange: 0 };
            for (const element of elements) {
                const style = getComputedStyle(element);
                if (style.backdropFilter && style.backdropFilter !== 'none') result.backdrop++;
                if (style.filter && style.filter !== 'none') result.filter++;
                if (style.willChange && style.willChange !== 'auto') result.willChange++;
            }
            return result;
        };
        return {
            batchItems: inspect('.jhs-lp-batch-item', 500),
            cardImages: inspect('.movie-list > .item img', 300)
        };
    }

    /** DOM/内存概况。 */
    function collectDom() {
        const count = (selector) => {
            try {
                return document.querySelectorAll(selector).length;
            } catch {
                return -1;
            }
        };
        return {
            items: count('.movie-list > .item'),
            nodes: count('*'),
            images: count('.movie-list > .item img'),
            checkboxes: count('.jhs-lp-batch-item'),
            statusTags: count('.status-tag'),
            vltTags: count('.jhs-vlt-tag-link'),
            preloadBadges: count('.jhs-preload-status'),
            videos: count('.movie-list > .item video'),
            usedJSHeapSize: performance.memory ? performance.memory.usedJSHeapSize : null
        };
    }

    /** 生成诊断结论。 */
    function buildVerdicts(frameSummary, longTasks, loaf, moList, cssReport) {
        const verdicts = [];
        const moSync = moList.reduce((sum, entry) => sum + entry.syncMs, 0);
        const loafBlocking = loaf.reduce((sum, entry) => sum + (entry.blockingDuration || 0), 0);
        const loafStyleLayout = loaf.reduce((sum, entry) => sum + (entry.styleLayoutMs || 0), 0);
        const longTaskMs = longTasks.reduce((sum, entry) => sum + entry.duration, 0);
        const images = cssReport?.computed?.cardImages;
        const batch = cssReport?.computed?.batchItems;

        if (images && images.sampled > 0 && images.filter / images.sampled > 0.8) {
            verdicts.push(
                `卡片图片 ${images.filter}/${images.sampled} 带 filter（抽到 ${images.willChange} 个 will-change）：每张图都可能形成独立合成层，优先核对；是否为主因需 A/B trace 确认。`
            );
        }
        if (batch && batch.backdrop > 0) {
            verdicts.push(`批量勾选元素仍有 ${batch.backdrop}/${batch.sampled} 个 backdrop-filter：每卡一个合成层。`);
        }
        if (cssReport && cssReport.hasRules > 20) {
            verdicts.push(`样式表含 ${cssReport.hasRules} 条 :has() 规则：批量插入/滚动时选择器匹配成本可能放大。`);
        }

        if (frameSummary.p95 > 16.7 || frameSummary.max > 50) {
            verdicts.push('帧间隔超标：先看 longTasks / loaf / MutationObserver 哪一项占比最高。');
        }
        if (longTaskMs > 200) {
            verdicts.push(`长任务累计 ${Math.round(longTaskMs)}ms：看 longTasks 的 attribution / loaf.scripts。`);
        }
        if (loafBlocking > 200) {
            verdicts.push(`LoAF blocking ${Math.round(loafBlocking)}ms：脚本或样式/布局阻塞。`);
        }
        if (loafStyleLayout > 150) {
            verdicts.push(`LoAF style/layout ${Math.round(loafStyleLayout)}ms：检查强制布局或复杂 :has/选择器。`);
        }
        if (moSync > 200) {
            verdicts.push(`MutationObserver 同步回调累计 ${Math.round(moSync)}ms：看 top observers/targets。`);
        }
        if (frameSummary.max > 50 && longTaskMs < 100 && loafBlocking < 100) {
            verdicts.push('JS 长任务不高但帧间隔大：更可能是合成/绘制（Layerize/Paint）；再用 DevTools Performance 录制滚动。');
        }
        return verdicts;
    }

    /** 启动一次完整诊断。 */
    async function start(options = {}) {
        if (active) {
            console.warn('[JHS PERF] 已在运行，忽略重复 start');
            return null;
        }
        const shouldClick = options.click !== false;
        const maxDuration = Number(options.maxDuration) || 120000;
        const btn = await waitForButton(15000);
        if (!btn) {
            console.error('[JHS PERF] 15s 内未找到 .jhs-load-all-btn；请打开清单详情页并确认按钮存在。');
            return null;
        }
        const state = btn.dataset.state || 'idle';
        if (state !== 'idle') {
            console.warn(`[JHS PERF] 按钮当前状态为 ${state}，请等它回到 idle 或刷新页面再试。`);
            return null;
        }

        active = true;
        currentPhase = 'preclick';
        moStats.clear();
        window.__JHS_PERF__.lastReport = null;
        const startAt = now();
        const gaps = [];
        const longTasks = [];
        const loaf = [];
        const states = [{ t: 0, state, text: btn.textContent, cards: collectDom().items }];
        let last = now();
        let terminalAt = 0;
        let stopped = false;
        let resolveReport = () => {};
        const reportPromise = new Promise((resolve) => { resolveReport = resolve; });
        let raf = 0;

        const recordPhase = (nextState) => {
            if (!nextState || nextState === currentPhase) return;
            currentPhase = nextState;
            states.push({
                t: +(now() - startAt).toFixed(1),
                state: nextState,
                text: document.querySelector('.jhs-load-all-btn')?.textContent || '',
                cards: collectDom().items
            });
        };

        const frameLoop = (t) => {
            if (!active) return;
            const gap = t - last;
            if (gap > 0) gaps.push({ t: +(t - startAt).toFixed(1), gap: +gap.toFixed(2), phase: currentPhase });
            last = t;
            raf = requestAnimationFrame(frameLoop);
        };
        raf = requestAnimationFrame(frameLoop);

        const longTaskObserver = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
                longTasks.push({
                    start: +(entry.startTime - startAt).toFixed(1),
                    duration: +entry.duration.toFixed(2),
                    name: entry.name,
                    attribution: (entry.attribution || []).map((item) => ({
                        name: item.name,
                        containerType: item.containerType,
                        containerSrc: item.containerSrc
                    }))
                });
            }
        });
        try {
            longTaskObserver.observe({ type: 'longtask', buffered: false });
        } catch {
            try {
                longTaskObserver.observe({ entryTypes: ['longtask'] });
            } catch {
                /* 不支持 */
            }
        }

        const loafObserver = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
                const styleLayoutMs = entry.startTime && entry.styleAndLayoutStart
                    ? Math.max(0, (entry.renderStart || entry.startTime) - entry.styleAndLayoutStart)
                    : 0;
                loaf.push({
                    start: +(entry.startTime - startAt).toFixed(1),
                    duration: +entry.duration.toFixed(2),
                    blockingDuration: +(entry.blockingDuration || 0).toFixed(2),
                    styleLayoutMs: +styleLayoutMs.toFixed(2),
                    scripts: (entry.scripts || []).map((script) => ({
                        invoker: script.invoker,
                        sourceURL: script.sourceURL,
                        sourceFunctionName: script.sourceFunctionName,
                        duration: +(script.duration || 0).toFixed(2),
                        forcedStyleAndLayoutDuration: +(script.forcedStyleAndLayoutDuration || 0).toFixed(2),
                        pauseDuration: +(script.pauseDuration || 0).toFixed(2)
                    }))
                });
            }
        });
        try {
            loafObserver.observe({ type: 'long-animation-frame', buffered: false });
        } catch {
            /* Chrome < 123 不支持 */
        }

        if (shouldClick) {
            btn.click();
            states.push({ t: +(now() - startAt).toFixed(1), state: 'clicked', text: btn.textContent, cards: collectDom().items });
        } else {
            states.push({ t: +(now() - startAt).toFixed(1), state: 'watch-only', text: btn.textContent, cards: collectDom().items });
        }

        const finish = async (reason = 'terminal') => {
            if (stopped) return;
            stopped = true;
            active = false;
            cancelAnimationFrame(raf);
            longTaskObserver.disconnect();
            loafObserver.disconnect();

            const frameSummary = summarizeGaps(gaps);
            const byPhase = {};
            for (const gap of gaps) {
                (byPhase[gap.phase] ||= []).push(gap);
            }
            const phaseSummaries = Object.fromEntries(
                Object.entries(byPhase).map(([phase, list]) => [phase, summarizeGaps(list)])
            );
            const moList = Array.from(moStats.values())
                .map((entry) => ({
                    id: entry.id,
                    origin: entry.origin,
                    calls: entry.calls,
                    syncMs: +entry.syncMs.toFixed(2),
                    asyncMs: +entry.asyncMs.toFixed(2),
                    maxSyncMs: +entry.maxSyncMs.toFixed(2),
                    maxAsyncMs: +entry.maxAsyncMs.toFixed(2),
                    records: entry.records,
                    topTargets: Array.from(entry.targets.entries())
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 5)
                }))
                .sort((a, b) => b.syncMs - a.syncMs);

            const cssReport = inspectCss();
            const report = {
                probe: PROBE_VERSION,
                url: location.href,
                reason,
                startedAt: new Date().toISOString(),
                environment: {
                    ua: navigator.userAgent,
                    viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
                    hardwareConcurrency: navigator.hardwareConcurrency
                },
                lifecycle: {
                    durationMs: +(now() - startAt).toFixed(1),
                    terminalAtMs: terminalAt ? +(terminalAt - startAt).toFixed(1) : null,
                    states,
                    phases: phaseSummaries
                },
                frames: { all: frameSummary, byPhase: phaseSummaries },
                longTasks: {
                    count: longTasks.length,
                    totalMs: +longTasks.reduce((sum, entry) => sum + entry.duration, 0).toFixed(2),
                    top: longTasks.sort((a, b) => b.duration - a.duration).slice(0, 20)
                },
                loaf: {
                    count: loaf.length,
                    totalBlockingMs: +loaf.reduce((sum, entry) => sum + entry.blockingDuration, 0).toFixed(2),
                    totalStyleLayoutMs: +loaf.reduce((sum, entry) => sum + entry.styleLayoutMs, 0).toFixed(2),
                    top: loaf.sort((a, b) => b.blockingDuration - a.blockingDuration).slice(0, 20)
                },
                mutationObservers: moList.slice(0, 20),
                css: cssReport,
                dom: collectDom(),
                verdicts: []
            };
            report.verdicts = buildVerdicts(frameSummary, longTasks, loaf, moList, cssReport);

            console.groupCollapsed(`[JHS PERF] 加载全部诊断：${reason}`);
            console.log('verdicts', report.verdicts);
            console.table([{ ...frameSummary, label: 'all frames' }, ...Object.entries(phaseSummaries).map(([label, value]) => ({ label, ...value }))]);
            console.table(moList.slice(0, 10).map(({ origin, calls, syncMs, asyncMs, maxSyncMs, records }) => ({ origin, calls, syncMs, asyncMs, maxSyncMs, records })));
            console.table(report.longTasks.top.slice(0, 10).map(({ start, duration, name }) => ({ start, duration, name })));
            console.table(report.loaf.top.slice(0, 10).map(({ start, duration, blockingDuration, styleLayoutMs }) => ({ start, duration, blockingDuration, styleLayoutMs })));
            console.log(JSON.stringify(report, null, 2));
            console.groupEnd();

            window.__JHS_PERF__.lastReport = report;
            resolveReport(report);
            try {
                await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
                console.log('[JHS PERF] 报告 JSON 已复制到剪贴板；也可执行 __JHS_PERF__.download() 下载。');
            } catch {
                console.log('[JHS PERF] 剪贴板不可用；请复制上方 JSON。');
            }
            return report;
        };

        const timer = setInterval(() => {
            if (stopped) return;
            const current = document.querySelector('.jhs-load-all-btn');
            const text = current?.textContent || '';
            const currentState = current
                ? current.dataset.state ||
                  (text.includes('已全部加载')
                      ? 'success'
                      : text.includes('加载第') || text.includes('补全') || text.includes('整理中')
                        ? 'loading'
                        : 'idle')
                : 'hidden';
            if (currentState !== currentPhase) recordPhase(currentState);
            if (['success', 'partial', 'error', 'hidden'].includes(currentState)) {
                if (!terminalAt) terminalAt = now();
                if (now() - terminalAt > 1200) {
                    clearInterval(timer);
                    void finish(currentState);
                }
            } else if (now() - startAt > maxDuration) {
                clearInterval(timer);
                void finish('timeout');
            }
        }, 100);

        return reportPromise;
    }

    /** 下载最近一次报告。 */
    function download() {
        const report = window.__JHS_PERF__.lastReport;
        if (!report) {
            console.warn('[JHS PERF] 还没有报告，请先 start()');
            return;
        }
        const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `jhs-load-all-perf-${Date.now()}.json`;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    window.__JHS_PERF__ = {
        version: PROBE_VERSION,
        start,
        download,
        lastReport: null
    };
    console.log('[JHS PERF] 探针已注入；执行 __JHS_PERF__.start() 开始（会点击加载全部）。');
})();
