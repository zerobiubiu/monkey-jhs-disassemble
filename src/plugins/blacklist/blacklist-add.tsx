/**
 * 演员黑名单添加（提取自 blacklist-plugin.tsx 的 addBlacklist）。
 *
 * 将当前演员/分类加入黑名单，并递归抓取其全部番号写入鉴定记录。
 * 含确认弹窗、navigator.locks 互斥、loading 状态与错误/成功提示。
 *
 * 无循环值导入：本模块仅以 `import type` 依赖 BlacklistPlugin（运行期擦除）。
 */
import { currentHref } from '@constants/site';

import { jsxToString } from '@platform/ui/jsx-to-string';

import type { ActressInfo } from '@plugins/base-plugin';
import { filterActorVideo } from '@plugins/blacklist/blacklist-scraper';
import type { BlacklistPlugin } from '@plugins/blacklist-plugin';

import { BlacklistConfirmMessage } from '@components/blacklist/blacklist-confirm-message';

/**
 * 将当前演员/分类加入黑名单，并递归抓取其全部番号。
 * 对应原 L7327-7439。
 *
 * @param plugin BlacklistPlugin 实例（读取 getActressPageInfo/filterActorVideo，写入 loadObj/lastPageLink/nextPageLink）
 * @param event 触发点击的 jQuery 事件（取 clientX/clientY 定位确认弹窗）
 */
export async function addBlacklist(plugin: BlacklistPlugin, event: MouseEvent): Promise<void> {
    const position = {
        clientX: event.clientX,
        clientY: event.clientY + 80
    };
    const isAlreadyBlacklisted = $('#addBlacklistBtn span').text().includes('已加入');
    let blacklistInfo: ActressInfo;
    let isActress: boolean;
    let tagName: string = '';
    if (currentHref.includes('/tags')) {
        const tagUrl = new URL(currentHref);
        tagUrl.searchParams.delete('page');
        tagName = $('#jhs-check-tag').text().trim();
        blacklistInfo = {
            starId: 'no-' + tagName,
            name: '虚拟演员-' + tagName,
            allName: ['虚拟演员'],
            role: '虚拟演员',
            movieType: tagName,
            blacklistUrl: tagUrl.toString()
        };
        isActress = false;
    } else {
        blacklistInfo = plugin.getActressPageInfo();
        isActress = true;
    }
    const { starId, name, allName, role, movieType, blacklistUrl } = blacklistInfo;
    // 用参数值判断页码：`page=10` 等子串会被 `page=1` 误判为第一页（doc/81 G10 P2）
    const pageParam = Number(new URLSearchParams(window.location.search).get('page') ?? '1');
    const notFirstPageByQuery = Number.isFinite(pageParam) && pageParam > 1;
    const confirmMessage = jsxToString(
        <BlacklistConfirmMessage
            tagName={tagName}
            name={name}
            isAlreadyBlacklisted={isAlreadyBlacklisted}
            isActress={isActress}
            notFirstPageByQuery={notFirstPageByQuery}
        />
    );
    utils.q(position as unknown as MouseEvent, confirmMessage, async () => {
        navigator.locks
            .request(
                'checkNewActressActorFilterCar',
                {
                    ifAvailable: true
                },
                async (lock: unknown) => {
                    clog.debug('获取锁', lock);
                    if (lock) {
                        plugin.loadObj = loading();
                        try {
                            await storageManager.addBlacklistItem({
                                starId: starId ?? undefined,
                                name,
                                allName,
                                role,
                                movieType,
                                url: blacklistUrl ?? undefined
                            });
                            await filterActorVideo(plugin, name, starId);
                            // 仅当本次操作确实解析到最后一页链接时才提供跳转；
                            // 单页演员不得弹出 "undefined" 或沿用旧链接（doc/81 P1-20）。
                            if (plugin.lastPageLink) {
                                const okShow = show.ok(
                                    `屏蔽结束,是否跳转到最后一页: ${plugin.lastPageLink}`,
                                    {
                                        duration: -1,
                                        close: true,
                                        onClick: () => {
                                            okShow.closeShow?.();
                                            if (plugin.lastPageLink) {
                                                window.location.href = plugin.lastPageLink;
                                            }
                                        }
                                    }
                                );
                            } else {
                                show.ok('屏蔽结束');
                            }
                        } catch (error: unknown) {
                            clog.error(error);
                            if (plugin.nextPageLink) {
                                const errorShow = show.error(
                                    '发生错误, 是否填转到解析失败的那一页? (点击并跳转)',
                                    {
                                        duration: -1,
                                        close: true,
                                        onClick: () => {
                                            errorShow.closeShow?.();
                                            if (plugin.nextPageLink) {
                                                window.location.href = plugin.nextPageLink;
                                            }
                                        }
                                    }
                                );
                            } else {
                                show.error(
                                    '屏蔽失败: ' +
                                        (error instanceof Error ? error.message : String(error))
                                );
                            }
                        } finally {
                            plugin.loadObj!.close();
                        }
                    } else {
                        show.error('当前有定时任务在后台执行中, 无法发起此操作');
                    }
                }
            )
            .catch((lockError: unknown) => {
                clog.error('锁任务出现错误:', lockError);
            });
    });
}
