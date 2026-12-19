# UI refresh 回归清单与验证方案（R1 准备 / R3 已执行）

父任务：`.trellis/tasks/10-18-newapi-ui-refresh/`（prd.md 第 6 条 = 本清单来源）
基线 commit：`2789176`（R1 前）。R3 用 `git diff 2789176..HEAD -- web/` 做全量对比。

**R3 执行结论见第 5 节。** 本文件前 4 节为 R1 的只读调研，未改任何代码。

---

## 0. 环境结论（R1 实测）

| 项 | 结论 |
| --- | --- |
| Node/npm 工作区 | 根 `package.json` 定义 `web` + `server` 两个 workspace，`npm run build` = `vite build -w web` |
| 前端 dev | `npm run dev:web` → Vite `--host 0.0.0.0`，端口 **5173**；无 `vite.config.js`，只有 `web/package.json` |
| API 基址 | `web/src/api.js`：`import.meta.env.VITE_API_BASE \|\| "http://localhost:13569"`；`web/.env.production` 把 `VITE_API_BASE` 指向 `https://aihub.azurekiln.cn` |
| 本地后端 | `.env` 存在，键名：`PORT=13569`、`CLIENT_ORIGIN=http://localhost:5173`、`JWT_SECRET`、`MYSQL_HOST/PORT/USER/PASSWORD/DATABASE`、`OAUTH_*`、`ADMIN_EMAIL/ADMIN_PASSWORD/DEMO_EMAIL/DEMO_PASSWORD`（未输出值） |
| MySQL 可用性 | **不可用**：3306 无监听；`mysql`/`mysqld` 不在 PATH 也不在常见安装路径；无 mysql/maria/docker 进程与服务 ⇒ 本地 `npm run dev:server` 起不来 |
| 远程 API | **可用**：`GET https://aihub.azurekiln.cn/api/stations` → `200`，且带 `Origin: http://localhost:5173` 时回 `Access-Control-Allow-Origin: http://localhost:5173`（CORS 放行） |
| 浏览器 | Edge `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`、Chrome `C:\Program Files\Google\Chrome\Application\chrome.exe` 均存在 |
| 现状圆角 token | `styles.css` 第 21-26 行已有 `--radius / -xs / -sm / -md / -lg / -full`（R1 时点已出现，说明 p3 在写；R3 需按 design.md 表核值：8/4/6/8/12/999px） |

---

## 1. 截图 / 验证方案（不新增依赖）

### 1.1 数据来源（二选一，优先 A）

- **A. 远程只读 API（推荐，R1 已确认可用）**
  ```powershell
  cd E:\MyNewProjects\WebProjects\azurekiln-ai-hub
  npm run dev:web                                 # http://localhost:5173，默认打到 localhost:13569
  $env:VITE_API_BASE="https://aihub.azurekiln.cn"; npm run dev:web   # 覆盖为远程 API
  ```
  只做 GET 浏览类验证（探索、详情、收藏空态、登录页）。**任何写操作（点赞/收藏/评论/投稿/管理员 CRUD/导入导出/延迟检测）都不对远程执行**，只在本地后端可用时验证。
- **B. 本地后端**：需要 MySQL。本次 R1 环境不具备（见第 0 节），若 R3 时仍不具备，写操作类条目一律标注「代码走查 + 未运行时验证」，不得伪造通过。

### 1.2 截图命令（headless，写到 `.tmp-ui-shots/`，不提交）

```powershell
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
New-Item -ItemType Directory -Force .tmp-ui-shots | Out-Null
# 桌面 1440
& $edge --headless=new --disable-gpu --hide-scrollbars --virtual-time-budget=5000 `
  --window-size=1440,900 --screenshot=".tmp-ui-shots/desktop-light-home.png" "http://localhost:5173/#/"
# 手机 390
& $edge --headless=new --disable-gpu --hide-scrollbars --virtual-time-budget=5000 `
  --window-size=390,844 --screenshot=".tmp-ui-shots/mobile-light-home.png" "http://localhost:5173/#/"
```

