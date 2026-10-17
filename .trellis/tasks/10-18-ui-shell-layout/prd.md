# Shell layout: header, sidebar, account menu（pane w1J:p2，R1）

父任务：`.trellis/tasks/10-18-newapi-ui-refresh/`（先读 prd.md、design.md、implement.md）。

## 范围

- `web/src/main.jsx`：App 的 return 外壳、`Header`、`NavButton`、`MobileNav`、`Footer`，以及新增 `AppSidebar` / `AccountMenu` / 移动抽屉组件。
- 新建 `web/src/shell.css`，在 main.jsx 中 `import "./styles.css"` 之后 import。R1 不改 `styles.css`。

## 要求

- 顶栏（New API app-header）：左 侧栏开关 + 品牌；右 主题切换 + 头像菜单（首字母头像、用户名、ADMIN 角色、下拉里的邮箱和“退出登录”）；未登录显示“登录”。顶栏不再有中间导航。
- 侧栏：探索站点、我的收藏（数量徽标）、管理后台（仅 admin）。展开/折叠宽度过渡 + 文字淡出 + 图标不跳；`prefers-reduced-motion` 关闭动画；折叠状态存 localStorage `azurekiln:sidebar`。折叠时项有 title。
- 不放任何身份卡片、会话卡片、底部品牌块。
- ≤800px：抽屉式侧栏（遮罩、Esc/遮罩/选择后关闭、焦点回到开关）。
- 删除 `MobileNav`、`Footer` 的渲染与组件（CSS 死样式由 p4 在 R2 清理）。
- 登录页与 OAuth 回调不显示侧栏。
- 所有 view 切换仍走 `setViewWithHash`，hash 路由不变；CompareTray / 弹窗 / toast 不被侧栏或顶栏遮挡。

## 验收

- [ ] 以上要求逐条满足；`npm run build` 通过。
- [ ] 提交：`git add web/src/main.jsx web/src/shell.css`，消息 `feat(web): adopt New API style shell with collapsible sidebar and account menu`。
