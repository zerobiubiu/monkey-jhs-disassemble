/**
 * 弹窗/确认框工具（提取自 CommonUtil 中无状态部分）。
 * 依赖全局 layer、storageManager、clog。
 * 注：ESC 关闭机制（setupEscClose/_handleGlobalEscKey 等）因深度依赖实例状态
 * 保留在 CommonUtil 类上。
 */

/** 需要明确操作名称和遮罩的确认框，普通提示仍可只传字符串。 */
interface ConfirmPrompt {
    title: string;
    html: string;
    confirmText: string;
    skin: string;
}

/** layer 的按钮是无 href 的链接。让键盘可以操作，并把初始焦点放在取消上。 */
function focusConfirmation(index: number): void {
    const dialog = document.getElementById(`layui-layer${index}`)!;
    const description = dialog.querySelector<HTMLElement>('.layui-layer-content')!;
    const buttons = Array.from(dialog.querySelectorAll<HTMLElement>('.layui-layer-btn a'));
    description.id = `jhs-confirm-message-${index}`;
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-describedby', description.id);
    dialog.setAttribute('aria-label', dialog.querySelector('.layui-layer-title')!.textContent ?? '');
    const close = dialog.querySelector<HTMLElement>('.layui-layer-close');
    if (close) {
        close.setAttribute('aria-label', '关闭');
        buttons.push(close);
    }
    for (const button of buttons) {
        button.setAttribute('role', 'button');
        button.tabIndex = 0;
    }
    const [confirm, cancel] = buttons;
    const order = close ? [close, cancel, confirm] : [cancel, confirm];
    dialog.addEventListener('keydown', (event) => {
        const current = order.indexOf(event.target as HTMLElement);
        if (event.key === 'Tab') {
            event.preventDefault();
            order[(current + (event.shiftKey ? -1 : 1) + order.length) % order.length].focus();
        } else if (current >= 0 && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            if (!event.repeat) order[current].click();
        }
    });
    cancel.focus({ preventScroll: true });
}

/**
 * 在指定位置弹出确认框（原 q）。
 * @param event     触发事件，提供时按鼠标位置定位；null 时居中
 * @param content   提示内容
 * @param onConfirm 确定回调
 * @param onCancel  取消回调
 */
export function q(
    event: MouseEvent | null,
    content: string | ConfirmPrompt,
    onConfirm?: () => void,
    onCancel?: () => void
): void {
    // auto 由 layer 按实际宽高在打开和 resize 时居中。指针坐标则必须带 CSS 单位。
    let offset: 'auto' | [string, string] = 'auto';
    if (event) {
        const left = Math.max(8, Math.min(event.clientX - 130, window.innerWidth - 280));
        const top = Math.max(8, Math.min(event.clientY - 120, window.innerHeight - 180));
        offset = [`${top}px`, `${left}px`];
    }
    const prompt = typeof content === 'string' ? null : content;
    const trigger = prompt && document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let settled = false;
    const cancel = (): void => {
        if (settled) return;
        settled = true;
        onCancel?.();
    };
    const layerIdx = layer.confirm(
        prompt ? prompt.html : content,
        {
            offset,
            fixed: true,
            title: prompt?.title ?? '提示',
            btn: [prompt?.confirmText ?? '确定', '取消'],
            shade: prompt ? 0.35 : 0,
            ...(prompt && {
                skin: prompt.skin,
                move: false,
                resize: false,
                shadeClose: false,
                maxWidth: 420,
                success: (_layer: unknown, index: number) => focusConfirmation(index)
            }),
            zIndex: 999999991,
            end: () => {
                // ESC 和关闭钮不走第二个按钮回调，仍需完成一次取消。
                cancel();
                if (trigger?.isConnected) trigger.focus({ preventScroll: true });
            }
        },
        () => {
            if (settled) return;
            settled = true;
            onConfirm?.();
            layer.close(layerIdx);
        },
        cancel
    );
}

/**
 * 默认弹层尺寸（原 getDefaultArea）。
 * @returns ["85%","90%"]
 */
export function getDefaultArea(): [string, string] {
    return ['85%', '90%'];
}

/**
 * 依据视口宽度返回 layer 弹层尺寸（原 getResponsiveArea）。
 * @param area 自定义 [宽,高]，仅在宽屏(>=1200)生效
 * @returns 形如 ["85%","90%"] 的尺寸数组
 */
export function getResponsiveArea(area?: [string, string]): [string, string] {
    const width = window.innerWidth;
    if (width >= 1200) {
        return area || getDefaultArea();
    } else if (width >= 768) {
        return ['70%', '90%'];
    } else {
        return ['95%', '95%'];
    }
}

/**
 * 在 iframe 子页面中关闭自身 layer 弹层（原 closePage）。
 * 依据设置 needClosePage 决定是否执行：恢复父页滚动、移除遮罩/弹层 DOM、window.close。
 */
export function closePage(): void {
    storageManager.getSetting('needClosePage', 'yes').then((setting: unknown) => {
        if (setting !== 'yes') {
            return;
        }
        parent.document.documentElement.style.overflow = 'auto';
        ['.layui-layer-shade', '.layui-layer-move', '.layui-layer'].forEach(
            (selector: string) => {
                const matches = parent.document.querySelectorAll(selector);
                if (matches.length > 0) {
                    const el = matches.length > 1 ? matches[matches.length - 1] : matches[0];
                    el.parentNode?.removeChild(el);
                }
            }
        );
        window.close();
    }).catch((err: unknown) => clog.error('needClosePage 设置读取失败', err));
}
