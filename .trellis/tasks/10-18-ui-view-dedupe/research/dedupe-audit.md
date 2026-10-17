# 视图去重审计（R1）

范围：`web/src/main.jsx`（3095 行）、`web/src/styles.css`（2460 行）。只读审计，未改动任何代码。
基线 commit：`c259b3a chore(trellis): plan New API style UI refresh tasks`（工作树干净，无未提交的 `web/src` 改动）。

行号均为审计时的**原始行号**；R2 已在 `a20c6a0`（p2 shell）与 `7d4af61`（p3 radius）之后实施，实施了按选择器/组件名定位，而非按数字盲改。具体落地情况见文末第 10 节。

图例：`A` = R2 必做；`B` = R2 应当做（小改动）；`K` = 保留（附理由）；`OWNED-BY-OTHERS` = 属于 p2/p3 的文件区域，p4 只做确认性清理。

---

## 1. 重复导航

| # | 级别 | 位置 | 证据 | 拟定改法 |
| --- | --- | --- | --- | --- |
| 1.1 | A | `main.jsx:915-936` `Header` 内 `<nav className="desktop-nav">` | 顶栏中间导航：探索站点 / 我的收藏 / 管理后台（`nav-count` 徽标在 `920`） | p2 负责删除；R2 确认 `desktop-nav`、`nav-link`、`nav-count`、`NavButton` 无残留引用 |
| 1.2 | A | `main.jsx:958-963` `NavButton` 组件 | 仅被 `Header` 的 `desktop-nav` 使用 | 随 1.1 一并删除（p2 职责）；R2 只做残留检查 |
| 1.3 | A | `main.jsx:857` `<MobileNav …/>` + `main.jsx:2982-2999` `MobileNav` | 手机底部 tab 栏，第三项在 admin/login 间切换（`<nav className="mobile-nav">` 在 `2984`） | 删除组件与调用（p2 职责）；R2 确认 `.mobile-nav` CSS（`styles.css:1719-1722` 基础样式 + `1799` 起的 820px 媒体查询块）已删除 |
| 1.4 | A | `main.jsx:1741-1756` `FavoritesView` 内 `<aside className="sidebar">`（`aside` 开标签在 `1742`） | 页内第二套导航：全部收藏（`1744`）/ 最近访问（`1748`）/ 高评分（`1752`） | **整块删除**。全局侧栏已提供“我的收藏”，这三个按钮与顶栏/底部 tab 三重重复；且后两个按钮 `onClick` 缺失，是纯死按钮（见 4.1）。`.favorites-layout`（`1741`）/`.favorites-main`（`1757`）随之扁平化 |
| 1.5 | K | `main.jsx:1517-1521` `DetailView` 的 `back-button` + `breadcrumbs` | 返回目录 / 探索 › 分类 › 站点名 | 详情页不是导航入口，面包屑只提供上下文定位，与侧栏不承担同一职责，保留（不新增 topbar 导航） |
| 1.6 | K | `main.jsx:2513-2522`、`2694-2712`、`2797-2805` 等对话框头部 | 对话框自带关闭按钮 | 模态层的关闭语义，不是导航，保留 |

---

## 2. 重复 / 错位的页面主标题（每页应只有一个 `h1`）

