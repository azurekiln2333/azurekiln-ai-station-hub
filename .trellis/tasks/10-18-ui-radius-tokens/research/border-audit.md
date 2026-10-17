# Border / separator audit（10-18-ui-radius-tokens）

范围：`web/src/styles.css`。目标 = 去掉卡片上下“多出来的第二条线”，保留卡片自身边框、列表行分隔、表头线。

## 圆角 token 变更

`:root` 改为 New API 0.5rem 档（明暗共用同一组）：

| token | 值 | 用途 |
| --- | --- | --- |
| `--radius` | `0.5rem` (8px) | 基准 |
| `--radius-xs` | `calc(var(--radius) * 0.5)` = 4px | 小 tag、图表柱顶、小徽标 |
| `--radius-sm` | `calc(var(--radius) * 0.75)` = 6px | chip、小按钮、输入框内元素、列表内小卡 |
| `--radius-md` | `var(--radius)` = 8px | 按钮、输入框、卡片、面板、账号 pill、图标按钮、toast |
| `--radius-lg` | `calc(var(--radius) * 1.5)` = 12px | 弹窗、大容器上限（detail-main、launch-panel、auth-card、board-section、dialog） |
| `--radius-full` | `999px` | 仅圆形头像 / 计数徽标 / 开关 / 圆点 |

原来 `--radius-sm/md/lg` 是 8/12/16，替换后所有引用自动收小；文件内已无写死的 px/rem 圆角。

### 由 `--radius-full` 降级为方形圆角的元素（原先被做成胶囊，不符 New API 观感）

| 选择器 | 改为 | 原因 |
| --- | --- | --- |
| `.user-pill`, `.icon-button` | `--radius-md` | 顶栏按钮，非胶囊 |
| `.chip`, `.tag-chip` | `--radius-sm` | 标签 chip |
| `.recent-list button` | `--radius-sm` | 最近访问按钮 |
| `.view-tools` | `--radius-md` | 工具条按钮 |
| `.checkin-badge`, `.click-badge` | `--radius-sm` | 数据徽标 |
| `.status-pill` | `--radius-sm` | 状态标签（内部圆点仍是 full） |
| `.vote-badge` | `--radius-sm` | 投票按钮 |
| `.compare-chip` | `--radius-sm` | 对比托盘 chip |
| `.submission-status` | `--radius-sm` | 投稿状态徽标 |
| `.toast` | `--radius-md` | 提示条 |
| `.pulse-chart span` | `--radius-xs --radius-xs 0 0` | 柱状图柱顶 |
| `.bookmark-button` (原 `50%`) | `--radius-md` | 方形图标按钮，不是圆点 |
| `.entry-launch` (原 `50%`) | `--radius-sm` | 方形图标按钮 |
| `.score-ring` (原 `50%`) | `--radius-full` | 真圆环，保留圆形语义但走 token |
| `.encrypted-backup-dialog` / `.compare-dialog` | `--radius-lg` | 弹窗统一到 lg（原为 sm，与其它弹窗不一致） |

保留 `--radius-full`：`.nav-count`、`.board-count`、`.launch-count`、`.comments-count`、`.board-section-count`、`.mini-board`、`.user-pill small`、`.status-pill span`（8 处，均为计数徽标/圆点/小徽标）。

## 分隔线检查结论

逐类检查了 `station-card`、`panel-card`、`hero-panel`、`control-panel`、`launch-panel`、`admin-row`、`entry-tile`、`board-section`、`detail-main`、`comment-item`、`compare-table`、`sidebar`、`probe-strip`、`loading-card`/`api-notice`、`auth-card`/`login-card`。

**未发现需要删除的卡片外围重复分隔线**：卡片统一是 `border: 1px solid var(--outline)` + `box-shadow: var(--shadow-sm)` 单层描边，没有额外的 `border-top/bottom`、`::before/::after` 或 `hr` 叠加。

逐条确认保留项：

- `.topbar` `border-bottom`：顶栏与内容的分界，属结构线，保留。
- `.metric-row` / `.comment-item` `border-bottom` + `:last-child { border-bottom: 0 }`：列表行分隔且末行不画线，保留。
- `.compare-table th/td` `border-bottom`：表格行线（表头线），保留。
- `.board-section` `border-top: 4px solid var(--board-accent)`：板块身份色装饰边，与 `border: 1px` 不产生双线（同一边被覆盖），保留。
- `.oauth-divider::before/::after`：登录页 “或” 分隔文字两侧的装饰线，属内容而非卡片边缘，保留。
- `.site-footer` `border-top`：`Footer` 组件本身由 R1 的 p2 删除，对应死样式留给 R2 的 p4 清理，本任务不改（非本 pane 范围）。

## 验证

- `grep border-radius web/src/styles.css` → 全部为 `var(--radius-*)`（无 px/rem、无 `50%`）。
- `:root` 颜色 token 行零 diff（仅 `--radius*` 行变化）。
- 布局尺寸（padding/margin/width/height）未改动。
