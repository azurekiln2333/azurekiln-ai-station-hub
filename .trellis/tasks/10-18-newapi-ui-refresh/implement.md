# Implement plan

## 文件所有权与轮次（防止多个 pi 同时写同一文件）

| 轮次 | pane | 子任务 | 可写文件 | 开始条件 |
| --- | --- | --- | --- | --- |
| R1 | p2 | ui-shell-layout | `web/src/main.jsx`（仅 App 的 return 外壳、Header、MobileNav、Footer 及新增 shell 组件）、新建 `web/src/shell.css` | 立即 |
| R1 | p3 | ui-radius-tokens | `web/src/styles.css` | 立即 |
| R1 | p4 | ui-view-dedupe（调研） | 仅 `.trellis/tasks/10-18-ui-view-dedupe/research/dedupe-audit.md` | 立即，只读代码 |
| R1 | p5 | ui-final-check（准备） | 仅 `.trellis/tasks/10-18-ui-final-check/research/*`、临时截图目录 `.tmp-ui-shots/`（不提交） | 立即，只读代码 |
| R2 | p4 | ui-view-dedupe（实施） | `web/src/main.jsx`、`web/src/styles.css`、`web/src/shell.css` | p2 与 p3 都已 commit |
| R3 | p5 | ui-final-check（检查+修复） | 所有 `web/src/*`、`.trellis/spec/frontend/*` | p4 已 commit |

R1 期间 p2 不碰 `styles.css`（shell 样式全部写进 `shell.css`，在 main.jsx 中 `import "./shell.css"` 放在 styles.css 之后）；旧的 `.topbar/.desktop-nav/.mobile-nav/.site-footer/.user-pill` 死样式留给 R2 的 p4 清理。p3 不碰 `main.jsx`。

## 通用约束（所有 pi）

- 编辑前先重读目标片段，只做小范围替换；禁止整文件重写、`git checkout/restore/stash/reset/clean`、全仓库格式化。
- 不改颜色 token、不改后端 `server/`、不改 API 路径与权限语义、不新增 npm 依赖、不 push、不部署。
- New API 源码只读参考，不复制。
- 完成后必须 `npm run build`（仓库根目录）通过。
- 提交：只 `git add <自己改的具体路径>`，不要 `git add .`/`-A`；不要提交 `.claude/settings.local.json`、`.trellis/tasks/10-01-homepage-board-isolation/`、`.tmp-ui-shots/`。规范消息，例如：
  - p2：`feat(web): adopt New API style shell with collapsible sidebar and account menu`
  - p3：`style(web): unify border radius on 0.5rem token scale`
  - p4：`refactor(web): remove duplicated titles and navigation across views`
  - p5：`fix(web): …`（按实际问题）/ `docs(spec): …`
- 若 `git commit` 遇到 index.lock，等几秒重试，不要删锁文件。
- 完成后在自己 pane 输出一段汇报（改了什么、build 结果、commit hash），最后一行写 `DONE`。

## 验证命令

```
npm run build
npm run dev:web           # 前端 5173；后端需要 MySQL，若不可用，前端显示 ApiNotice，截图时注明
```

截图可用本机 Edge/Chrome headless（例如 `msedge --headless --screenshot=... --window-size=1440,900 <url>`），不要为截图新增依赖。

## 回滚点

每个子任务一个 commit；出错时由负责的 pi 以新 commit 修正，不 reset。