- 明/暗：暗色由 `localStorage["azurekiln:theme"]` 决定，headless 用 `--user-data-dir` 持久 profile 后加一次 `--app` 交互不可靠；稳妥做法是在 URL 无法带主题时，用 headless 的 `--force-dark-mode` **不可用**（会污染颜色判定）。推荐：先用一次非 headless 会话切主题，或临时在浏览器 devtools 里执行 `localStorage.setItem("azurekiln:theme","dark")` 再截图；R3 记录实际采用的方式。
- 逐页覆盖（每页明/暗 × 桌面/手机）：`#/`、`#/board/relay`、`#/tool/<id>`、`#/favorites`（未登录态 + 登录态）、`#/login`、`#/admin`（管理员登录态；本地后端不可用时只截「请先登录」/「只有管理员可以访问」两张守卫态）。
- 每张截图检查项：无横向滚动（`document.documentElement.scrollWidth <= clientWidth`）、无元素重叠、无重复标题/重复导航/页脚/mobile tab 栏、卡片上下无多余分隔线、圆角统一（无 >12px 的非圆形圆角）。
- 可选：headless 下用 `Edge --headless=new --dump-dom` 或 `--screenshot` 后人工比对；不要为此引入 puppeteer/playwright。

### 1.3 命令级验证

```powershell
npm run build                                   # 必须通过（R1 基线已验证可用）
git diff 2789176..HEAD -- web/src/styles.css    # :root 颜色行不得变化
Select-String -Path web\src\styles.css -Pattern "border-radius"   # 只允许 var(--radius*)
```

---

## 2. 回归清单（父 PRD 第 6 条逐项）

> 图例：入口 = 从哪里进；操作 = 怎么做；预期 = 必须看到什么。
> 状态列 R3 填写：`PASS` / `FAIL(已修 commit)` / `N/A(需本地后端)`。

### 2.1 探索页（`#/`）

| # | 入口 | 操作 | 预期 | 状态 |
| --- | --- | --- | --- | --- |
| E1 | 侧栏「探索站点」/ 品牌按钮 / 直接开 `#/` | 打开 | 进入 explore；hero + 筛选区 + 板块分组渲染；URL 为 `#/`（hash 路由字符串不变） | |
| E2 | 探索页板块筛选 `.board-tabs` `.chip` | 点某个板块 chip | `hash` 变 `#/board/<slug>`，`activeBoard` 生效，列表只剩该板块；「全部」chip 回到 `#/` | |
| E3 | 探索页板块分组（`activeBoard === "全部"`） | 滚动 | 按 `boards` 顺序分组渲染；未归入启用板块的站点落进「其他」组；目录型板块用 `EntryTile`、中转型用 `StationCard`；超 limit 时显示「查看全部 N 个」按钮（目录 12 / 中转 6，有筛选时全显） | |
| E4 | 搜索框 `.search-box input` | 输入关键词 | 过滤 name/tagline/description/category/region/tags/models；结果数文案「当前匹配 N 个站点」同步 | |
| E5 | 全局键盘 `/` | 非输入态按 `/` | 焦点跳到搜索框（INPUT/TEXTAREA/SELECT 内按 `/` 不劫持）；在输入框内按 `/` 正常打字 | |
| E6 | 分类 chip 行 | 点分类 | 单一分类过滤；分类列表随当前板块变化 | |
| E7 | 标签云 | 点标签 / 点「清空」 | 多标签 AND 过滤；已选 tag 高亮；「清空」清空 `activeTags` | |
| E8 | 最近访问条 `.recent-strip` | 打开过任意详情后回首页 | 显示最近访问（最多 8 条，`azurekiln:recent`），点击进入详情 | |
| E9 | 热门站点 / 最新收录 mini 卡 | 点击 | 进入对应详情；热门按 `clickCount` 倒序 6 条，最新按 `createdAt` 倒序 6 条 | |
| E10 | 站点卡「收藏」书签按钮 | 未登录点击 | 跳 `#/login` + toast「请先登录后再收藏站点」 | |
| E11 | 站点卡「收藏」书签按钮 | 已登录点击 | 调 `POST/DELETE /api/favorites/:id`，图标态与 `favorites` 同步 | |
| E12 | 站点卡点赞徽标 `.vote-badge` | 未登录 / 已登录 | 未登录跳登录 + toast；已登录调 `POST /api/stations/:id/vote`，数字与选中态更新 | |
| E13 | 站点卡「复制 API 端点」按钮（仅 relay 板块） | 点击 | 复制 `apiEndpoint \|\| url`，toast「API 端点已复制」；剪贴板失败走「复制失败，请手动复制」 | |
| E14 | 站点卡改版后 | 点标题 / 「查看详情」 | 进 `#/tool/<id>`，并写入最近访问 | |
| E15 | 站点卡主按钮 `launchLabel` | 点击 | 新标签打开 `station.url`（`noopener,noreferrer`）+ 调 `POST /api/stations/:id/click` + 写最近访问 | |
| E16 | 详情/列表「刷新延迟」（`Zap` 小按钮） | 点击 | 调 `POST /api/stations/:id/check`，按钮 loading 禁用，toast「延迟已刷新」 | |
| E17 | 探索页「投稿收录」按钮 | 点击 | 打开 `SubmissionDialog`；提交调 `POST /api/submissions`，toast「投稿已提交，等待管理员审核」，弹窗关闭 | |
| E18 | 投稿弹窗 | 点遮罩 / 关闭按钮 / 取消 | 关闭；提交中不可关闭 | |
| E19 | 对比托盘 | 在 ≥1 个卡片加对比（详情页「加入对比」） | 底部托盘出现；chip 点击移除；「对比 N」在 <2 时禁用；「清空」清空 | |
| E20 | 对比弹窗 | 托盘点「对比 2+」 | 表格 10 行指标（状态/延迟/可用率/区域/接口形态/评分/点赞/点击量/价格/模型数）；单列移除；遮罩/关闭可关 | |
| E21 | 对比上限 | 加第 4 个 | toast「最多同时对比 3 个站点」，不加入 | |
| E22 | 顶部状态 metric 区（hero-panel） | 观察 | 收录站点/平均延迟/在线可用/实时检测四项只出现一处；「实时检测」显示 检测中 / 已启用 / 等待中 | |
| E23 | 空结果 | 搜索乱串 | `EmptyState`「没有找到匹配站点」+「清空筛选」按钮可用 | |