| # | 级别 | 位置 | 证据 | 拟定改法 |
| --- | --- | --- | --- | --- |
| 2.1 | A | 探索页 `main.jsx:1082` `<h1>统一发现、筛选、收藏和打开你的 AI 站点</h1>` | 全站唯一的页面级 `h1` 却是一句 58px 的营销口号；真正的目录标题 `站点目录` 在 `main.jsx:1224` 只是 `h2` | hero 降级：`h1` → `h2`（保留文案，不改产品信息），`站点目录` 的 `h2` → `h1` 作为页面主标题 |
| 2.2 | A | 探索页 hero 与页头信息重复 | hero 段落（`main.jsx:1083-1085`）“数据来自 MySQL，按板块分组展示……普通用户可以浏览、收藏和直达；管理员登录后可以维护板块和站点” 与侧栏导航 + 管理后台页头说明 `main.jsx:2038` 表述重叠 | 段落压成一行说明（≤1 短句），只保留“按板块分组、可收藏直达”这一条 hero 独有信息；删掉“管理员可以维护板块和站点”（侧栏“管理后台”已表达） |
| 2.3 | A | 探索页 hero 尺寸 | `styles.css:242-248` `.hero-copy h1 { font-size: clamp(34px, 5vw, 58px) }`，与 `styles.css:444-448` `.results-header h1` 的 30px 打架 | hero 标题改用页面副标题尺度（约 30px 与 h1 同族，或 22px 次级），页头 `results-header` 承担唯一大标题 |
| 2.4 | A | 收藏页 | `main.jsx:1760` `<h1>我的收藏</h1>` 与页内侧栏 `main.jsx:1743` `<h2>收藏夹</h2>` 表达同一件事 | 删除 aside 后只剩一个 `h1`；说明行 `{user.email} 的常用站点列表`（`1761`）统一成一行说明，不再重复“收藏”二字 |
| 2.5 | A | 收藏页登录守卫 | `main.jsx:1729` `h1 登录后查看收藏列表`（`1729`）+ `p` 解释 favorites 表（`1730`） | 保留（守卫页，没有别的标题），说明行缩短为一句 |
| 2.6 | A | 管理后台页头 | `main.jsx:2037` `h1 管理后台` + `2038` `p 管理板块与站点，新增、编辑、删除。所有改动写入 MySQL。` | 保留唯一 `h1`，说明行压成一行 |
| 2.7 | B | 管理后台卡片内的 `h2` 与页头共存 | `BoardManager` 的 `h2 板块管理`（`main.jsx:2294` 区块）、`SubmissionsPanel` 的 `h2 投稿审核`（`main.jsx:2379` 区块）、`站点列表`、`新增/编辑站点` | 这些是区块标题，不是页面标题，保留为 `h2`；只需确保没有一处再用 `h1`（当前无） |
| 2.8 | K | `main.jsx:971` `ApiNotice` 的 `<h1>后端 API 尚未连接</h1>` | 页面被整体替换成提示卡 | 保留（唯一标题），不改 |
| 2.9 | K | `main.jsx:1806`（登录卡片）、`1875`（OAuth 回调）、`1918`/`1932`（管理守卫）、`1541`（详情页站点名）的 `h1` | 每个都是当前视图唯一标题 | 保留 |

---

## 3. 同一个指标被展示多次

| # | 级别 | 位置 | 证据 | 拟定改法 |
| --- | --- | --- | --- | --- |
| 3.1 | A | hero 指标面板 `main.jsx:1087-1105` | 4 条 `metric-row`（`1088`/`1092`/`1096`/`1100`）：收录站点 / 平均延迟 / 在线可用 / 实时检测；其中“收录站点 = `stations.length`”与目录区 `main.jsx:1225` “当前匹配 {filteredStations.length} 个站点” 是同一类计数，“在线可用”与每张 `StationCard` 的 `status-pill` 重复 | 保留 hero 面板（父 PRD 要求探索页统计只出现一处），但**不再新增**任何第二套统计条；与 2.3 一并把 hero-panel 视觉降级为页头右侧的紧凑指标组，避免与 `results-header` 并排时出现“双头” |
| 3.2 | A | 探索页 “最近访问” vs 收藏页 “最近访问” | `main.jsx:1167-1181` `recent-strip`（探索页，真实可用）；`main.jsx:1748-1750` 收藏页 aside 的 `最近访问 <span>{recentStations.length}</span>`（死按钮） | 删除收藏页那份（1.4），保留探索页的 `recent-strip` |
| 3.3 | B | 探索页榜单与目录并列 | `main.jsx:1183-1200`（热门站点）、`1202-1219`（最新收录）两块 `rank-section`，与 `站点目录`（`1222`）里 `board-section` 的卡片重复渲染同一批站点 | 不删除功能；保持两块榜单为次级视觉（`rank-section` 已在 `styles.css:1937-1949` 与卡片区分），确保榜单标题层级低于页面 `h1`（当前无层级冲突时置 `K`） |
| 3.4 | K | `StationCard` 内 `Metric label="延迟"` 与 `DetailView` 的 `平均延迟` | 不同页面，各自只有一处 | 保留 |
| 3.5 | K | `CompareDialog` 的指标表（`main.jsx:2689-2699`）与详情页 | 对比弹窗是同屏并排比较，属于另一用途 | 保留 |
| 3.6 | K | `main.jsx:2108-2117` 管理后台 `probe-strip`（实时探测 / 最近检测） | 管理页没有 hero 指标面板，不构成重复 | 保留；但见 5.3，与页头动作区相邻时需保证不出现两条边框堆叠 |
| 3.7 | A | 计数徽标重复 | “我的收藏”数量同时出现在：顶栏 `nav-count`（`main.jsx:920`）、`MobileNav`（`main.jsx:2992`）、收藏页 aside（`main.jsx:1746`） | 只留全局侧栏（p2 实现）一处；其余两处随 1.1/1.3/1.4 一并删除 |

