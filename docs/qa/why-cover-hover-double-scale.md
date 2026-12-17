# 为什么鼠标移到封面边缘会先放大一次，移到图片上再放大第二次？

> **记录日期**：2026-12-17
> **来源**：实机反馈与连续多轮卡片交互修复（v2.13.5–v2.13.8）
> **关联变更文档**：[`126`](../changes/10-card-redesign/13-javdb-cover-hover-zone-vlt-bottom-and-missav-arrow.md)、[`127`](../changes/10-card-redesign/14-javdb-cover-shrinkwrap-shadow-and-empty-tags-align.md)、[`128`](../changes/10-card-redesign/15-suppress-native-cover-hover-double-scale.md)、[`129`](../changes/10-card-redesign/16-javdb-cover-inset-hover-zone-and-fast-return.md)
> **状态**：✅ 已修复（v2.13.8）

## 问题

正方形/窄幅封面卡片上，鼠标移入封面两侧灰棕底色区域时图片先放大一次（无阴影），移到图片本体后再放大第二次（带阴影）；且放大后要移出图片边界才能缩回，手感迟钝。

## 简短回答

**第一次放大来自 JavDB 原站自带的 `a:hover .cover img` / `.cover:hover img` 缩放规则没被压制**；第二次才是增强层自己的图片悬停缩放。后续又发现热区与图片同尺寸会导致「放大撑大命中区、缩回迟钝」，于是把悬停热区与放大图像彻底解耦。

## 根因与证据

1. **热区过大（doc/126）**：早期封面放大热区覆盖整张卡片，收窄到图片本体并隔离状态胶囊与 checkbox 热区（90ms 防误触）。
2. **盒模型收缩后暴露原站规则（doc/127 → 128）**：v2.13.6 为非满幅图片加收缩盒模型后，发现移入两侧底色区触发原站 `a:hover .cover img` 缩放。
   - 修法（doc/128）：对 `.cover > img`、`a.box:hover .cover > img`、`.cover:hover > img` 显式 `transform: none !important`；仅在更高特异性的 `.item:not(:has(.jhs-lp-batch-item:hover)) .cover > img:hover` 应用 `transform: scale(1.08) !important`。
3. **热区与放大耦合（doc/129）**：
   - 注入独立 `<span class="jhs-cover-hover-zone" aria-hidden="true">`；图片加载后按 `naturalWidth / naturalHeight` 与封面容器比例算出图片实际占比，向内收缩到 **74% × 74%** 居中区域。
   - `.cover > img` 设 `pointer-events: none`；热区 `z-index: 62` 且尺寸不随图片放大；只有 `.cover:has(> .jhs-cover-hover-zone:hover)` 触发放大（70ms 延迟 / 200ms 展开）；离开内缩热区立即 `0ms` 延迟 / `110ms ease-out` 快速缩回。

## 结论与后续

- 增强层要给宿主元素加重写交互（缩放/悬停）时，必须先确认原站同名状态选择器是否已生效，显式压制原站规则而不是叠加。
- 悬停热区应与视觉放大解耦：用独立、不随 transform 变化的固定尺寸元素做命中区，才能避免「放大后更难移出」。
- 同主题相邻问题：封面阴影同步渐显、空 `.tags` 槽位对齐（doc/127）、契约与文档细节见各变更文档。
