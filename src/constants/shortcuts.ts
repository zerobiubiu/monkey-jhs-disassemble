/**
 * 快捷键动作目录（纯数据层）。
 *
 * 本文件只描述「有哪些动作、默认键位、生效页面」，不包含任何执行逻辑，
 * 供三处共用：
 * - `plugins/shortcuts/shortcut-plugin.ts`：按目录注册动作与默认键；
 * - `components/setting-panels/shortcut-panel.tsx`：渲染管理页行；
 * - `plugins/setting/shortcut-recorder.ts`：录制态回填默认值。
 *
 * 修改动作集合时同步本文件、`shortcut-actions.ts` 与
 * `docs/changes/07-architecture-v2/02-shortcut-settings-panel.md`。
 */

/** 快捷键生效范围。 */
export type ShortcutScope = 'all' | 'detail' | 'list' | 'detail-batch';

/** 单个快捷键动作定义。 */
export interface ShortcutDefinition {
    /** 稳定动作 id（配置键，勿随意改名）。 */
    id: string;
    /** 管理页展示名。 */
    label: string;
    /** 生效页面。 */
    scope: ShortcutScope;
    /** 默认键位（规范化形态，如 `Alt+S`）。 */
    defaultKeys: string;
    /** 管理页/悬停说明。 */
    hint: string;
}

/** 范围展示名。 */
export const SHORTCUT_SCOPE_LABELS: Record<ShortcutScope, string> = {
    all: '所有页面',
    detail: '详情页',
    list: '列表页',
    'detail-batch': '详情页/批量栏'
};

/**
 * 动作目录。
 *
 * 默认键位取常用组合；部分组合（`Ctrl+1`…`Ctrl+5` 在 Chrome/Edge 切换标签页、
 * `Ctrl+Q` 在部分浏览器退出）可能被浏览器优先处理，风险与改绑入口见
 * 管理页与 `docs/changes/07-architecture-v2/02-shortcut-settings-panel.md`。
 * 用户可在设置中逐项改绑或清空（清空 = 该动作不响应）。
 */
export const SHORTCUT_DEFINITIONS: readonly ShortcutDefinition[] = [
    {
        id: 'open-settings',
        label: '打开设置',
        scope: 'all',
        defaultKeys: 'Alt+S',
        hint: '打开完整设置弹层'
    },
    {
        id: 'toggle-log',
        label: '显示/隐藏日志',
        scope: 'all',
        defaultKeys: 'Alt+O',
        hint: '切换页面内日志控制台'
    },
    {
        id: 'page-top',
        label: '回到顶部',
        scope: 'all',
        defaultKeys: 'Alt+T',
        hint: '平滑滚动到页面顶部'
    },
    {
        id: 'page-prev',
        label: '上一页',
        scope: 'list',
        defaultKeys: 'ArrowLeft',
        hint: '点击分页栏的上一页链接'
    },
    {
        id: 'page-next',
        label: '下一页',
        scope: 'list',
        defaultKeys: 'ArrowRight',
        hint: '点击分页栏的下一页链接'
    },
    {
        id: 'batch-request-list',
        label: '请求列表',
        scope: 'list',
        defaultKeys: 'Alt+R',
        hint: '等同左侧批量选择栏「请求列表」'
    },
    {
        id: 'batch-select-all',
        label: '全选',
        scope: 'list',
        defaultKeys: 'Ctrl+A',
        hint: '勾选当前可见列表全部视频；再次触发先取消再全选刷新（等同左侧「全选」）'
    },
    {
        id: 'batch-invert',
        label: '反选',
        scope: 'list',
        defaultKeys: 'Ctrl+I',
        hint: '颠倒当前勾选状态（等同左侧「反选」）'
    },
    {
        id: 'batch-clear',
        label: '清空选择',
        scope: 'list',
        defaultKeys: 'Alt+X',
        hint: '清空当前勾选（等同左侧「清空」，无选择时不响应）'
    },
    {
        id: 'batch-lists',
        label: '评价与清单',
        scope: 'list',
        defaultKeys: 'Tab',
        hint: '打开批量评价与多选清单窗口（仅选中后浮条出现时可用）'
    },
    {
        id: 'detail-fav',
        label: '收藏（想看）',
        scope: 'detail-batch',
        defaultKeys: 'Alt+Q',
        hint: '详情页快捷收藏按钮；列表页选中后作用于批量浮条「收藏」'
    },
    {
        id: 'detail-watched',
        label: '已看',
        scope: 'detail-batch',
        defaultKeys: 'Alt+W',
        hint: '详情页「已读」按钮；列表页选中后作用于批量浮条「已读」'
    },
    {
        id: 'detail-block',
        label: '屏蔽',
        scope: 'detail-batch',
        defaultKeys: 'Alt+B',
        hint: '详情页「屏蔽」按钮；列表页选中后作用于批量浮条「拉黑」'
    },
    {
        id: 'rate-1',
        label: '评分 1 星',
        scope: 'detail-batch',
        defaultKeys: 'Alt+1',
        hint: '点击当前页面 1 星（详情页评分条或批量浮条）'
    },
    {
        id: 'rate-2',
        label: '评分 2 星',
        scope: 'detail-batch',
        defaultKeys: 'Alt+2',
        hint: '点击当前页面 2 星（详情页评分条或批量浮条）'
    },
    {
        id: 'rate-3',
        label: '评分 3 星',
        scope: 'detail-batch',
        defaultKeys: 'Alt+3',
        hint: '点击当前页面 3 星（详情页评分条或批量浮条）'
    },
    {
        id: 'rate-4',
        label: '评分 4 星',
        scope: 'detail-batch',
        defaultKeys: 'Alt+4',
        hint: '点击当前页面 4 星（详情页评分条或批量浮条）'
    },
    {
        id: 'rate-5',
        label: '评分 5 星',
        scope: 'detail-batch',
        defaultKeys: 'Alt+5',
        hint: '点击当前页面 5 星（详情页评分条或批量浮条）'
    },
    {
        id: 'detail-list',
        label: '聚焦清单搜索',
        scope: 'detail',
        defaultKeys: 'Alt+L',
        hint: '滚动到清单面板并聚焦搜索框'
    },
    {
        id: 'detail-preview',
        label: '打开预告片',
        scope: 'detail',
        defaultKeys: 'Alt+P',
        hint: '触发详情页封面上的预告片入口'
    }
];