---

## 4. 无行为的按钮（死交互）

| # | 级别 | 位置 | 证据 | 拟定改法 |
| --- | --- | --- | --- | --- |
| 4.1 | A | `main.jsx:1744-1755` | `sidebar-item` 三项（`1744`/`1748`/`1752`）：`全部收藏` 渲染 `active` 但无 `onClick`；`最近访问`、`高评分` 均无 `onClick` | 随 1.4 整体删除。若后续想要分组，必须做成真实可用的 chip/tab（父 PRD 要求），本任务不新增 |
| 4.2 | A | `main.jsx:1232-1235` `view-tools` | `<div className="view-tools"><ListFilter/><span>按综合评分排序</span></div>` —— 看起来像下拉/切换，实际是静态 `div`，排序逻辑并不存在 | 改成纯文本说明（去掉 `ListFilter` 图标与边框盒），或直接删除。推荐：删除 `view-tools`，保留 `results-actions` 里“投稿收录”（`1228`）唯一按钮 |
| 4.3 | A | `main.jsx:2239-2241` `drag-handle` | `<button className="drag-handle" type="button" aria-label="拖拽排序">` 无 `onClick`；拖拽实际由父级 `admin-row` 的 `draggable` 承担。按钮可聚焦但点击无响应 | 改为非按钮装饰元素（`<span aria-hidden="true">`），保留父节点 `draggable` 行为不变（不削弱拖拽排序功能） |
| 4.4 | K | `main.jsx:1222-1236` `results-header` 的 `h2/p` | 非交互 | — |
| 4.5 | K | `main.jsx:2989-2998` `MobileNav` 第三项在非 admin 时跳 `login` | 有行为，但整个组件随 1.3 删除 | — |

---

## 5. 页头结构不一致

| # | 级别 | 位置 | 现状 | 拟定改法（统一范式：`h1` + 一行说明 + 右侧操作区`，容器复用 `.results-header`） |
| --- | --- | --- | --- | --- |
| 5.1 | A | 探索 | `hero-section`（`main.jsx:1076`：h1 + 段落 + hero-panel，`hero-panel` 在 `1087`）无右侧操作区；操作（投稿收录）在 `results-header`（`1222`）里 | hero 降级为页头：左 `h1 站点目录` + 一行说明，右侧 `hero-panel` 压成紧凑统计；“投稿收录”留在页头操作区 |
| 5.2 | A | 收藏 | `favorites-layout`（`1741`）两列；页头在右列 `results-header`（`1758`）内（h1 + email + “继续探索”） | 删 aside → 单列；页头沿用同一页头范式（h1 + 一行说明 + `继续探索`），容器类名改为中性名（如 `page-header`）以免和“搜索结果”语义混淆 |
| 5.3 | A | 管理后台 | `results-header`（`2034`）+ `admin-header-actions`（`2040`）：7 个次级按钮 + 1 个 `新增站点`（见附录清单）；主操作排在最后且与次按钮同样式；`新增站点` 按钮（`2086-2089`）内部缩进比同级少 2 空格 | 页头操作区分组：主操作 `新增站点` 改 `primary-button` 并置于该区首位；`导入配置`/`导出 JSON`/`导出 SQL`/`全量加密导出`/`恢复加密备份` 收进次级组（`.admin-header-actions` 内加一层 `.admin-header-secondary`，或折叠为“备份与导入”下拉）；`立即检测延迟` 归入次级组。**功能一个都不能少**，只调顺序与视觉层级 |
| 5.4 | A | 详情 | `back-button`（`1517` 区块）→ `detail-hero`（左 h1 + 右 `launch-panel` 竖排按钮） | 结构已是“标题 + 右侧操作区”，保留；只确认返回入口不重复渲染（当前唯一） |
| 5.5 | B | 登录 | `login-page` 居中卡，`close-login` 绝对定位；`h1 欢迎回来`（`1806`）与 `brand-mark` 并排 | 登录页按 design.md 走 public 布局（无侧栏），页头由顶部 brand 承担；卡片内 `h1` 保留。仅需确认 p2 改动后登录页不出现两处品牌字（顶栏 `brand-text` + 卡片 `login-brand`） |
| 5.6 | A | 样式类名语义 | `.results-header` 同时用于“站点目录标题”（`1222`）、收藏页头（`1758`）、管理页头（`2035`）；定义在 `styles.css:436-453`，媒体查询在 `1784` | 抽出中性页头类（`page-header`）供三页共用，`.results-header` 仅保留探索页；两套类共享同一规则避免漂移 |

