// ==UserScript==
// @name         JHS 点开视频卡顿探针
// @namespace    https://github.com/zerobiubiu/monkey-jhs-disassemble
// @version      1.6.0
// @description  自动化: 加载到指定卡片数后点开一个视频，记录列表页与新标签详情页在点击前后的长任务/帧间隔；结果自动下载 JSON。
// @match        https://javdb.com/*
// @match        https://*.javdb.com/*
// @match        https://missav.ws/*
// @match        https://missav.live/*
// @match        https://missav.ai/*
// @run-at       document-start
// @grant        GM_openInTab
// @grant        unsafeWindow
// ==/UserScript==

(() => {
    'use strict';

    const PROBE = 'jhs-click-freeze-probe/1.6.0';
    const KEY = 'jhs-click-probe-v1';
    const DETAIL_KEY = KEY + '-detail';
    const CHANNEL = 'jhs-click-probe-v1';
    const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    const perf = page.performance;
    const params = new URLSearchParams(location.search);
    const requested = params.get('jhs-click-probe');
    const target = Math.max(1, Math.min(1000, Number(params.get('target')) || 180));
    const isDetail = /\/v\//.test(location.pathname);
    const isMissav = /(^|\.)missav\.(ws|live|ai)$/i.test(location.hostname);
    const now = () => perf.now();

    /** 读取 CSS 对照模式：off / no-willchange / no-filter。 */
    function requestedCssMode() {
        const value = params.get('jhs-css');
        return value === 'off' || value === 'no-willchange' || value === 'no-filter'
            ? value
            : null;
    }

    const store = {
        read() {
            try {
                const raw = page.localStorage.getItem(KEY);
                return raw ? JSON.parse(raw) : null;
            } catch {
                return null;
            }
        },
        write(value) {
            try {
                page.localStorage.setItem(KEY, JSON.stringify(value));
            } catch {
                /* 隐私模式/存储禁用时只影响跨标签交接 */
            }
        },
        clear() {
            try {
                page.localStorage.removeItem(KEY);
            } catch {
                /* ignore */
            }
        }
    };

    const detailStore = {
        read() {
            try {
                const raw = page.localStorage.getItem(DETAIL_KEY);
                return raw ? JSON.parse(raw) : null;
            } catch {
                return null;
            }
        },
        write(value) {
            try {
                page.localStorage.setItem(DETAIL_KEY, JSON.stringify(value));
            } catch {
                /* ignore */
            }
        }
    };

    const AUTO_KEY = KEY + '-auto';
    const autoStore = {
        read() {
            try {
                const raw = page.localStorage.getItem(AUTO_KEY);
                return raw ? JSON.parse(raw) : null;
            } catch {
                return null;
            }
        },
        write(value) {
            try {
                page.localStorage.setItem(AUTO_KEY, JSON.stringify(value));
            } catch {
                /* ignore */
            }
        },
        clear() {
            try {
                page.localStorage.removeItem(AUTO_KEY);
            } catch {
                /* ignore */
            }
        }
    };

    let channel = null;
    try {
        if (typeof page.BroadcastChannel === 'function') {
            channel = new page.BroadcastChannel(CHANNEL);
        }
    } catch {
        channel = null;
    }

    /** 读写共享报告，供跨标签页交接。 */
    function download(name, data) {
        try {
            const blob = new Blob([JSON.stringify(data, null, 2)], {
                type: 'application/json'
            });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = name;
            anchor.style.display = 'none';
            (document.body || document.documentElement).appendChild(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
            return true;
        } catch (error) {
            console.error('[JHS CLICK] 自动下载失败，请复制控制台 JSON', error);
            return false;
        }
    }

    /** 汇总帧间隔。 */
    function summarize(gaps) {
        if (gaps.length === 0) {
            return { frames: 0, p50: 0, p95: 0, max: 0, over16: 0, over50: 0, over100: 0 };
        }
        const values = gaps.map((item) => item.gap).sort((a, b) => a - b);
        const at = (ratio) => values[Math.min(values.length - 1, Math.floor(values.length * ratio))];
        return {
            frames: values.length,
            p50: +at(0.5).toFixed(1),
            p95: +at(0.95).toFixed(1),
            max: +Math.max(...values).toFixed(1),
            over16: values.filter((value) => value > 16.7).length,
            over50: values.filter((value) => value > 50).length,
            over100: values.filter((value) => value > 100).length
        };
    }

    /** 读取主脚本写入的 load-all 阶段 marks。 */
    function collectMarks(startAt) {
        try {
            const bridge = Array.isArray(page.__JHS_LOADALL_MARKS__)
                ? page.__JHS_LOADALL_MARKS__
                : [];
            if (bridge.length > 0) {
                return bridge.map((entry) => ({
                    name: entry.name,
                    t: +(entry.t - startAt).toFixed(1)
                }));
            }
            return perf
                .getEntriesByType('mark')
                .filter((entry) => entry.name.startsWith('jhs-load-all:'))
                .map((entry) => ({
                    name: entry.name.slice('jhs-load-all:'.length),
                    t: +(entry.startTime - startAt).toFixed(1)
                }));
        } catch {
            return [];
        }
    }

    /** 安装长任务/LoAF/帧间隔观察器。 */
    function createRecorder(startAt) {
        const gaps = [];
        const longTasks = [];
        const loaf = [];
        let raf = 0;
        let stopped = false;
        let last = now();

        const frame = (timestamp) => {
            if (stopped) return;
            const gap = timestamp - last;
            if (gap > 0) gaps.push({ t: +(timestamp - startAt).toFixed(1), gap: +gap.toFixed(2) });
            last = timestamp;
            raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);

        let longTaskObserver = null;
        try {
            longTaskObserver = new PerformanceObserver((list) => {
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
                longTaskObserver.observe({ entryTypes: ['longtask'] });
            }
        } catch {
            longTaskObserver = null;
        }

        let loafObserver = null;
        try {
            loafObserver = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                    const styleLayoutMs = entry.styleAndLayoutStart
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
                            forcedStyleAndLayoutDuration: +(script.forcedStyleAndLayoutDuration || 0).toFixed(2)
                        }))
                    });
                }
            });
            try {
                loafObserver.observe({ type: 'long-animation-frame', buffered: false });
            } catch {
                loafObserver = null;
            }
        } catch {
            loafObserver = null;
        }

        return {
            stop() {
                stopped = true;
                cancelAnimationFrame(raf);
                try {
                    longTaskObserver?.disconnect();
                } catch {
                    /* ignore */
                }
                try {
                    loafObserver?.disconnect();
                } catch {
                    /* ignore */
                }
            },
            result() {
                const longTaskTotal = longTasks.reduce((sum, entry) => sum + entry.duration, 0);
                const loafBlocking = loaf.reduce((sum, entry) => sum + entry.blockingDuration, 0);
                return {
                    startAt,
                    gaps,
                    frames: summarize(gaps),
                    longTasks,
                    longTaskTotal: +longTaskTotal.toFixed(2),
                    loaf,
                    loafBlocking: +loafBlocking.toFixed(2),
                    visibility: document.visibilityState
                };
            }
        };
    }

    /** 统计 DOM 规模。 */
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
            missavCards: count('.thumbnail.group'),
            nodes: count('*'),
            images: count('.movie-list > .item img'),
            checkboxes: count('.jhs-lp-batch-item'),
            statusTags: count('.status-tag'),
            vltTags: count('.jhs-vlt-tag-link'),
            preloadBadges: count('.jhs-preload-status'),
            detailIframe: count('.layui-layer-iframe iframe')
        };
    }

    /** 等待条件成立。 */
    function waitFor(check, timeout = 15000) {
        return new Promise((resolve) => {
            const started = now();
            const tick = () => {
                try {
                    const value = check();
                    if (value) {
                        resolve(value);
                        return;
                    }
                } catch {
                    /* ignore */
                }
                if (now() - started > timeout) {
                    resolve(null);
                    return;
                }
                setTimeout(tick, 50);
            };
            tick();
        });
    }

    /** 当前卡片数。 */
    function cardCount() {
        const javdb = document.querySelectorAll('.movie-list > .item').length;
        const missav = document.querySelectorAll('.thumbnail.group').length;
        return Math.max(javdb, missav);
    }

    /** 选一个可点击的视频链接。 */
    function findVideoLink() {
        if (isMissav) {
            const cards = Array.from(document.querySelectorAll('.thumbnail.group'));
            for (const card of cards) {
                const anchor = card.querySelector('a[href]');
                if (anchor) return { anchor, card, href: anchor.href };
            }
            return null;
        }
        const anchors = Array.from(document.querySelectorAll('.movie-list > .item a[href*="/v/"]'));
        const anchor = anchors.find((item) => item.getBoundingClientRect().height > 0) || anchors[0];
        return anchor ? { anchor, card: anchor.closest('.item'), href: anchor.href } : null;
    }

    /** 自动 A/B 的紧凑摘要。 */
    function summarizeRun(run) {
        if (!run) return null;
        return {
            reason: run.reason,
            cardsAtClick: run.cardsAtClick,
            incomplete: run.incomplete,
            list: {
                frames: run.frames,
                longTaskCount: run.longTasks?.count ?? 0,
                longTaskTotalMs: run.longTasks?.totalMs ?? 0,
                backgroundThrottled:
                    run.listVisibilityAtFinish !== 'visible' ||
                    (run.visibilityHistory || []).some((item) => item.state !== 'visible')
            },
            detail: run.detail
                ? {
                      frames: run.detail.frames,
                      longTaskCount: run.detail.longTasks?.count ?? 0,
                      longTaskTotalMs: run.detail.longTasks?.totalMs ?? 0,
                      visibility: run.detail.visibility
                  }
                : null
        };
    }

    /** auto=1：baseline 完成后自动 reload 跑 css-off，最后合并下载。 */
    function handleAutoFinish(auto, result) {
        if (auto.phase === 'control') {
            auto.control = result;
            auto.phase = 'baseline';
            autoStore.write(auto);
            console.log('[JHS CLICK] no-click control 完成，自动重载跑 baseline');
            setTimeout(() => location.reload(), 600);
            return;
        }
        if (auto.phase === 'baseline') {
            auto.baseline = result;
            auto.phase = 'css-off';
            autoStore.write(auto);
            console.log('[JHS CLICK] baseline 完成，自动重载跑 css-off');
            setTimeout(() => location.reload(), 600);
            return;
        }
        auto.cssOff = result;
        auto.phase = 'done';
        autoStore.write(auto);
        const combined = {
            probe: PROBE,
            kind: 'ab',
            sessionId: auto.sessionId,
            generatedAt: new Date().toISOString(),
            target,
            summary: {
                control: summarizeRun(auto.control),
                baseline: summarizeRun(auto.baseline),
                cssOff: summarizeRun(auto.cssOff)
            },
            notes: [
                '列表页切到新标签后台后的帧间隔会被 Chrome 节流，以 detail 报告为准。'
            ],
            control: auto.control,
            baseline: auto.baseline,
            cssOff: auto.cssOff
        };
        page.__JHS_CLICK_PROBE_AB_REPORT__ = combined;
        console.log('[JHS CLICK] A/B report', combined);
        if (download(`jhs-click-freeze-ab-${auto.sessionId}.json`, combined)) {
            autoStore.clear();
        }
    }

    /** 在列表页自动跑：加载到 target 后点开一个视频并记录。 */
    async function runList(auto = null) {
        const id = auto
            ? `${auto.sessionId}-${auto.phase}`
            : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
        const cssMode = auto ? (auto.phase === 'css-off' ? 'off' : null) : requestedCssMode();
        const scenario = auto
            ? auto.phase
            : cssMode === 'off'
              ? 'css-off'
              : cssMode || 'baseline';
        const control = params.get('control') === '1' || auto?.phase === 'control';
        const sameTab = !auto && params.get('sameTab') === '1';
        const noImg = params.get('noimg') === '1';
        if (noImg) injectNoImg();
        if (cssMode) injectCssMode(cssMode);
        const startedAt = now();
        try {
            perf.clearMarks();
        } catch {
            /* 旧浏览器忽略 */
        }
        try {
            page.__JHS_LOADALL_MARKS__ = [];
        } catch {
            /* 页面上下文受限时忽略 */
        }
        const recorder = createRecorder(startedAt);
        const visibilityHistory = [{ t: 0, state: document.visibilityState }];
        const onVisibility = () =>
            visibilityHistory.push({
                t: +(now() - startedAt).toFixed(1),
                state: document.visibilityState
            });
        document.addEventListener('visibilitychange', onVisibility);
        const marker = {
            id,
            role: 'list',
            startedAt: Date.now(),
            target,
            scenario,
            auto: !!auto
        };
        store.write(marker);

        let clickInfo = null;
        let clicked = false;
        let detailReport = null;
        let listFinished = false;
        let finishTimer = 0;

        const receiveDetail = (report, source) => {
            if (detailReport || !report || report.id !== id) return;
            detailReport = { ...report, source };
            maybeFinish();
            if (channel) channel.postMessage({ type: 'list-ack', id });
        };

        const readDetailStorage = () => {
            const entry = detailStore.read();
            if (entry && entry.id === id && entry.report) {
                receiveDetail(entry.report, 'localStorage');
            }
        };

        if (channel) {
            channel.onmessage = (event) => {
                const data = event.data || {};
                if (data.type === 'detail-report' && data.id === id) {
                    receiveDetail(data.report, 'BroadcastChannel');
                }
            };
        }
        const storagePoll = setInterval(readDetailStorage, 200);

        const finish = (reason) => {
            if (listFinished) return;
            listFinished = true;
            clearInterval(storagePoll);
            clearTimeout(finishTimer);
            recorder.stop();
            const metrics = recorder.result();
            const result = {
                probe: PROBE,
                kind: 'list',
                id,
                reason,
                url: location.href,
                environment: {
                    ua: navigator.userAgent,
                    viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
                    visibility: document.visibilityState,
                    target,
                    scenario: marker.scenario,
                    noimg: noImg
                },
                click: clickInfo,
                cardsAtClick: clickInfo ? clickInfo.count : cardCount(),
                listVisibilityAtFinish: document.visibilityState,
                visibilityHistory,
                marks: collectMarks(startedAt),
                frames: metrics.frames,
                longTasks: {
                    count: metrics.longTasks.length,
                    totalMs: metrics.longTaskTotal,
                    top: metrics.longTasks.sort((a, b) => b.duration - a.duration).slice(0, 20)
                },
                loaf: {
                    count: metrics.loaf.length,
                    totalBlockingMs: metrics.loafBlocking,
                    top: metrics.loaf.sort((a, b) => b.blockingDuration - a.blockingDuration).slice(0, 20)
                },
                dom: collectDom(),
                detail: detailReport,
                incomplete: control ? false : !detailReport
            };
            page.__JHS_CLICK_PROBE_REPORT__ = result;
            console.log('[JHS CLICK] report', result);
            if (auto) {
                handleAutoFinish(auto, result);
            } else {
                download(`jhs-click-freeze-${id}.json`, result);
            }
            detailStore.clear();
            store.clear();
            if (channel) channel.close();
        };

        const maybeFinish = () => {
            if (listFinished) return;
            if (detailReport) {
                clearTimeout(finishTimer);
                finish('detail-report');
                return;
            }
            if (clicked) {
                clearTimeout(finishTimer);
                finishTimer = setTimeout(() => finish('detail-timeout'), 8000);
            }
        };

        const doControl = () => {
            if (clicked) return;
            const count = cardCount();
            clicked = true;
            clickInfo = {
                at: +(now() - startedAt).toFixed(1),
                count,
                control: true,
                visibility: document.visibilityState
            };
            clearInterval(poll);
            setTimeout(() => finish('control'), 3000);
        };

        const doClick = () => {
            if (clicked) return;
            const link = findVideoLink();
            const count = cardCount();
            clicked = true;
            clickInfo = {
                at: +(now() - startedAt).toFixed(1),
                count,
                href: link ? link.href : null,
                visibility: document.visibilityState,
                method: sameTab ? 'same-tab' : null
            };
            if (!link) {
                finish('no-video-link');
                return;
            }
            const priorList = {
                click: clickInfo,
                cards: count,
                visibility: document.visibilityState,
                visibilityHistory: [...visibilityHistory],
                frames: recorder.result().frames
            };
            store.write({
                id,
                role: 'detail-pending',
                startedAt: Date.now(),
                target,
                clickAt: Date.now(),
                href: link.href,
                scenario: marker.scenario,
                auto: !!auto,
                sameTab,
                priorList
            });
            try {
                if (sameTab) {
                    location.href = link.href;
                    return;
                }
                if (isMissav) {
                    clickInfo.method = 'missav-modal-click';
                    link.anchor.dispatchEvent(
                        new page.MouseEvent('click', {
                            bubbles: true,
                            cancelable: true,
                            view: page,
                            button: 0
                        })
                    );
                } else if (typeof GM_openInTab === 'function') {
                    clickInfo.method = 'GM_openInTab';
                    GM_openInTab(link.href, { active: true, insert: true });
                } else {
                    clickInfo.method = 'anchor-click';
                    const anchor = document.createElement('a');
                    anchor.href = link.href;
                    anchor.target = '_blank';
                    anchor.rel = 'noopener noreferrer';
                    anchor.style.display = 'none';
                    document.body.appendChild(anchor);
                    anchor.click();
                    anchor.remove();
                }
            } catch (error) {
                clickInfo.method = 'failed';
                clickInfo.error = String(error);
                finish('open-failed');
                return;
            }
            maybeFinish();
        };

        const trigger = () => {
            if (control) doControl();
            else doClick();
        };

        const buttonSeen = await waitFor(
            () => document.querySelector('.jhs-load-all-btn'),
            15000
        );
        if (buttonSeen) {
            const state = buttonSeen.dataset.state || 'idle';
            if (state === 'idle') buttonSeen.click();
        }

        const poll = setInterval(() => {
            if (listFinished || clicked) return;
            const count = cardCount();
            if (count >= target) {
                trigger();
                return;
            }
            const button = document.querySelector('.jhs-load-all-btn');
            const state = button ? button.dataset.state || 'idle' : 'hidden';
            if (['success', 'partial', 'error', 'hidden'].includes(state) && count > 0) {
                // 没到目标但加载已结束：仍在当前数量触发（control 则只记录）。
                trigger();
            }
        }, 50);

        // 首屏已经有足够卡片（例如点击的是已加载好的页面）时直接触发。
        if (cardCount() >= target) trigger();
        // 不超过 45s；异常时保底下载。
        setTimeout(() => {
            clearInterval(poll);
            if (!listFinished) finish(clicked ? 'hard-timeout' : 'load-timeout');
        }, 45000);
    }

    /** 详情页（新标签/iframe）自动记录 2.5s。 */
    function runDetail(marker) {
        if (marker.scenario !== 'baseline' && marker.scenario !== 'control') {
            injectCssMode(marker.scenario);
        }
        const startedAt = now();
        const recorder = createRecorder(startedAt);
        const visibilityHistory = [{ t: 0, state: document.visibilityState }];
        const onVisibility = () =>
            visibilityHistory.push({
                t: +(now() - startedAt).toFixed(1),
                state: document.visibilityState
            });
        document.addEventListener('visibilitychange', onVisibility);
        try {
            page.focus();
        } catch {
            // 脚本打开的标签可能不允许 focus；不影响记录
        }
        let finished = false;
        const initial = {
            probe: PROBE,
            kind: 'detail',
            id: marker.id,
            url: location.href,
            referrer: document.referrer,
            environment: {
                ua: navigator.userAgent,
                viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
                visibility: document.visibilityState,
                scenario: marker.scenario
            },
            startedAt: new Date().toISOString(),
            priorList: marker.priorList || null
        };

        const finish = () => {
            if (finished) return;
            finished = true;
            recorder.stop();
            const metrics = recorder.result();
            const report = {
                ...initial,
                readyState: document.readyState,
                timing: {
                    domInteractive: performance.timing?.domInteractive
                        ? performance.timing.domInteractive - performance.timing.navigationStart
                        : null,
                    loadEventEnd: performance.timing?.loadEventEnd
                        ? performance.timing.loadEventEnd - performance.timing.navigationStart
                        : null
                },
                frames: metrics.frames,
                longTasks: {
                    count: metrics.longTasks.length,
                    totalMs: metrics.longTaskTotal,
                    top: metrics.longTasks.sort((a, b) => b.duration - a.duration).slice(0, 20)
                },
                loaf: {
                    count: metrics.loaf.length,
                    totalBlockingMs: metrics.loafBlocking,
                    top: metrics.loaf.sort((a, b) => b.blockingDuration - a.blockingDuration).slice(0, 20)
                },
                dom: collectDom(),
                visibility: document.visibilityState,
                visibilityHistory,
                everVisible: visibilityHistory.some((item) => item.state === 'visible')
            };
            page.__JHS_CLICK_PROBE_DETAIL_REPORT__ = report;
            console.log('[JHS CLICK] detail report', report);
            // 先装 ack 监听再上报，避免列表页的 list-ack 在 handler 注册前丢失。
            let acked = false;
            if (channel) {
                channel.onmessage = (event) => {
                    if (event.data?.type === 'list-ack' && event.data.id === marker.id) {
                        acked = true;
                    }
                };
            }
            detailStore.write({ id: marker.id, report });
            if (channel) {
                channel.postMessage({ type: 'detail-report', id: marker.id, report });
            }
            if (marker.auto) {
                // auto=1 的 A/B：详情页上报后关闭新标签，让列表页回到前台继续 css-off 轮次。
                setTimeout(() => {
                    try {
                        page.close();
                    } catch {
                        /* 非脚本打开的标签不允许 close */
                    }
                }, 1200);
            }
            setTimeout(() => {
                if (!acked) download(`jhs-click-freeze-detail-${marker.id}.json`, report);
                if (channel) channel.close();
            }, 8000);
        };

        if (document.readyState === 'complete') {
            setTimeout(finish, 2500);
        } else {
            addEventListener('load', () => setTimeout(finish, 2500), { once: true });
        }
    }

    /** 注入 noimg 对照：隐藏封面图，测试图片解码/绘制是否为主因。 */
    function injectNoImg() {
        if (document.getElementById('jhs-click-probe-noimg')) return;
        const style = document.createElement('style');
        style.id = 'jhs-click-probe-noimg';
        style.textContent = `
            .movie-list .item img,
            #recommend-container .item img,
            .thumbnail.group img {
                display: none !important;
            }
        `;
        const append = () => {
            const root = document.head || document.documentElement;
            if (!root) return false;
            root.appendChild(style);
            return true;
        };
        if (!append()) {
            document.addEventListener('DOMContentLoaded', append, { once: true });
        }
    }

    /** 注入 CSS 对照：off / no-willchange / no-filter。 */

    function injectCssMode(mode) {
        const normalized = mode === 'css-off' ? 'off' : mode;
        if (!['off', 'no-willchange', 'no-filter'].includes(normalized)) return;
        const id = 'jhs-click-probe-css-' + normalized;
        if (document.getElementById(id)) return;
        const declarations = normalized === 'no-willchange' ? 'will-change: auto !important;' : normalized === 'no-filter' ? 'filter: none !important;' : 'filter: none !important; will-change: auto !important;';
        const style = document.createElement('style');
        style.id = id;
        style.textContent = `
            .movie-list .item .cover > img,
            #recommend-container .item .cover > img,
            .thumbnail.group img {
                ${declarations}
            }
        `;
        const append = () => {
            const root = document.head || document.documentElement;
            if (!root) return false;
            root.appendChild(style);
            return true;
        };
        if (!append()) {
            document.addEventListener('DOMContentLoaded', append, { once: true });
        }
    }

    if (requested && !isDetail) {
        let auto = null;
        if (params.get('auto') === '1') {
            auto = autoStore.read();
            if (
                !auto ||
                auto.phase === 'done' ||
                !['control', 'baseline', 'css-off'].includes(auto.phase) ||
                Date.now() - auto.createdAt > 120000
            ) {
                auto = {
                    sessionId: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
                    phase: 'control',
                    control: null,
                    baseline: null,
                    cssOff: null,
                    createdAt: Date.now()
                };
                autoStore.write(auto);
            }
        }
        const start = () => void runList(auto);
        if (cardCount() > 0 || document.querySelector('.jhs-load-all-btn')) {
            start();
        } else {
            addEventListener('DOMContentLoaded', () => {
                if (cardCount() > 0 || document.querySelector('.jhs-load-all-btn')) start();
            }, { once: true });
        }
    } else if (isDetail) {
        const marker = store.read();
        if (
            marker &&
            marker.role === 'detail-pending' &&
            Date.now() - marker.clickAt < 15000
        ) {
            runDetail(marker);
        }
    }

    page.__JHS_CLICK_PROBE__ = {
        version: PROBE,
        start(targetCount = 180) {
            const url = new URL(location.href);
            url.searchParams.set('jhs-click-probe', '1');
            url.searchParams.set('target', String(targetCount));
            location.href = url.href;
        }
    };
})();