### 2.2 详情页（`#/tool/<id>`）

| # | 入口 | 操作 | 预期 | 状态 |
| --- | --- | --- | --- | --- |
| D1 | 任意站点卡标题 | 打开 | `document.title` = `<站点名> - AzureKiln AI Hub`；面包屑 + h1 + 描述 + 标签 | |
| D2 | 详情页「返回目录」 | 点击 | 回 `#/` | |
| D3 | 直达面板「点击直达」 | 点击 | 同 E15（新标签 + 记录点击） | |
| D4 | 「CDK/签到站」（有 `cdkUrl` 时） | 点击 | 新标签打开 `cdkUrl` | |
| D5 | 「加入收藏 / 已收藏」 | 未登录 / 已登录 | 未登录跳登录 + toast；已登录切换状态并刷新 `favorites` | |
| D6 | 「点赞支持 / 已点赞」 | 未登录 / 已登录 | 同 E12；按钮数字同步 | |
| D7 | 「分享」 | 点击 | 支持 `navigator.share` 时走系统分享；否则复制 `location.href`，toast「分享链接已复制」；用户取消（AbortError）静默 | |
| D8 | 「加入对比 / 移出对比」 | 点击 | 切换对比集合，落入对比托盘 | |
| D9 | 性能概览 | 观察 | 平均延迟（带刷新按钮）、30 天可用率/接口形态（仅 relay）、区域；**同一指标只有一套展示**（无双进度条） | |
| D10 | 性能趋势图 `.pulse-chart` | 观察 | 12 根柱子渲染，无溢出 | |
| D11 | 模型兼容面板 | 有 models/modelLinks 时 | 合并去重列表；有官网链接的行带「官网」外链 | |
| D12 | 安全与治理 / 价格与用途 / 站点信息 | 观察 | relay 显示价格+用途+文档链接；directory 显示 URL + 所属板块 + 文档链接 | |
| D13 | 用户评论面板 | 未登录 | 显示「登录后参与评论」，点击跳 `#/login` | |
| D14 | 用户评论面板 | 已登录输入并发布 | `POST /api/stations/:id/comments`，新评论插入顶部，toast「评论已发布」，输入框清空，按钮在空内容时禁用 | |
| D15 | 评论删除 | 本人或管理员点删除 | `DELETE /api/comments/:id`，列表移除，toast「评论已删除」；他人评论无删除按钮 | |
| D16 | 评论加载 | 打开详情 | 先显示「正在加载评论...」，无评论显示「还没有评论，来抢沙发。」 | |
| D17 | 同类推荐 | 有同板块同分类站点 | 显示最多 3 个 mini 卡，点击进对应详情 | |
| D18 | 延迟刷新 | 点性能概览的 `Zap` | 同 E16 | |

