# Radius tokens and card border cleanup（pane w1J:p3，R1）

父任务：`.trellis/tasks/10-18-newapi-ui-refresh/`（先读 prd.md、design.md、implement.md）。

## 范围

只改 `web/src/styles.css`。R1 不碰 `main.jsx`、不碰 `shell.css`（p2 正在写）。

## 要求

- 在 `:root` 按 design.md 定义 `--radius` 0.5rem 及 xs/sm/md/lg/full 阶梯，替换现有 4/8/12/16 定义。
- 全文件 `border-radius` 写死的 px/rem 值改为对应 token；最大不超过 `--radius-lg`（12px）；`--radius-full` 只用于圆形头像、计数徽标、开关、圆点。原来用 `--radius-full` 的普通按钮/输入框/chip 改为 `--radius-md` 或 `--radius-sm`。
- 卡片外多余分隔线：检查 station card、panel-card、admin-row、board section、detail panel、comment、compare 等，删除卡片上下多出的 border-top/border-bottom/::before/::after/hr 造成的“两条线”；卡片自身边框、列表行之间的分隔、表头线保留。
- 不改任何颜色值、不改布局尺寸（除圆角相关）。
- 在 `.trellis/tasks/10-18-ui-radius-tokens/research/border-audit.md` 记录删除了哪些分隔线及原因（简短）。

## 验收

- [ ] `grep border-radius web/src/styles.css` 只出现 var(--radius-*) 或 0/50%（圆点）。
- [ ] 颜色 token 行无 diff；`npm run build` 通过。
- [ ] 提交：`git add web/src/styles.css .trellis/tasks/10-18-ui-radius-tokens/research/border-audit.md`，消息 `style(web): unify border radius on 0.5rem token scale`。
