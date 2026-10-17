# NewAPI-style UI refresh（azurekiln-ai-hub web）

用户需求（2026-10-18）。由同工作区 4 个 pi（herdr w1J:p2/p3/p4/p5）实施，根协调者（Claude，w1J:p1）只做调度与方向监督，不改代码、不做代码检查。

## 背景

- 前端：`web/src/main.jsx`（单文件 React 19，约 3100 行）+ `web/src/styles.css`（约 2500 行）+ `web/src/api.js`。Vite 构建，无测试框架。
- 布局参考：`D:\My2KProjects\new-api\web\src\components\layout\`（app-header、app-sidebar、authenticated-layout、public-header 等）和 `components/ui/sidebar.tsx` 的折叠动画。只读参考，不复制源码。
- 成功案例：`D:\My2KProjects\codebuddy2api-ui_template`（`docs/design-system.md`），但其中已知问题必须避免（见下）。

## 需求

1. 圆角：按 New API `--radius: 0.5rem` 档（与 MD3 medium 8px 一致）建立 token 阶梯，全站引用 token，不再有大圆角。
2. 色调：保持本系统现有颜色 token（`:root` 与 `[data-theme="dark"]` 中的 surface/primary/text 等），不改色值。
3. 布局照 New API：
   - 顶栏：左侧侧栏开关 + 品牌；右侧主题切换 + 账号头像菜单（头像/用户名/角色、退出登录）；未登录时右上角“登录”按钮。
   - 左侧导航侧栏：探索站点、我的收藏（带数量）、管理后台（仅 admin）。展开/收起有平滑动画（宽度过渡、文字淡出、图标不跳），遵守 prefers-reduced-motion；折叠状态存 localStorage（仅 UI 偏好）。
   - 手机：侧栏改为抽屉，不用底部 tab 栏。
4. 删除（避免 template 里的问题）：
   - 侧栏不放“管理工作区 / 管理员”之类的身份卡片；侧栏底部不放“管理员会话”。
   - 主体底部不放品牌页脚（当前 `Footer` 的 “AzureKiln AI Hub …” 删除）。
   - 卡片上下不出现多余的分隔线（卡片外的 border-top/bottom、::before/::after、hr）；卡片本身边框与列表行分隔保留。
   - 同一指标不出现两条进度条/两套展示。
5. 不重复：同一页面不出现重复标题、重复导航（顶栏导航 + 侧栏 + 页内侧栏同时存在）、重复说明文案。导航只保留侧栏一处。
6. 不改崩原有界面：探索（含板块分组、筛选、搜索、/ 快捷键、最近访问、对比托盘）、详情（评论、投票、收藏、分享、对比、延迟刷新）、收藏、登录/注册/OAuth 回调、管理后台（板块、站点、拖拽排序、投稿审核、JSON/SQL/加密备份导入导出、延迟检测）、提交站点弹窗、toast、明暗主题全部保持可用；hash 路由（`#/`、`#/favorites`、`#/login`、`#/admin`、详情）不变；API 调用与权限语义不变。
7. 令牌管理：本项目后端（`server/server.js`）没有 API key / 令牌概念（只有登录 JWT 会话），不新增令牌管理页，也不改后端。

## 验收标准

- [ ] `styles.css` 中 `border-radius` 只引用 radius token（`--radius-full` 用于圆形头像/徽标可保留），基准 0.5rem。
- [ ] 色值 token 未改动（`git diff` 中 `:root` 颜色行无变化）。
- [ ] 顶栏右上角为头像菜单 + 退出；顶栏不再有中间导航按钮；侧栏可折叠且有过渡动画；reduced-motion 下无动画。
- [ ] 无 Footer、无底部 mobile tab 栏、无侧栏身份卡片/会话卡片。
- [ ] 各页面只有一个页面主标题，无重复导航。
- [ ] 第 6 条列出的功能逐项可用；`npm run build` 通过；浏览器（桌面 1440 宽 + 手机 390 宽，明暗各一）截图无错位、无横向滚动。
- [ ] 每个子任务完成即用规范 commit 提交（`feat(web): …` / `style(web): …` / `refactor(web): …` / `chore(trellis): …`），只 add 自己改动的路径。

## 子任务

| 子任务 | 负责 pane | 内容 |
| --- | --- | --- |
| 10-18-ui-shell-layout | w1J:p2 | 顶栏、侧栏、账号菜单、手机抽屉、删除 Footer/MobileNav |
| 10-18-ui-radius-tokens | w1J:p3 | 圆角 token 阶梯与全站替换、卡片多余分隔线 |
| 10-18-ui-view-dedupe | w1J:p4 | 各页面去重、页头结构、收藏页内侧栏、管理后台页头 |
| 10-18-ui-final-check | w1J:p5 | 基线截图、最终全量检查与修复、spec 更新、归档 |

执行顺序与文件所有权见 `implement.md`。