### 2.3 收藏页（`#/favorites`）

| # | 入口 | 操作 | 预期 | 状态 |
| --- | --- | --- | --- | --- |
| F1 | 侧栏「我的收藏」 | 未登录点击 | `FavoritesView` 登录守卫卡「登录后查看收藏列表」+「立即登录」→ `#/login` | |
| F2 | 侧栏「我的收藏」（带数量徽标） | 已登录点击 | `#/favorites`；侧栏数量 = `favorites.length`（未登录为 0） | |
| F3 | 收藏页列表 | 已登录 | 卡片网格渲染收藏站点；收藏/点赞/详情/直达/复制端点/刷新延迟行为同探索页 | |
| F4 | 空收藏 | 已登录但无收藏 | `EmptyState`「还没有收藏站点」+「去探索」 | |
| F5 | 页内导航去重（p4 范围） | 观察 | **不得**再出现与全局侧栏重复的页内 `aside.sidebar`；如改成 tab/chip，每个都必须真实可用（禁止「最近访问 / 高评分」假按钮）；同一页只有一个 h1 | |

### 2.4 登录 / 注册 / OAuth 回调

| # | 入口 | 操作 | 预期 | 状态 |
| --- | --- | --- | --- | --- |
| L1 | 顶栏「登录」按钮（未登录态右上角） | 点击 | `#/login`；登录/注册页**无侧栏**（public 布局），顶栏保留 | |
| L2 | 登录页关闭按钮 `X` | 点击 | 回 `#/` | |
| L3 | 登录提交 | 正确账号密码 | `POST /api/auth/login` → `storeSession`（`azurekiln:token` / `azurekiln:user`）；admin 进 `#/admin`，普通用户进 `#/`；toast「管理员登录成功」/「登录成功」 | |
| L4 | 登录提交 | 错误密码 | toast 显示后端 error，停留登录页 | |
| L5 | 注册模式 | 点「没有账号？注册一个」 | 出现昵称输入；提交 `POST /api/auth/register` → 直接登录并进 `#/`，toast「注册成功，欢迎加入」 | |
| L6 | 密码显示切换 | 点「显示 / 隐藏」 | `type` 在 password/text 间切换 | |
| L7 | OAuth 登录 | 点「使用 AzureKiln OAuth 登录」 | 先生成 state(24B)+verifier(64B)+`code_challenge`(S256)，写 `sessionStorage` 的 `azurekiln:oauth:state/verifier`，再 `POST /api/auth/oauth/authorize-url` 后整页跳转；失败清空 sessionStorage + toast | |
| L8 | OAuth 回调 `/oauth/callback?code=&state=` | 打开 | `view === "oauth-callback"` 显示「正在完成登录」；校验 state 后 `POST /api/auth/oauth/callback` → 存会话、`history.replaceState` 回 `/`、按 role 进 admin/explore；失败回 `#/login` + toast（含状态校验失败提示） | |
| L9 | 会话恢复 | 刷新页面 | 从 `localStorage` 恢复 user；已登录时拉 `favorites` 与 `votes` | |
| L10 | 退出登录 | 头像菜单「退出登录」 | `clearSession`，user=null，favorites 清空，回 `#/`，toast「已退出登录」 | |

### 2.5 管理后台（`#/admin`）

