# UI regression check and final review（pane w1J:p5，R1 准备 → R3 检查修复）

父任务：`.trellis/tasks/10-18-newapi-ui-refresh/`（先读 prd.md、design.md、implement.md）。

## R1（立即，不改代码）

- 读 `web/src/main.jsx`，把父 PRD 第 6 条的每个功能整理成回归清单（入口、操作、预期），写入 `.trellis/tasks/10-18-ui-final-check/research/regression-checklist.md`。
- 确认截图方案：本机 Edge/Chrome headless 或现有工具，不新增依赖；确认后端/MySQL 是否可用（`.env` 只看键名，不输出值），把可行的验证方式写进同一文件。

## R3（等协调者通知：p4 commit 后开始）

- 全量 review `git diff <R1 前的基线 commit 2789176>..HEAD -- web/`，逐条对照父 PRD 验收标准与回归清单。
- `npm run build`；启动 dev，桌面 1440 与手机 390、明/暗各截图到 `.tmp-ui-shots/`（不提交），检查无错位、无横向滚动、无重复元素、圆角统一、动画存在。
- 发现问题直接小范围修复，每类问题一个 commit（`fix(web): …`）。
- Phase 3.3：按 `.trellis/spec/frontend/` 现有格式补充本次确立的约定（圆角 token、shell 结构、导航唯一），commit `docs(spec): record UI shell and radius conventions`。
- 结束后清理 `.tmp-ui-shots/` 等临时文件；在 pane 汇报最终结果与所有 commit hash，最后一行 `DONE`。
