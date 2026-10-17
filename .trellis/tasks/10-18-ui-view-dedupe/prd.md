# View de-duplication and page structure（pane w1J:p4，R1 调研 → R2 实施）

父任务：`.trellis/tasks/10-18-newapi-ui-refresh/`（先读 prd.md、design.md、implement.md）。

## R1（立即，只读代码）

审计 `web/src/main.jsx` + `web/src/styles.css` 中所有重复元素，写入 `.trellis/tasks/10-18-ui-view-dedupe/research/dedupe-audit.md`：
重复标题、重复说明文字、重复导航（顶栏 nav / 收藏页 aside.sidebar / MobileNav）、同一指标多处展示、无行为的按钮（如收藏页“最近访问/高评分”）、页头结构不一致处。每条给出位置（组件名+行号）和拟定改法。R1 不改任何代码文件。

## R2（等协调者通知：p2 和 p3 都 commit 后开始）

- 先 `git log --oneline -5` 确认两个 commit 已在，然后重读文件。
- 按审计实施：每页一个 h1 + 一行说明 + 右侧操作区（New API 页头）；删除收藏页内 `aside.sidebar`（导航已由全局侧栏负责）；管理后台页头操作按钮过多时分组（主操作“新增站点”突出，导入/导出/备份收进次级按钮组或下拉），功能一个都不能少；探索页 hero 与统计不重复。
- 清理 R1 留下的死样式：`.topbar`、`.topbar-inner`、`.desktop-nav`、`.nav-link`、`.nav-count`、`.user-pill`、`.mobile-nav`、`.site-footer`、旧 `.sidebar` / `.sidebar-item`（确认无引用后再删）。
- 不改业务逻辑、API、hash 路由、颜色。

## 验收

- [ ] audit 文件中每条都已处理或注明保留理由。
- [ ] `npm run build` 通过；所有父 PRD 第 6 条功能仍在。
- [ ] 提交：`git add web/src/main.jsx web/src/styles.css web/src/shell.css .trellis/tasks/10-18-ui-view-dedupe/research/dedupe-audit.md`（只加实际改过的），消息 `refactor(web): remove duplicated titles and navigation across views`。
