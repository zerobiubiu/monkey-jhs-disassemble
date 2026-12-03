// @vitest-environment jsdom
/**
 * 访问记录时间分级边界：一天内安全 → 三天内警告 → 一周内更深 → 一月内更深 → 更久最严重。
 * 同时覆盖文案（秒/分钟/小时/天/日期）与未来时间戳的钳制。
 */
import { describe, expect, it } from 'vitest';

import { describeVisitAge } from '../src/plugins/visit-history-plugin';

const DAY = 86_400_000;
const NOW = 1_700_000_000_000;

function at(diff: number): { text: string; tier: string } {
    return describeVisitAge(NOW - diff, NOW);
}

describe('describeVisitAge 分级边界', () => {
    it('一天内均为安全档，按秒/分钟/小时给文案', () => {
        expect(at(30_000)).toEqual({ text: '30秒前打开过', tier: 'safe' });
        expect(at(90 * 60_000)).toEqual({ text: '1小时前打开过', tier: 'safe' });
        expect(at(DAY - 1)).toEqual({ text: '23小时前打开过', tier: 'safe' });
    });

    it('满一天进入警告档，满三天进入更深警告', () => {
        expect(at(DAY)).toEqual({ text: '⚠ 1天前打开过', tier: 'warn1' });
        expect(at(3 * DAY - 1)).toEqual({ text: '⚠ 2天前打开过', tier: 'warn1' });
        expect(at(3 * DAY)).toEqual({ text: '⚠ 3天前打开过', tier: 'warn2' });
    });

    it('满一周与满一月继续加深', () => {
        expect(at(7 * DAY - 1)).toEqual({ text: '⚠ 6天前打开过', tier: 'warn2' });
        expect(at(7 * DAY)).toEqual({ text: '⚠ 7天前打开过', tier: 'warn3' });
        expect(at(30 * DAY - 1)).toEqual({ text: '⚠ 29天前打开过', tier: 'warn3' });
    });

    it('满一月显示具体日期并进入最严重档', () => {
        const visited = NOW - 30 * DAY;
        const d = new Date(visited);
        const p = (n: number): string => String(n).padStart(2, '0');
        expect(describeVisitAge(visited, NOW)).toEqual({
            text: `⚠ ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} 打开过`,
            tier: 'danger'
        });
    });

    it('未来时间戳按 0 差钳制，不出现负数时间', () => {
        expect(describeVisitAge(NOW + 5_000, NOW)).toEqual({ text: '1秒前打开过', tier: 'safe' });
    });
});
describe('非颜色线索', () => {
    it('安全档不带警示符号，所有非安全档统一带「⚠」', () => {
        expect(at(30_000).text.startsWith('⚠')).toBe(false);
        expect(at(90 * 60_000).text.startsWith('⚠')).toBe(false);
        for (const diff of [DAY, 3 * DAY, 7 * DAY, 30 * DAY]) {
            expect(at(diff).text.startsWith('⚠ ')).toBe(true);
        }
    });
});
