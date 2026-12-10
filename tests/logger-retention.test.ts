// @vitest-environment jsdom
/**
 * Logger 折叠态淘汰回归（doc/81 P1-07）。
 *
 * 旧实现只在「面板已初始化且能取到最旧条目的 DOM 节点」时淘汰；面板折叠
 * （renderLog 提前返回、条目不渲染 DOM）时 `logs` 数组无上限增长。本套件
 * 用折叠态 logger 直接驱动 `addLog`，锁住两条不变量：
 * 1. 淘汰与 DOM 解耦：折叠时仍按 `maxLogCount` 保留最新条目。
 * 2. 上限归一为正整数：`0` / `NaN` 不得留 0 条或永不淘汰，至少保留 1 条。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Logger } from '@platform/ui/log/logger';

/**
 * 构造一个「已初始化但面板折叠」的 Logger：window 带 collapsed 类，
 * renderLog 会提前返回，因此不会产生任何条目 DOM。
 */
function createCollapsedLogger(maxLogCount: number): Logger {
    const logger = new Logger();
    const container = document.createElement('div');
    const win = document.createElement('div');
    const content = document.createElement('div');
    win.className = 'console-logger-window collapsed';
    container.appendChild(win);
    win.appendChild(content);
    document.body.appendChild(container);
    logger.container = container;
    logger.window = win;
    logger.content = content;
    logger.isInitialized = true;
    // 跳过异步读取 storageManager，直接注入上限。
    logger.maxLogCountInitialized = true;
    logger.maxLogCount = maxLogCount;
    return logger;
}

describe('Logger 折叠态日志淘汰（P1-07）', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        // Node 原生 localStorage 在未提供 --localstorage-file 时不可用；Logger 构造仅读一个键。
        vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    });

    it('面板折叠、条目不渲染 DOM 时仍按上限淘汰最旧条目', () => {
        const logger = createCollapsedLogger(2);

        for (let i = 0; i <= 4; i += 1) {
            logger.addLog(`m${i}`);
        }

        expect(logger.logs.map((entry) => entry.message)).toEqual(['m3', 'm4']);
        // 折叠态 renderLog 提前返回：淘汰不依赖（也不留下）条目 DOM。
        expect(logger.content.querySelectorAll('.console-logger-entry')).toHaveLength(0);
    });

    it.each([0, Number.NaN])('maxLogCount=%s 归一为 1，仍保留最新一条', (limit) => {
        const logger = createCollapsedLogger(limit);

        logger.addLog('m0');
        logger.addLog('m1');

        expect(logger.logs).toHaveLength(1);
        expect(logger.logs[0].message).toBe('m1');
    });
});
