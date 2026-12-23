// 鉴黄师 用户脚本入口 —— **组合根（Composition Root）**
//
// 规范 3.3.6：组合根是**唯一**可以 import 所有具体实现的地方，负责创建适配器、
// 仓储实现、事件总线、事务管理器，并装配用例与路由；**不承载任何业务逻辑**。
//
// P2 重构前本文件 443 行，混杂了 CSS 占位符填充、滚条样式生成、图片查看器 IIFE、
// 日志控制台 IIFE、全局异常捕获、44 个插件的注册清单与整段启动编排。现已按
// 「配置 / 装配 / 启动」三类职责拆到 `src/bootstrap/`：
//
//   bootstrap/css.ts      全局样式表注入（含占位符填充与滚条生成）
//   bootstrap/globals.ts  运行时全局挂载（utils / gmHttp / storageManager / …）
//   bootstrap/viewer.ts   图片查看器初始化
//   bootstrap/logger.ts   日志控制台 + 全局异常捕获
//   bootstrap/plugins.ts  插件注册（按站点拆分）
//   bootstrap/boot.ts     启动序列（页面判定 → CSS → 迁移 → 插件执行 → 销毁钩子）
//
// 本文件只保留**不可再拆的装配顺序**：每一步的先后都有历史缺陷依据，
// 详见各 bootstrap 模块与 `bootstrap/boot.ts` 的注释。
//
// 启动顺序（**不可调整**）：
//   0. early-shortcuts：document-start 零 DOM 抢占快捷键捕获权与钩子代理（必须最先）
//   1. 第三方库 CDN @require 注入并挂全局（libs 副作用导入先于业务启动）
//   2. DOM 就绪后按序执行：全局样式 → 基础设施 → 刷新频道 → loading/show →
//      图片查看器 → 日志控制台 → tooltip/layer/凭证 → 插件管理器与启动序列

import './bootstrap/early-shortcuts';
import '@platform/runtime/libs';

import { injectGlobalCss, injectLoggerCss, injectLoadingCss, injectViewerCss } from './bootstrap/css';
import {
    mountCoreGlobals,
    mountCredentialHelpers,
    mountRefreshChannel,
    mountUiGlobals
} from './bootstrap/globals';
import { setupImageViewer } from './bootstrap/viewer';
import { setupLogger } from './bootstrap/logger';
import { createPluginManager } from './bootstrap/plugins';
import { runBootSequence } from './bootstrap/boot';

import { setupLayerWrapper } from '@platform/ui/layer-wrapper';
import { setupTooltip } from '@platform/ui/tooltip';

/** DOM 就绪后执行主体装配（兼容已加载页面直注与 document-start 早注）。 */
function startApp(): void {
    // 1. 全局样式（层叠顺序即注入顺序：后注入者覆盖前者）
    injectGlobalCss();

    // 2–4. 存储/网络基础设施 + 跨标签页刷新频道
    mountCoreGlobals();
    mountRefreshChannel();

    // 5. loading 样式与 loading/show
    injectLoadingCss();
    mountUiGlobals();

    // 6. 图片查看器（注入 viewer 样式后挂 window.showImageViewer）
    setupImageViewer(injectViewerCss);

    // 7. 日志控制台 + 全局异常捕获（注入 logger 样式后创建 clog）
    setupLogger(injectLoggerCss);

    // 8. tooltip / layer 包装 / 凭证辅助
    setupTooltip();
    mountCredentialHelpers();
    setupLayerWrapper();

    // 9. 插件管理器（按站点注册）+ 启动序列
    const pluginManager = createPluginManager();
    void runBootSequence(pluginManager);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startApp, { once: true });
} else {
    startApp();
}