| # | 入口 | 操作 | 预期 | 状态 |
| --- | --- | --- | --- | --- |
| A1 | 侧栏「管理后台」（仅 admin 可见） | 未登录 / 普通用户 / 管理员 | 未登录 → 「请先登录管理员账号」+「登录」；非 admin → 「只有管理员可以访问管理页」+「返回探索」；admin → 正常渲染 | |
| A2 | 板块管理 | 填写名称/slug/描述/类型/图标提交 | `POST /api/admin/boards`（新增）或 `PUT /api/admin/boards/:slug`（已存在时 slug 禁用），toast「板块已保存」 | |
| A3 | 板块列表「编辑」 | 点击 | 表单带入该板块，「保存修改」+「取消编辑」可用 | |
| A4 | 板块删除 | 点击删除 | `window.confirm` 确认后 `DELETE /api/admin/boards/:slug`，toast「板块已删除」；默认 `relay` 按钮禁用 | |
| A5 | 站点表单 | 填写必填（名称/直达链接）提交 | `POST /api/admin/stations`（新）或 `PUT /api/admin/stations/:id`（编辑），toast「站点已保存」，表单重置 | |
| A6 | 站点表单字段 | 全字段走查 | 名称/URL/API 端点/CDK/tagline/描述/所属板块/分类/区域/状态/标签/模型/模型官网编辑/安全能力/使用场景/价格/接口形态/图标/图标 URL/强调色/按钮文案/文档/点击量/签到开关/签到额度/推荐开关全部可输入并进入 payload | |
| A7 | 模型官网编辑器 | 添加行 / 删除行 | `+ 添加模型官网` 追加空行；删除按钮移除对应行；两列 name/url 必填 | |
| A8 | 站点列表「编辑」 | 点击 | 表单带入该站点（标题变「编辑站点」） | |
| A9 | 站点删除 | 点击删除 | `DELETE /api/admin/stations/:id`，刷新站点/收藏/板块，toast「站点已删除」 | |
| A10 | 拖拽排序 | 拖动把手把 A 拖到 B | 先本地乐观排序，再 `PUT /api/admin/stations/order`，toast「站点排序已保存」；失败回滚并 `refreshStations` | |
| A11 | 投稿审核 | 有待审投稿 | 列表显示 name/url/建议板块/分类/tagline/联系方式；「通过」`POST /api/admin/submissions/:id/review {action:"approve"}`（重复链接提示「该链接已收录，投稿已标记通过」），「拒绝」`reject`；已处理显示「已收录 / 已拒绝」状态 | |
| A12 | 导出 JSON | 点「导出 JSON」 | `GET /api/admin/backup` → 下载 `azurekiln-ai-hub-backup-<ts>.json`，toast「已导出 N 个站点配置」 | |
| A13 | 导出 SQL | 点「导出 SQL」 | `GET /api/admin/backup/sql` → 下载 `azurekiln-ai-hub-stations-<ts>.sql`，toast「已导出 N 个站点的 SQL」 | |
| A14 | 全量加密导出 | 点「全量加密导出」→ 输入 ≥12 位密码两次 | 不足 12 位 toast「备份密码至少需要 12 个字符」；两次不一致 toast；成功 `POST /api/admin/backup/full-encrypted` 下载 `.akhub`，toast 带 users/stations/favorites 计数；密码显示/隐藏切换可用 | |
| A15 | 导入配置 | 点「导入配置」选 JSON | 校验 `format==="azurekiln-ai-hub-backup" && version===1 && Array.isArray(stations)`，非法报错；合法先 `window.confirm` 再 `POST /api/admin/backup/import`，toast「已导入 N 个站点配置」 | |
| A16 | 恢复加密备份 | 点「恢复加密备份」选 `.akhub` | 校验 `format==="azurekiln-ai-hub-encrypted-backup" && version===1`；输入密码后 `POST /api/admin/backup/full-encrypted/import`，成功清会话回 `#/login`，toast 带四类计数 | |
| A17 | 立即检测延迟 | 点「立即检测延迟」 | `POST /api/admin/stations/check`（manual），按钮 loading，toast「已触发实时检测，延迟和状态已更新」 | |
| A18 | 实时探测条 | 观察 | 显示「最近检测：N 分钟前」或后端未检测时的提示文案；**只出现一处**，不与其它探测条重复 | |
| A19 | 后台页头（p4 范围） | 观察 | 只有一个 h1「管理后台」+ 一行说明 + 右侧操作区；操作按钮不换行错位 | |

### 2.6 通用（toast / 主题 / 路由 / 布局）

