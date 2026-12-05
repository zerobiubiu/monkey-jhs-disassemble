/**
 * jsdom 环境缺失的浏览器全局替身。
 *
 * Node 26 的 jsdom 环境不提供 `localStorage` 全局（`typeof localStorage ===
 * 'undefined'`），凡在 `beforeEach` 里直接调 `localStorage.clear()` 的用例都会
 * 抛 `Cannot read properties of undefined (reading 'clear')`。
 *
 * 此前 `tests/fc2-app-auth.test.ts` 内联了一份替身，`backup-extra-restore` 与
 * `weekly-recommend-preload` 两个套件缺失同一份实现而全红。此处收敛为唯一实现
 * （规范 §10.3 禁止重复实现），套件按需 `vi.stubGlobal('localStorage', createStorage())`。
 *
 * 语义只覆盖键值读写，不模拟配额、跨标签页同步或 `storage` 事件——本仓库的
 * 现有用例都只断言读写结果。
 */

/** 内存版 `Storage` 替身（键值语义与 Web Storage 一致）。 */
export function createStorage(): Storage {
    const map = new Map<string, string>();
    // jsdom 的 Storage 是 `Illegal constructor`（既不能 `new` 也不能 `extends`），
    // 所以替身用对象字面量实现。注意方法必须作为**自有属性**存在：这样
    // `vi.spyOn(localStorage, 'setItem')` 能直接拦截写入；若改为继承
    // `Storage.prototype`，原生实现需要内部槽位，调用会抛 Illegal invocation。
    return {
        get length(): number {
            return map.size;
        },
        clear(): void {
            map.clear();
        },
        getItem(key: string): string | null {
            return map.has(key) ? (map.get(key) as string) : null;
        },
        key(index: number): string | null {
            return Array.from(map.keys())[index] ?? null;
        },
        removeItem(key: string): void {
            map.delete(key);
        },
        setItem(key: string, value: string): void {
            map.set(key, String(value));
        }
    } as Storage;
}
