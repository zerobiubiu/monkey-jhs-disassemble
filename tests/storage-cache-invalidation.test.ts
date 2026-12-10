/**
 * storage-cache-invalidation 单测（doc/39）。
 *
 * 回归重点：**数据写入不得清设置缓存** —— 这是「打开新视频弹窗要等旧视频操作落库」
 * 阻塞的根因；设置写入则只清设置缓存（数据缓存保持有效）。
 */

import { describe, expect, it, vi } from 'vitest';

import { invalidateCachesFor } from '@platform/storage/cache-invalidation';

/** 缓存失效替身：记录被调用的清理方法。 */
function createTargetStub() {
    return {
        clearCarListCache: vi.fn(),
        clearSettingCache: vi.fn(),
        clearFilterActorActressCarListCache: vi.fn(),
        clearFavoriteActressListCache: vi.fn()
    };
}

describe('invalidateCachesFor 数据写入（car_list / 清单）', () => {
    it('清 car_list、屏蔽清单与收藏演员缓存，返回缓存名', () => {
        const target = createTargetStub();

        const cleared = invalidateCachesFor('data', target);

        expect(target.clearCarListCache).toHaveBeenCalledTimes(1);
        expect(target.clearFilterActorActressCarListCache).toHaveBeenCalledTimes(1);
        // doc/81 P1-03 残余：收藏演员缓存写路径已回写，跨标签失效也必须清。
        expect(target.clearFavoriteActressListCache).toHaveBeenCalledTimes(1);
        expect(cleared).toEqual(['carList', 'filterActorActressCarList', 'favoriteActressList']);
    });

    it('**不清设置缓存**（doc/39 根因回归）', () => {
        const target = createTargetStub();

        invalidateCachesFor('data', target);

        expect(target.clearSettingCache).not.toHaveBeenCalled();
    });
});

describe('invalidateCachesFor 设置写入', () => {
    it('只清设置缓存，返回缓存名', () => {
        const target = createTargetStub();

        const cleared = invalidateCachesFor('settings', target);

        expect(target.clearSettingCache).toHaveBeenCalledTimes(1);
        expect(cleared).toEqual(['setting']);
    });

    it('不动数据缓存（设置变更与 car_list 无关）', () => {
        const target = createTargetStub();

        invalidateCachesFor('settings', target);

        expect(target.clearCarListCache).not.toHaveBeenCalled();
        expect(target.clearFilterActorActressCarListCache).not.toHaveBeenCalled();
        expect(target.clearFavoriteActressListCache).not.toHaveBeenCalled();
    });
});