| # | 入口 | 操作 | 预期 | 状态 |
| --- | --- | --- | --- | --- |
| C1 | toast | 触发任意提示 | 底部/顶部单条 toast，2.4s 后自动消失；连续触发只保留最新 | |
| C2 | 主题切换 | 顶栏太阳/月亮按钮 | `data-theme` 在 `light/dark` 间切换，写入 `azurekiln:theme`；刷新后保持；首次访问跟随系统 `prefers-color-scheme` | |
| C3 | 主题切换（无闪烁） | 刷新页面 | 不出现明暗闪烁（theme 在首帧前从 localStorage 读入） | |
| C4 | hash 路由 | 手动改地址栏 `#/`、`#/favorites`、`#/login`、`#/admin`、`#/tool/<id>`、`#/board/<slug>` | 均按 `syncFromHash` 正确切换；未知 hash → explore + `activeBoard="全部"`；浏览器前进/后退正常 | |
| C5 | API 不可用 | 断开后端 / 改错 `VITE_API_BASE` | 显示 `ApiNotice`「后端 API 尚未连接」+ 错误信息 + `db:seed` 提示 + 「重试连接」按钮 | |
| C6 | 加载态 | 首次加载 | 显示「正在加载站点...」`loading-card`，加载完消失 | |
| C7 | localStorage 键名 | 走查 | 仍只用 `azurekiln:token`/`azurekiln:user`/`azurekiln:theme`/`azurekiln:recent`/`azurekiln:oauth:state`/`azurekiln:oauth:verifier`；新增的侧栏折叠键必须是 `azurekiln:` 前缀（design.md 允许新增 UI 偏好键） | |
| C8 | 页面主标题 | 每页走查 | 每页只有 1 个 `h1`；不出现重复导航（顶栏 nav + 侧栏同时存在视为违规）；不出现 Footer 品牌页脚；不出现 mobile 底部 tab 栏 | |
| C9 | 卡片分隔线 | 观察列表/卡片 | 卡片外部无 `border-top/bottom`、`::before/::after` 伪元素装饰线、`hr`；卡片自身边框与列表行分隔保留 | |
| C10 | 横向滚动 | 桌面 1440 / 手机 390 | `document.documentElement.scrollWidth <= clientWidth`，无横向滚动条 | |
| C11 | 后端/权限语义 | `git diff 2789176..HEAD -- web/src/api.js server/` | 必须为空（API 路径、请求体、JWT、role 判断零改动） | |
| C12 | 无新增依赖 | `git diff 2789176..HEAD -- web/package.json package.json` | 不新增依赖（`lucide-react`/`react` 已存在） | |

### 2.7 父 PRD 新增的 shell 行为（本次引入，需正向验证）

| # | 入口 | 操作 | 预期 | 状态 |
| --- | --- | --- | --- | --- |
| S1 | 顶栏左侧侧栏开关 | 点击 | 侧栏 `expanded(220px) ↔ collapsed(56px)`，宽度过渡 `200ms`，文字淡出、图标不跳；`main` 的 `margin-left` 同步同长过渡 | |
| S2 | 侧栏折叠态 | 观察 | 图标仍对齐；每项有 `title`/`aria-label`；开关 `aria-expanded` 正确；折叠状态存 localStorage（仅 UI 偏好），刷新保持 | |
| S3 | `prefers-reduced-motion: reduce` | DevTools 模拟 | 侧栏/抽屉/过渡全部关闭（无动画） | |
| S4 | 顶栏右侧 | 登录态 | 主题按钮 + 头像菜单（首字母头像 + 用户名，窄屏仅头像）；菜单含用户名/邮箱/角色/「退出登录」；点外部或 Esc 关闭 | |
| S5 | 顶栏右侧 | 未登录 | 右上角「登录」按钮；无账号菜单 | |
| S6 | 手机 ≤800px（390 宽） | 点顶栏开关 | 侧栏变抽屉：遮罩 + 滑入；Esc / 点遮罩 / 选中路由后关闭，焦点回到开关；**无**底部 tab 栏 | |
| S7 | 登录页 `#/login` / `/oauth/callback` | 打开 | 不显示侧栏，只保留顶栏（public 布局） | |
| S8 | 侧栏内容 | 观察 | 探索站点、我的收藏（带数量）、管理后台（仅 admin）；**无**「管理工作区/管理员」身份卡片、**无**侧栏底部会话卡片 | |

---

## 3. R3 执行顺序建议

