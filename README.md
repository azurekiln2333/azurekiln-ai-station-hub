# AzureKiln AI Hub

AI 导航站，基于提供的 NexusAI UI demo 重构为前后端分离项目。站点按板块组织：内置「中转站」和「官方入口」两个板块，管理员可以在后台新增自定义板块（AI 工具、学习资源等）持续扩展。

## 目录结构

- `web/`：React + Vite 前端，包含探索页、详情页、登录页、收藏页和管理后台
- `server/`：Express + MySQL 后端，包含登录鉴权、板块 API、站点 API、收藏 API、管理员 API 和数据库初始化脚本
- `server/seed-data/`：初始化 MySQL 时使用的板块和站点种子数据
- `cognitive_nexus/`、`*_nexusai/`：原始 UI demo 和设计参考

## 功能

- 站点按板块组织，探索页提供板块切换、搜索（支持 `/` 快捷键）、分类筛选和多标签筛选
- 内置「中转站」板块：API 端点、CDK/签到、模型兼容、安全能力和价格信息
- 内置「官方入口」板块：z.ai 等模型官网直达入口，可自行扩展更多板块
- 热门站点、最新收录榜单，点击量与点赞数自动统计
- 用户账号：邮箱注册、登录、OAuth 登录
- 站点收藏、点赞、用户评论（管理员可删除任意评论）
- 站点对比：详情页加入对比，最多 3 个站点并排对比核心指标
- 用户投稿收录：任何人可提交站点，管理员审核后自动入库
- hash 路由：站点详情、板块、收藏页均可直达和分享，动态页面标题
- 分享按钮：优先 Web Share，降级为复制链接
- 深色模式：跟随系统偏好，可手动切换并记忆
- 站点卡片收藏、详情页、性能概览、点击直达
- 点击直达外部站点或文档，点击量自动统计
- MySQL 用户登录、JWT 鉴权、OAuth 登录、收藏列表
- 管理员后台：站点增删改查、拖拽排序、板块增删改（带站点数校验）、投稿审核
- 管理员可将站点与板块配置导出为版本化 JSON 或可执行 SQL，并通过事务安全地合并导入 JSON 备份
- 支持使用 scrypt + AES-256-GCM 全量加密导出和恢复板块、站点、用户账号、收藏、评论与点赞关系
- 后台定时探测站点延迟与可用状态，支持手动刷新
- 响应式桌面和移动端导航

## 运行

先准备 MySQL，然后复制环境变量文件：

```bash
npm install
copy .env.example .env
```

按需修改根目录 `.env` 里的 MySQL 连接信息，然后初始化数据库：

```bash
npm run db:seed
npm run dev
```

也可以单独启动：

```bash
npm run dev:web
npm run dev:server
```

默认账号：

- 管理员：`admin@azurekiln.ai` / `admin123456`
- 普通用户：`demo@azurekiln.ai` / `demo123456`

开发时会启动两个服务：前端 Vite `5173`，后端 Express `13569`（由 `.env` 的 `PORT` 决定）。

生产构建：

```bash
npm run build
```

构建产物输出到 `web/dist`。后端启动时如果检测到 `web/dist/index.html`，会同时托管前端页面，并把前端路由（如 `/oauth/callback`）回退到 `index.html`，所以生产环境只需要运行一个 Node 进程：

```bash
npm start
```

## 部署（宝塔）

1. 安装 Nginx、MySQL、Node.js（20 或 22）
2. 修改 `web/.env.production` 中的 `VITE_API_BASE` 为线上域名，执行 `npm run build`
3. 上传项目到服务器（不含 `node_modules`、本地 `.env`），在项目根目录执行 `npm install`
4. 在宝塔创建数据库，在项目根目录新建 `.env`，至少修改：
   - `PORT=13569`
   - `CLIENT_ORIGIN`、`OAUTH_REDIRECT_URI` 改为线上域名
   - `JWT_SECRET` 改为随机长字符串
   - `MYSQL_*` 改为宝塔中的数据库信息
   - `ADMIN_PASSWORD` 改为强密码
5. 首次部署执行一次 `npm run db:seed`。之后不要重复执行，它会用种子数据覆盖同 ID 站点并重置默认账号密码
6. 网站 → Node 项目 → 添加：项目目录选项目根目录，启动选项选 `start`，端口 `13569`
7. 在 Node 项目里开启「外网映射」并绑定域名，然后在 SSL 里申请证书
8. 访问 `https://你的域名/api/health` 检查接口是否正常

后台导入备份的请求体最大 5MB。如果导入时报 413，在 Node 项目的「配置文件」里加上 `client_max_body_size 10m;`。

宝塔防火墙和云服务器安全组不要放行 `13569`，外部访问统一经过 Nginx 的 80/443 端口。

更新时：本地重新 `npm run build` 并替换服务器上的 `web/dist`，同步 `server/` 等代码后在 Node 项目中重启。如果种子数据有新增站点或板块，按下方「升级已有数据库」同步。

## 数据库

`npm run db:seed` 会创建：

- `users`：用户和管理员账号
- `boards`：站点板块（中转站、官方入口，可后台扩展）
- `stations`：站点目录数据，通过 `board_slug` 归属板块
- `favorites`：用户收藏关系
- `comments`、`votes`、`submissions`：评论、点赞和用户投稿（后端启动时也会自动创建）

SQL schema 在 `server/schema.sql`，后端 API 在 `server/server.js`。

## 升级已有数据库

已有线上数据时不要用 `db:seed`，它会覆盖同 ID 站点的内容和点击量，并重置默认账号密码。改用 `db:sync`，它只新增缺失的板块和站点，不修改已有站点、点击量、收藏和用户：

1. 在宝塔「数据库」里先备份一次，或在后台导出全量加密备份
2. 用新代码启动一次后端，自动补齐新增的表和列
3. 预览将要写入的内容（不改数据）：

   ```bash
   npm run db:sync
   ```

4. 确认无误后写入（在一个事务里执行，失败会整体回滚）：

   ```bash
   npm run db:sync:apply
   ```

预览结果里的几类情况：

- 同网址已存在：库里已有相同网址、但 id 不同的站点（通常是后台手动加的），不会重复插入
- 板块归属与种子不一致：比如 Z.ai 等官方站点在旧库里还挂在「中转站」下。可以在后台编辑站点改板块，也可以执行 `node server/sync-seed.js --apply --fix-boards`，把这些种子站点统一改成种子定义的板块
- 库里有、种子里没有：后台手动添加的站点，脚本不动，需要时在后台确认它们的板块