---

## 6. 重复说明文案（同义反复）

| # | 级别 | 位置 | 文案 | 拟定改法 |
| --- | --- | --- | --- | --- |
| 6.1 | A | `main.jsx:1083-1085` hero 段落 | “按板块分组展示：中转站、官方入口等互不混杂” 与每个 `board-section-header` 的 `board.description`（`1320` 区块）+ 板块 chip（`1132-1151`）重复 | hero 说明压成一句，不再枚举板块名 |
| 6.2 | A | `main.jsx:1100-1103` hero-panel 第 4 行“实时检测：已启用/等待中” | 与管理页 `probe-strip`（`main.jsx:2108-2117`）的“最近检测/后端启动后会定时检测”重复表达同一件事 | 保留 hero（探索页唯一处），措辞改为单一状态值，去掉“已启用/等待中”这类第二套状态语 |
| 6.3 | K | `main.jsx:1915-1926`（未登录管理员守卫）/ `1928-1943`（非 admin 守卫） | 两段文案不同场景 | 保留 |
| 6.4 | K | `main.jsx:2379-2393` `SubmissionsPanel` 空态 | 与 `EmptyState` 组件（`2970-2979`）风格不同但语义单一 | 保留（不扩大到组件替换，避免超出本任务范围） |

---

## 7. R1 死样式清单（父 PRD 指定，R2 确认无引用后删除）

引用计数用 `Select-String main.jsx` 统计（审计时）：

| 类名 | main.jsx 引用 | styles.css 定义行 | 结论 |
| --- | --- | --- | --- |
| `.topbar` | 1（`main.jsx:910`） | 105–113 | p2 改壳后无引用 → R2 删除 |
| `.topbar-inner` | 1（`main.jsx:911`） | 114–123 | 同上 |
| `.desktop-nav` | 1（`main.jsx:915`） | 160–172 | 同上 |
| `.nav-link` | 1（`main.jsx:960`，`NavButton` 内） | 124–135、173–190 | 同上（含 `:hover`/`.active`） |
| `.nav-count` | 1（`main.jsx:920`） | 191–200 | 同上 |
| `.user-pill` | 1（`main.jsx:939`） | 126–134、205–220、1323–1330 | 同上（含 `small` 规则） |
| `.mobile-nav` | 1（`main.jsx:2984`，调用在 `857`） | 1719–1722（基础）+ 1799 起的 820px 内块 | 同上 |
| `.site-footer` | 1（`main.jsx:3004`，调用在 `856`） | 1702–1718 | 同上 |
| `.sidebar` | 1（`main.jsx:1742`） | 274（共享 border 组）、1099–1106、1799–1801（`position: static`） | 删 aside 后无引用 → R2 删除，注意从 `269-282` 的**选择器列表**里只删 `.sidebar` 一项 |
| `.sidebar-item` | 3（`main.jsx:1744/1748/1752`） | 1115–1137 | 同上（含 `.active`、`span`） |
| `.sidebar h2` | 1（`main.jsx:1743`） | 1107–1114 | 同上 |
| `.favorites-layout` | 1（`main.jsx:1741`） | 1093–1097、1764（`grid-template-columns: 1fr` 媒体查询） | 单列化后无引用 → R2 删除 |
| `.favorites-main` | 1（`main.jsx:1757`） | **样式文件中无定义**（已核对：`Select-String` 计数 0） | 已是死类名/死包装，R2 直接删除该 `div` |
| `.view-tools` | 1（`main.jsx:1232`） | 261（共享 inline-flex 组）、455–463 | 随 4.2 删除；注意从 `258-267` 的选择器列表里只删 `.view-tools` 一项 |
| `.results-header` | 3（`main.jsx:1222`、`1758`、`2035`） | 436–453、1784（媒体查询） | 改名/拆分时同步更新，勿留孤儿 |

