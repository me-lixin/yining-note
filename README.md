# 肄宁笔记

输入网址就能用的在线笔记。日常记录、长文、代码块和截图粘贴是重点；桌面三栏写作，手机单栏可用。

---


## 功能概览

- **三栏布局**：文件夹 / 笔记列表 / 编辑区；可收起侧栏专注写作
- **所见即所得**：Milkdown 编辑器，支持标题、列表、表格、代码块、图片等
- **文件夹**：最多两级；支持新建、重命名、移动（超深自动拍平）
- **自动保存**：带版本号；冲突时生成冲突副本
- **历史版本**：查看与恢复到某一版
- **回收站**：软删除，可恢复 / 彻底删除
- **搜索**：`⌘K` / `Ctrl+K` 快速搜标题与正文
- **只读分享**：生成链接，实时同步最新正文；可关闭；进回收站后失效
- **主题与书写样式**：纸墨 / 石墨 / 青瓷；默认与 GitHub 风格正文

---

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | Vue 3、Vite、Pinia、Vue Router、Milkdown Crepe、Tailwind 4 |
| 后端 | FastAPI、SQLAlchemy、Alembic、SQLite（WAL）、uvicorn |
| 部署 | Nginx 静态资源 + systemd 托管 uvicorn（亦可 Docker Compose） |

---

## 目录结构

```
yining-note/
├── web/           # 前端 SPA
├── server/        # FastAPI 后端
├── deploy/        # 部署相关（Compose / 备份脚本等）
├── scripts/       # 迁移等工具脚本
├── docs/          # 设计与计划文档；screenshots/ 放截图
└── DEVELOPMENT.md # 本地开发更细的说明
```

---

## 本地开发

需要：Node（`pnpm`）、Python ≥ 3.12（`uv`）。

```bash
# 终端 1 — 后端
cd server
uv sync
mkdir -p data
uv run alembic upgrade head
uv run uvicorn app.main:app --port 8000 --reload

# 终端 2 — 前端
cd web
pnpm install
pnpm dev --host 127.0.0.1 --port 5173
```

浏览器打开：http://47.93.86.248:26118/

### 试用账号

| 角色 | 用户名 | 密码 |
|------|--------|------|
| 游客 | `guest` | `guest123` |

更多检查命令见 [DEVELOPMENT.md](./DEVELOPMENT.md)。

---

## 生产部署（摘要）

1. 本机构建前端：`cd web && pnpm exec vite build`
2. 将 `web/dist` 同步到服务器静态目录（如 `/home/www/yining-note/dist`）
3. 同步 `server/` 代码后：`uv sync` → `alembic upgrade head` → `systemctl restart yining-note`

仅改前端时，更新 `dist` 即可，不必重启 API。

---

## 远程仓库

当前默认 remote 可为 Cursor Origin；也可另加 GitHub remote 并行推送。

```bash
git remote -v
```

---

## 许可

个人 / 私有项目，未单独声明开源协议。
