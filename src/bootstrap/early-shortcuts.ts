/**
 * 最早阶段抢占快捷键捕获权（document-start 零 DOM / 零第三方库依赖）。
 *
 * 必须在 `main.tsx` 顶部最先 import：先于 `libs.ts`、CSS 注入、存储迁移与所有插件，
 * 立即在 JavDB 站点挂载 `shortcutHub` 的 `window`/`unsafeWindow` 捕获监听并安装
 * `EventTarget.prototype.addEventListener` 代理，保证后续注册的页面或脚本钩子无法压过。
 */
import { isJavdbSite } from '@constants/site';
import { shortcutHub } from '@platform/ui/shortcut-hub';

if (isJavdbSite) {
    shortcutHub.mount();
}