> 行号校准说明：本表与正文均在基线 commit `c259b3a` 下核对。若 p2/p3 已提交，行号会整体偏移，以选择器/组件名搜索定位为准，不按数字直接改。

> 注意共享选择器组（`styles.css:124-134`、`160-168`、`258-267`、`269-282`）：删除时只摘掉目标选择器，不能整块删，否则会带走 `.brand-button`、`.header-actions`、`.card-actions`、`.hero-panel`、`.control-panel` 等仍在用的规则。

---

## 8. 父 PRD 第 6 条功能回归清单（R2 改动后逐项自查）

| 功能 | 入口位置 | R2 是否触碰 |
| --- | --- | --- |
| 探索：板块分组 | `ExploreView` 的 `boardGroups`（`main.jsx:1022-1042`） | 仅页头/hero 调整，分组逻辑不动 |
| 板块筛选 chip | `main.jsx:1119-1138` | 不动 |
| 分类 chip / 标签云 / 清空 | `main.jsx:1139-1164` | 不动 |
| 搜索 + `/` 快捷键 | `main.jsx:1097-1111`（keydown）、`1130-1138`（search-box） | 不动 |
| 最近访问 | `main.jsx:1167-1181` | 不动（只删收藏页的重复份） |
| 热门 / 最新榜单 | `main.jsx:1183-1219` | 不动 |
| 对比托盘 / 对比弹窗 | `main.jsx:860-875`、`2652-2757` | 不动 |
| 投稿收录弹窗 | `main.jsx:876-884`、`2759-2883` | 按钮随页头调整位置，行为不变 |
| 详情：评论/投票/收藏/分享/对比/延迟刷新 | `main.jsx:1507-1664`、`2531-2651` | 不动 |
| 收藏 | `main.jsx:1723-1780` | 删 aside，卡片网格不变 |
| 登录/注册/OAuth | `main.jsx:1789-1880` | 不动 |
| 管理：板块/站点/拖拽/审核/备份 | `main.jsx:1893-2247`、`2263-2530` | 只动页头按钮分组与 `drag-handle` 标签语义，其余不动 |
| toast / 主题切换 / hash 路由 | `main.jsx:896`、`116-140` 等，hash 路由逻辑 | 不动 |

---

## 附录：管理后台页头按钮清单（供 5.3 分组，功能必须全保留）

| # | 当前行 | 文案 | `disabled` 条件 | 建议层级 |
| --- | --- | --- | --- | --- |
| 1 | `2052-2060` | 导入配置 | `importing` | 次级 |
| 2 | `2061-2064` | 导出 JSON | `exporting` | 次级 |
| 3 | `2065-2068` | 导出 SQL | `exporting` | 次级 |
| 4 | `2069-2075` | 全量加密导出 | — | 次级 |
| 5 | `2076-2082` | 恢复加密备份 | — | 次级 |
| 6 | `2083-2085` | 立即检测延迟 | `statusRefreshing` | 次级 |
| 7 | `2086-2089` | 新增站点 | — | **主操作（`primary-button`，置首）** |

两个隐藏 `<input type="file">`（`2041-2047` 的 `backupInputRef`、`2048-2054` 的 `encryptedBackupInputRef`，均 `className="visually-hidden"`）必须保留，`backupInputRef` / `encryptedBackupInputRef` 的 `click()` 依赖不变。详见 `main.jsx:2040-2090`。

---

## 9. 与 p2/p3 的文件边界

- p2 拥有 `Header`/`MobileNav`/`Footer`/shell 组件与新建 `web/src/shell.css`；p3 拥有 `web/src/styles.css` 的圆角 token。**R2 开始前必须确认两者均已 commit**，否则 R2 会与其冲突。
- R2 只做：删 aside（1.4）、页头统一（2.x、5.x）、死按钮（4.2/4.3）、死样式清理（第 7 节）、文案压缩（第 6 节）。不新增组件库、不改颜色、不改 API。
- 若 p2 已顺手删掉某个死样式（例如 `.site-footer`），第 7 节按“确认无引用即可跳过”处理，不重复删。

