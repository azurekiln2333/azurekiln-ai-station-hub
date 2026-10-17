# Design

## 圆角 token（styles.css `:root`，明暗共用）

```css
--radius: 0.5rem;                        /* 8px，New API 0.5 档 / MD3 medium */
--radius-xs: calc(var(--radius) * 0.5);  /* 4px  徽标、小 tag */
--radius-sm: calc(var(--radius) * 0.75); /* 6px  chip、小按钮、输入框内元素 */
--radius-md: var(--radius);              /* 8px  按钮、输入框、卡片、面板 */
--radius-lg: calc(var(--radius) * 1.5);  /* 12px 弹窗、大容器（上限） */
--radius-full: 999px;                    /* 仅圆形头像、计数徽标、开关 */
```

现有 `--radius-sm/md/lg` 是 8/12/16，改为上表后所有引用自动收小；写死的 px 圆角改为 token。不再新增大于 `--radius-lg` 的圆角。

## Shell 结构（参考 new-api authenticated-layout / app-header / app-sidebar）

```
.app-shell[data-sidebar=expanded|collapsed]
├─ header.app-header       固定顶部 56px：[侧栏开关][品牌] ……… [主题][头像菜单 | 登录]
├─ aside.app-sidebar       顶栏下方，展开 220px / 折叠 56px；nav 项 = 图标 + 文字
└─ main.app-main           margin-left = 侧栏宽度；内容 max-width 1280 居中
```

- 侧栏宽度用 CSS 变量 `--sidebar-width`，`transition: width 200ms ease`；文字 `opacity` + `visibility` 淡出，图标列宽固定，避免跳动；`main` 的 margin-left 同变量同时长过渡（不要两套不同时长，避免首帧遮挡）。
- `@media (prefers-reduced-motion: reduce)` 关闭过渡。
- 折叠项用 `title`/`aria-label` 保持可读；开关按钮 `aria-label="折叠侧栏/展开侧栏"`，`aria-expanded`。
- ≤ 800px：侧栏隐藏，顶栏开关打开抽屉（遮罩 + 滑入，Esc/遮罩/选择路由后关闭，焦点回到开关）。
- 头像菜单：按钮显示首字母头像 + 用户名（窄屏仅头像）；下拉含用户名、邮箱、角色、“退出登录”。点外部/Esc 关闭。
- 登录页 `view === "login"` / OAuth 回调：不显示侧栏，只保留顶栏（New API public 布局）。
- 新增的 shell 组件写在 `main.jsx` 内（项目是单文件结构，保持一致），shell 样式集中在 styles.css 的一个 `/* App shell */` 段落。

## 去重规则

- 导航唯一：只有侧栏。删除顶栏 `desktop-nav`、`MobileNav`、`Footer` 及其 CSS。
- 收藏页：删除页内 `aside.sidebar`（与全局侧栏重复，且“最近访问/高评分”按钮无行为）；如需分组，用页头下的 tab/chip，且必须真实可用。
- 页头统一：每页一个 `h1` + 一行说明 + 右侧操作区；不在卡片里再次重复页标题。
- 探索页 hero 保留产品信息但不与页头重复；统计 metric 只出现一处。

## 不变项

API 路径、请求体、权限判断、hash 路由、localStorage key（`azurekiln:*`）、颜色 token、业务组件行为。