1. `git log --oneline 2789176..HEAD` 记录 p2/p3/p4 的 commit，`git diff --stat 2789176..HEAD -- web/` 看范围是否越界。
2. 静态核对：C11（api.js/server 零 diff）、C12（依赖）、父 PRD 验收 1（`border-radius` 只引用 token）、2（`:root` 颜色行无变化）。
3. `npm run build`。
4. 启动 dev（优先 `VITE_API_BASE=https://aihub.azurekiln.cn`），按 1.2 出 6+ 张截图到 `.tmp-ui-shots/`，过 S1-S8、C8-C10、E1-E10 等只读项。
5. 需写操作/本地 DB 的条目（E11-E21、D5-D8、A2-A19、L3-L8）：本地后端不可用时标 `N/A(需本地后端)` 并做代码走查，不得标 PASS。
6. 修复 → 每类问题一个 `fix(web): …` commit；最后 `docs(spec): record UI shell and radius conventions`（按 `.trellis/spec/frontend/` 现有格式，当前多为模板占位，只补本次确立的：圆角 token 阶梯、shell 结构、导航唯一）。
7. 清理 `.tmp-ui-shots/`（未跟踪，不提交）。

## 4. 风险提示（给 R3）

- `app-shell` 目前已有类名（`.app-shell` 在 main.jsx 最外层），p2 会复用/扩展它，注意别与 `styles.css` 里既有 `.app-shell` 规则冲突（R2 由 p4 清理死样式）。
- 旧死样式 `.topbar/.desktop-nav/.mobile-nav/.site-footer/.user-pill` 由 p4 在 R2 清理；R3 若发现残留 DOM 或样式需确认不是回归。
- 顶栏高度固定 56px 时，`main` 的 `padding-top` 必须足够，否则 hero 被遮挡；详情页 `window.scrollTo` 与固定头一起看是否有锚点错位。
- 抽屉打开时需锁 body 滚动，否则手机端会出现背后滚动/横向溢出（C10 重点）。

---

## 5. R3 执行结果（2026-10-18）

### 5.1 参与 commit

| commit | 说明 |
| --- | --- |
| `7d4af61` | p3 `style(web): unify border radius on 0.5rem token scale` |
| `a20c6a0` | p2 `feat(web): adopt New API style shell with collapsible sidebar and account menu` |
| `a9d6a97` | p4 `refactor(web): remove duplicated titles and navigation across views` |
| `ed0d879` | **p5 修复** `fix(web): restore focus to mobile drawer toggle and drop stale tab bar offset` |

改动范围：`web/src/main.jsx`、`web/src/shell.css`（新增）、`web/src/styles.css`。
`git diff 2789176..HEAD -- web/src/api.js server/ package.json web/package.json` **为空**（C11 / C12 通过）。

### 5.2 静态核对

| 父 PRD 验收 | 结果 | 证据 |
| --- | --- | --- |
| `border-radius` 只引用 token | PASS | `styles.css` + `shell.css` 中 `border-radius` 行**全部**含 `var(--radius`，无裸 px |
| 色值 token 未改动 | PASS | `git diff` 中 `:root` 只有 `--radius*` 变化，颜色行 0 改动 |
| 圆角阶梯符合 design.md | PASS | `--radius:0.5rem / -xs 4px / -sm 6px / -md 8px / -lg 12px / -full 999px` |
| 无 Footer / mobile tab / 侧栏身份卡片 | PASS | `main.jsx` 中已无 `Footer`/`MobileNav`/`user-pill`；DOM 探测 `footer:0`、`tabbar:0` |
| 每页一个 h1 | PASS | 各页 DOM 探测 h1 均为单条，`duplicateTitles:false`；每页 `h1InPageHeader:1` |
| 死样式已清理 | PASS | `styles.css` 中 `.topbar/.desktop-nav/.mobile-nav/.site-footer/.user-pill/.hero-section/.sidebar-item` 均 0 命中 |
| 卡片多余分隔线 | PASS | 仅 `oauth-divider::before/after`（分隔符本身）；`border-top/bottom` 只出现在 `.metric-row`/`.comment-item`（行分隔，且有 `:last-child{border-bottom:0}`）、`.compare-table th/td`、`.board-section` 顶部强调色 |
| 同一指标无双进度条 | PASS | 只有 `.pulse-chart` 一处趋势图；`metric-row` 只用于页头统计 |

### 5.3 运行验证（`npm run build` + headless Chrome CDP）

`npm run build`：**通过**（1575 modules，`✓ built`）。

首轮建了 3 次 UI：因本地 MySQL 不可用，dev 用 `VITE_API_BASE=https://aihub.azurekiln.cn`（只读）。
截图与几何探测共 19 个场景（桌面 1440 / 手机 390 × 明/暗 × 探索/详情/收藏/登录/管理/板块页/折叠态/抽屉/账号菜单）。