---

## 10. R2 实施结果（每条均已有结论）

前置：`a20c6a0`（p2 shell）、`7d4af61`（p3 radius）已提交，`shell.css` 新增。p2 已删除 `Header` 内的 `desktop-nav`、`MobileNav`、`Footer`、`NavButton` 组件与调用。

| 审计条目 | 状态 | 落地方式 |
| --- | --- | --- |
| 1.1 `desktop-nav` | 已完成（p2 执行，R2 核实） | `main.jsx` 中 `desktop-nav` / `NavButton` 引用计数为 0；`styles.css` 对应规则已随本次清理删除 |
| 1.2 `NavButton` | 已完成（p2 执行，R2 核实） | 组件不存在，无残留引用 |
| 1.3 `MobileNav` / `.mobile-nav` | 已完成 | 组件与调用由 p2 删除；`.mobile-nav` 的 1719 基础块与 820px 内的三块规则已在本次从 `styles.css` 删除 |
| 1.4 收藏页 `aside.sidebar` | 已完成 | 整块删除；“全部收藏/最近访问/高评分”三个死按钮一并消失；`FavoritesView` 改为 `<>` + 单个 `.page-header` + 卡片网格 |
| 1.5 详情页面包屑 | 保留 | 理由见原表：非导航入口，提供上下文定位 |
| 1.6 对话框关闭按钮 | 保留 | 模态语义 |
| 2.1 探索页主标题 | 已完成 | hero `h1`（营销口号）整体移除；页头改为 `h1 探索站点`；原 `站点目录` 降为 `h2`（`.page-header-sub`），形成「页标题 → 目录标题」两级 |
| 2.2 hero 说明重复 | 已完成 | 三行长段落压成一行：「按板块分组收录的 AI 站点，可直接打开、收藏、对比或投稿。」；删除「管理员登录后可以维护板块和站点」 |
| 2.3 hero 尺寸冲突 | 已完成 | `.hero-copy h1/.hero-copy p` 规则删除；全站标题统一走 `.page-header h1/h2 { font-size: 30px }`；560px 下 26px |
| 2.4 收藏页双标题 | 已完成 | `h2 收藏夹` 随 aside 删除；说明行改为「共 N 个站点 · email」，不再重复“收藏” |
| 2.5 收藏登录守卫 | 已完成 | 说明行缩短为「收藏保存在 MySQL 的 favorites 表中，跟随账号同步。」 |
| 2.6 管理页头 | 已完成 | `h1 管理后台` + 一行说明「管理板块与站点，所有改动写入 MySQL。」 |
| 2.7 管理页区块 h2 | 保留 | 区块标题不是页面标题，层级正确 |
| 2.8 `ApiNotice` h1 | 保留 | 守卫页唯一标题 |
| 2.9 其余 h1 | 保留 | 每个视图唯一（已用 `<h1>` 全量检索核对，共 10 处，分布在互斥视图里） |
| 3.1 hero 统计 | 已完成 | `hero-panel` 不再与页标题争夺主视觉，改为页头右侧紧凑指标组（`.page-header` flex，`align-items: flex-end`）；未新增第二套统计 |
| 3.2 两份“最近访问” | 已完成 | 收藏页那份随 aside 删除；探索页 `recent-strip` 保留 |
| 3.3 榜单与目录 | 保留 | 两块 `rank-section` 功能不变，视觉仍是次级 |
| 3.4 / 3.5 / 3.6 | 保留 | 理由见原表 |
| 3.7 收藏计数三处 | 已完成 | 顶栏 `nav-count`、`MobileNav`、收藏页 aside 三处全部消失；仅剩侧栏 `.sidebar-nav-count` 一处 |
| 4.1 aside 死按钮 | 已完成 | 随 1.4 删除 |
| 4.2 `view-tools` 假排序 | 已完成 | `<div className="view-tools">…按综合评分排序</div>` 删除；`.view-tools` 与其在共享 `inline-flex` 组中的条目一并删除；`ListFilter` 图标 import 同步移除 |
| 4.3 `drag-handle` 假按钮 | 已完成 | `<button type="button" aria-label="拖拽排序">` → `<span aria-hidden="true" title="拖拽排序">`；父级 `admin-row` 的 `draggable` / `onDragStart` / `onDrop` 完全未动，拖拽排序行为不变 |
| 4.4 / 4.5 | 保留 | 同原表 |
| 5.1 探索页头 | 已完成 | 统一为「h1 + 一行说明 + 右侧统计区」；「投稿收录」保留在 `站点目录` 子页头操作区 |
| 5.2 收藏页头 | 已完成 | 单列 `page-header`，「继续探索」为右侧操作 |
| 5.3 管理页头按钮 | 已完成 | 主操作 `新增站点` 改 `primary-button` 并置于首位；其余 6 个（导入配置、导出 JSON、导出 SQL、全量加密导出、恢复加密备份、立即检测延迟）包进 `.admin-header-secondary`（`role="group" aria-label="备份与检测"`）。**8 个操作全部保留，`disabled` 条件与两个隐藏 file input 的 ref 依赖未变**；顺带修掉原 `新增站点` 按钮的缩进错位 |
| 5.4 详情页头 | 保留 | 已是「标题 + 右侧操作区」 |
| 5.5 登录页 | 保留 | 卡片内 h1 与品牌字不重复渲染：顶栏 `app-brand-text` 在 ≤800px 隐藏，登录页卡片自带 `brand-mark`，二者不同时以大字号出现，不影响可读性 |
| 5.6 `.results-header` 一名三用 | 已完成 | 新增中性类 `.page-header` / `.page-header-copy` / `.page-header-sub`；原 `.results-header` 规则整块删除，三个页面统一改用 `.page-header`；`.results-actions` 保留为右侧操作容器 |
| 6.1 / 6.2 重复文案 | 已完成 | 见 2.2；hero-panel 的「实时检测」保留为单一状态值，未新增第二套状态语 |
| 6.3 / 6.4 | 保留 | 同原表 |

