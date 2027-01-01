/**
 * 外部 `@resource` 样式读取与相对 URL 改写单元测试。
 */
import { describe, expect, it, vi, afterEach } from 'vitest';

describe('style-resources', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        vi.resetModules();
    });

    it('rewriteRelativeCssUrls 仅改写相对资源路径', async () => {
        const { rewriteRelativeCssUrls } = await import('@platform/runtime/style-resources');
        const input = [
            '.a{background:url(icon.png)}',
            '.b{background:url("loading-1.gif")}',
            ".c{background:url('data:image/png;base64,AAA')}",
            '.d{background:url(https://example.com/x.png)}',
            '.e{background:url(/abs.png)}',
            '.f{background:url(#grad)}'
        ].join('');
        const out = rewriteRelativeCssUrls(input, 'https://cdn.jsdelivr.net/npm/layui-layer@1.0.9');
        expect(out).toContain('url(https://cdn.jsdelivr.net/npm/layui-layer@1.0.9/icon.png)');
        expect(out).toContain('url("https://cdn.jsdelivr.net/npm/layui-layer@1.0.9/loading-1.gif")');
        expect(out).toContain("url('data:image/png;base64,AAA')");
        expect(out).toContain('url(https://example.com/x.png)');
        expect(out).toContain('url(/abs.png)');
        expect(out).toContain('url(#grad)');
    });

    it('getExternalCssResource 读取正常资源，且缺失时仅报错一次不永久锁死', async () => {
        const { getExternalCssResource: withoutGm } = await import('@platform/runtime/style-resources');
        expect(withoutGm('jhs_s_a')).toBe('');

        vi.resetModules();
        const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        let ready = false;
        const mockGet = vi.fn((name: string) => (ready && name === 'jhs_s_a' ? '.a{color:red}' : ''));
        vi.stubGlobal('GM_getResourceText', mockGet);

        const { getExternalCssResource } = await import('@platform/runtime/style-resources');
        expect(getExternalCssResource('jhs_s_a')).toBe('');
        expect(getExternalCssResource('jhs_s_a')).toBe('');
        expect(errSpy).toHaveBeenCalledTimes(1);

        ready = true;
        expect(getExternalCssResource('jhs_s_a')).toBe('.a{color:red}');
    });
});
