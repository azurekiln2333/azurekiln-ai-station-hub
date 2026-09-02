# AzureKiln AI Hub

AI 导航站，基于提供的 NexusAI UI demo 重构为前后端分离项目。站点按板块组织：内置「中转站」和「官方入口」两个板块，管理员可以在后台新增自定义板块（AI 工具、学习资源等）持续扩展。

## 目录结构

- `web/`：React + Vite 前端，包含探索页、详情页、登录页、收藏页和管理后台
- `server/`：Express + MySQL 后端，包含登录鉴权、板块 API、站点 API、收藏 API、管理员 API 和数据库初始化脚本
- `server/seed-data/`：初始化 MySQL 时使用的板块和站点种子数据
- `cognitive_nexus/`、`*_nexusai/`：原始 UI demo 和设计参考

## 功能

- 站点按板块组织，探索页提供板块切换、搜索、分类筛选和多标签筛选
- 内置「中转站」板块：API 端点、CDK/签到、模型兼容、安全能力和价格信息
- 内置「官方入口」板块：z.ai 等模型官网直达入口，可自行扩展更多板块
- 站点卡片收藏、详情页、性能概览、点击直达
- 点击直达外部站点或文档，点击量自动统计
- MySQL 用户登录、JWT 鉴权、OAuth 登录、收藏列表
- 管理员后台：站点增删改查、拖拽排序、板块增删改（带站点数校验）
- 管理员可将站点与板块配置导出为版本化 JSON 或可执行 SQL，并通过事务安全地合并导入 JSON 备份
- 支持使用 scrypt + AES-256-GCM 全量加密导出和恢复板块、站点、用户账号记录与收藏关系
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

生产构建：

```bash
npm run build
```

## 数据库

`npm run db:seed` 会创建：

- `users`：用户和管理员账号
- `boards`：站点板块（中转站、官方入口，可后台扩展）
- `stations`：站点目录数据，通过 `board_slug` 归属板块
- `favorites`：用户收藏关系

SQL schema 在 `server/schema.sql`，后端 API 在 `server/server.js`。