| 检查 | 结果 |
| --- | --- |
| 无横向滚动（所有场景 `scrollWidth === clientWidth`） | PASS |
| 无元素越界（`overflowingElements` 全空） | PASS |
| 侧栏展开 220px / 折叠 56px，`main` margin-left 同步，过渡均 `0.2s` | PASS |
| 折叠态文字 `opacity:0`+`visibility:hidden`，图标 left=17 / 宽 18 不变（不跳） | PASS |
| 折叠状态存 `azurekiln:sidebar`，刷新后保持 | PASS |
| `prefers-reduced-motion: reduce` 下过渡 = `0s` | PASS |
| 手机抽屉：滑入 left=0、240px 宽、遮罩、`aria-modal`；Esc / 遮罩 / 选路由均关闭 | PASS |
| 抽屉关闭后焦点回到可见的抽屉开关 | **修复后 PASS**（见 5.4） |
| 未登录右上角只有「登录」；登录态头像=首字母、菜单含用户名/邮箱/角色/退出登录 | PASS |
| 账号菜单点外部 / Esc 关闭，Esc 后焦点回按钮 | PASS |
| 登录页 `data-shell="public"`、无侧栏、无侧栏开关、main margin-left=0 | PASS |
| 侧栏仅 探索站点 / 我的收藏 / 管理后台，无身份卡片、无会话卡片 | PASS |
| 全部圆角落在 `4/6/8/12px`，无 >12px 非圆形 | PASS |

交互断言最终 **21/21 通过**。

### 5.4 R3 发现并修复的问题（commit `ed0d879`）

1. **抽屉关闭后焦点丢失（真实缺陷，已修）**
   现象：手机端点开关打开抽屉，按 Esc 关闭后 `document.activeElement === BODY`，焦点没有回到开关。
   根因：`sidebarToggleRef` 只绑在 `.sidebar-toggle` 上，而该按钮在 ≤800px 是 `display: none`，`focus()` 对隐藏元素无效；手机可见的是另一个 `.drawer-toggle`。
   修复：新增 `drawerToggleRef` + `focusSidebarToggle()`，取当前可见的开关（`drawerToggleRef.current || sidebarToggleRef.current`）；Esc / 遮罩 / 抽屉内选路由三处统一调用。
2. **对比托盘残留旧 tab 栏偏移（真实残留，已修）**
   现象：≤820px 时 `.compare-tray { bottom: 84px }`，而底部 tab 栏已在本次改版删除，托盘被抬高 56px。
   修复：改为 `bottom: 28px`（与 `.toast` 的 28px 对齐），并加注释说明原因。

修复后 `npm run build` 仍通过，交互断言 21/21。

### 5.5 未能运行时验证的条目（环境限制，按约定不标 PASS）

本地后端不可用（3306 无监听、无 `mysql`/`mysqld`、无 docker），以下条目只做代码走查，**均未运行时验证**：

- 探索/详情里的写操作：收藏 E11、点赞 E12、复制端点 E13（剪贴板依赖真实交互）、延迟刷新 E16、投稿 E17-E18 — **N/A(需本地后端)**
- 详情页：收藏 D5、点赞 D6、分享 D7、评论增删 D14-D15 — **N/A(需本地后端)**；D13（未登录评论区提示）与 D9/D10/D11/D12/D16/D17 为纯渲染，已随详情页截图确认
- 登录/注册/OAuth：L3-L8（提交、注册、OAuth 跳转与回调）— **N/A(需本地后端 + OAuth 服务)**；L1/L2/L9/L10 的渲染与菜单行为已验
- 管理后台写操作：A2-A17（板块/站点 CRUD、拖拽排序、投稿审核、JSON/SQL/加密备份导入导出、手动检测）— **N/A(需本地后端)**；A1 守卫态与 A18/A19 页头结构已验
- 代码走查确认：上述调用的路径、方法与 `2789176` 完全一致（`api.js` 零 diff），风险集中在 UI 层，而本次改动未触碰这些处理函数。

> 注：远程 API 的 `/api/boards` 当前返回 `{"boards":[]}`，导致首页把 57 个站点全部归入「其他」分组。
> 该行为在基线 `2789176` 就存在（`main.jsx` 中 orphans 逻辑未改），属线上数据/环境问题，**不是本次 UI 改版的回归**。