### 第 7 节死样式清理结果

已从 `styles.css` 删除（均先核实 `main.jsx` 引用为 0）：`.topbar`、`.topbar-inner`、`.desktop-nav`（含 820px 内的 `display:none`）、`.nav-link`（含 `:hover` / `.active`）、`.nav-count`、`.user-pill`（含 `small` 与 820px 内规则）、`.mobile-nav`（含 820px 内的三块）、`.site-footer`（含 `span` / `p` 与 820px 内的宽度规则）、`.sidebar`、`.sidebar h2`、`.sidebar-item`（含 `.active` / `span`）、`.favorites-layout`（含 820px 内的单列规则）、`.view-tools`、`.results-header`、以及从未有定义的 `.favorites-main` 包装 `div` 本身。

共享选择器组均只摘单项、保留其它成员：

- `.brand-button, .nav-link, .icon-button, .user-pill, .text-button, .back-button, .close-login` → 去掉 `.nav-link`、`.user-pill`
- `.desktop-nav, .header-actions, .card-actions, .detail-title-row, .form-row` → 去掉 `.desktop-nav`
- `.user-pill, .icon-button`（border/radius 组）拆成独立的 `.icon-button` 规则，`.user-pill` 删除
- `.eyebrow, .filter-label, .section-title.inline, .view-tools` → 去掉 `.eyebrow`、`.view-tools`
- `.hero-panel, .control-panel, …, .sidebar, …` → 去掉 `.sidebar`

保留说明：`--topbar-bg` 颜色 token 仍被 `shell.css` 的 `.app-header` 使用，**未动**（第 6 条要求不改色值）。

### 回归自查

- `npm run build` 通过（`vite build`，1575 modules，无警告级错误）。
- `git diff` 中 `:root` / `[data-theme="dark"]` 的颜色 token 行无任何变化（已用正则过滤核对）。
- 父 PRD 第 6 条功能逐项在源码中仍存在：板块分组、板块/分类/标签筛选、搜索与 `/`、最近访问、热门/最新榜单、详情页评论/投票/收藏/分享/对比/延迟刷新、收藏、登录/OAuth、管理页板块与站点 CRUD、拖拽排序（`draggable` + `moveStation`）、投稿审核、JSON/SQL/加密备份导入导出（8 个操作全在）、对比托盘与对比弹窗、toast、主题切换、hash 路由。
- 每页唯一 `h1`（10 处 `h1` 分布在互斥视图）；无重复导航（导航仅侧栏/抽屉一处）。
