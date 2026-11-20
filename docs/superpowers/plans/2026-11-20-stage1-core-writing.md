# 阶段 1：核心写作 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 搭起可部署的正式工程，作者能登录后写一篇带代码块和截图的笔记，自动保存带版本号；遇 409 时提示重新加载（冲突副本留到阶段 2）。

**Architecture:** `server/` 为 FastAPI 单进程 + SQLite（WAL）；`web/` 为 Vue 3 SPA；`deploy/` 为 Caddy + Docker Compose。前端编辑器用 Milkdown Crepe（按设计文档 4.3 结论配置）。保存与同步做成独立模块，本阶段只实现自动保存与 409 重载，不做 SSE、本地草稿和冲突副本。

**Tech Stack:** Vue 3.5、Vite 8、TypeScript、Pinia 4、Tailwind CSS 4、`@milkdown/crepe` 7.23、FastAPI 0.165、SQLAlchemy 2.1、Alembic 1.20、argon2-cffi、uvicorn、pytest、httpx、Vitest、pnpm、uv、Docker Compose、Caddy。

## Global Constraints

- 存储格式固定为 Markdown；编辑器内核为 Milkdown（Crepe），配置与做法以设计文档 4.3「选定方案带入正式工程的做法」为准。
- 原型代码在 `prototypes/`，只作参考，**不**把 `prototypes/editor/` 的文件拷进 `web/`；正式工程按结论重写。
- 本阶段**明确不做**：事件推送（SSE）、IndexedDB 草稿、冲突副本、回收站、历史版本、搜索、导出、旧数据迁移、备份到对象存储、窄屏打磨、PWA。
- 遇 `PUT` 返回 409：提示用户并重新加载服务器版本（不另存冲突副本）。
- 所有接口以登录用户为范围，访问他人数据返回 404；错误体为 `{code, message}`。
- 密码 Argon2id；会话令牌只存 SHA-256；Cookie：`HttpOnly`、`SameSite=Lax`，HTTPS 时加 `Secure`。
- 后端单进程运行（为阶段 2 推送预留约束）。
- 密钥与部署配置只通过环境变量，不进代码库。
- 首次部署：有域名且备案完成则 HTTPS；否则可用 IP+HTTP（Cookie 不加 `Secure`）。对象存储留给阶段 2。
- 主题：阶段 1 落地三套 CSS 变量并默认「纸墨」；布局参考 `prototypes/ui/index.html`，但实现在 `web/`。
- 提交信息：`feat: 中文说明` / `fix: 中文说明` / `docs: 中文说明` / `test: 中文说明`。
- 依赖版本以本计划写明的精确版本为准，不要擅自升级。
- 前端包安装若官方源过慢：`pnpm install --registry=https://registry.npmmirror.com`（不写进 `.npmrc`，除非作者要求）。

## 写计划时的假设（作者可否决）

1. 阶段 1 成功标准按设计文档阶段表：服务器上能登录并写一篇带代码和截图的笔记。
2. 文件夹：本阶段实现树的增删改查与笔记移动；删除文件夹时若仍有笔记则拒绝（回收站在阶段 2，本阶段不做「删文件夹连带进回收站」）。
3. 列表摘要 `excerpt`：保存时由服务端从 Markdown 抽纯文本前约 120 字。
4. 创建空笔记：`POST /api/notes` 立即创建；离开时若标题与正文皆空则 `DELETE`（服务端直接物理删除，不进回收站）。

## 文件结构

```
yining-note/
  server/
    pyproject.toml
    alembic.ini
    alembic/
    app/
      main.py                 # 应用入口
      config.py               # 环境变量
      db.py                   # 引擎与会话
      models.py               # SQLAlchemy 模型
      security.py             # 密码与令牌
      deps.py                 # 当前用户依赖
      schemas.py              # Pydantic 模型
      routers/
        auth.py
        folders.py
        notes.py
        files.py
      services/
        notes.py              # 摘要、空笔记删除等
      cli.py                  # 创建用户
    tests/
  web/
    package.json
    vite.config.ts
    index.html
    src/
      main.ts
      App.vue
      styles/
        themes.css            # 三套主题变量
      api/
        client.ts             # fetch 封装、Cookie
        auth.ts
        folders.ts
        notes.ts
        files.ts
      stores/
        auth.ts
        workspace.ts          # 文件夹、当前列表、当前笔记
      sync/
        autosave.ts           # 自动保存与 409 处理
        autosave.test.ts
      components/
        LoginView.vue
        AppShell.vue          # 三栏壳
        FolderTree.vue
        NoteList.vue
        EditorPane.vue        # 标题 + 编辑器 + 保存状态
        NoteEditor.vue        # Milkdown 封装
      lib/
        compressImage.ts
        excerpt.ts            # 仅测试用或与服务端约定一致时不用
      router.ts
  deploy/
    docker-compose.yml
    Caddyfile
    .env.example
  .gitignore                  # 补充 server/web/deploy 忽略项
```

---

### Task 1: 后端骨架、配置与数据库模型

**Files:**
- Create: `server/pyproject.toml`
- Create: `server/app/__init__.py`
- Create: `server/app/config.py`
- Create: `server/app/db.py`
- Create: `server/app/models.py`
- Create: `server/app/main.py`
- Create: `server/alembic.ini`
- Create: `server/alembic/env.py`
- Create: `server/alembic/script.py.mako`
- Create: `server/alembic/versions/001_initial.py`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: 无
- Produces: `get_settings() -> Settings`；`SessionLocal`；模型 `User`、`Session`、`Folder`、`Note`（本阶段不建 `note_versions` 表）；`app = FastAPI(...)` 可 `GET /api/health` 返回 `{"ok": true}`

- [ ] **Step 1: 更新根目录 `.gitignore`**

在现有内容后追加：

```
# stage 1
server/.venv/
server/**/__pycache__/
server/.pytest_cache/
server/data/
web/node_modules/
web/dist/
deploy/.env
.DS_Store
```

- [ ] **Step 2: 创建 `server/pyproject.toml`**

```toml
[project]
name = "yining-note-server"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = [
  "fastapi==0.165.0",
  "uvicorn[standard]==0.54.0",
  "sqlalchemy==2.1.9",
  "alembic==1.20.1",
  "argon2-cffi==25.1.0",
  "pydantic-settings==2.12.0",
  "python-multipart==0.0.20",
]

[project.optional-dependencies]
dev = [
  "pytest==9.2.0",
  "httpx==0.28.1",
]

[project.scripts]
yining = "app.cli:main"

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[tool.hatch.build.targets.wheel]
packages = ["app"]

[tool.pytest.ini_options]
testpaths = ["tests"]
asyncio_mode = "auto"
```

若 `pydantic-settings` / `python-multipart` 精确版本在 PyPI 不可用，安装时改为当时的最新兼容版本并写回本文件，在提交说明里注明。

- [ ] **Step 3: 创建配置与数据库入口**

`server/app/config.py`：

```python
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./data/app.db"
    data_dir: Path = Path("./data")
    upload_dir: Path = Path("./data/uploads")
    session_days: int = 30
    cookie_secure: bool = False
    cookie_name: str = "yn_session"
    cors_origins: list[str] = ["http://localhost:5173"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
```

`server/app/db.py`：

```python
from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def _engine():
    settings = get_settings()
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    url = settings.database_url
    engine = create_engine(url, connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):  # noqa: ANN001
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return engine


engine = _engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
```

`server/app/models.py`（字段对齐设计文档 4.4，本阶段不含 `note_versions`）：

```python
import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def new_id() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    nickname: Mapped[str] = mapped_column(String(64), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Session(Base):
    __tablename__ = "sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Folder(Base):
    __tablename__ = "folders"
    __table_args__ = (UniqueConstraint("user_id", "parent_id", "name", name="uq_folder_name"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    parent_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("folders.id", ondelete="RESTRICT"), nullable=True)
    name: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Note(Base):
    __tablename__ = "notes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    folder_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("folders.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(500), default="")
    content: Mapped[str] = mapped_column(Text, default="")
    excerpt: Mapped[str] = mapped_column(String(200), default="")
    version: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
```

- [ ] **Step 4: Alembic 初始迁移与 `main.py`**

`server/app/main.py`：

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings

app = FastAPI(title="yining-note")
settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, bool]:
    return {"ok": True}
```

配置 Alembic：`alembic.ini` 的 `script_location = alembic`，`sqlalchemy.url` 可留空并由 `env.py` 从 `get_settings().database_url` 读取。迁移 `001_initial.py` 用 `op.create_table` 建出 `users`、`sessions`、`folders`、`notes` 四张表（列与模型一致）。`env.py` 导入 `Base.metadata`。

- [ ] **Step 5: 安装依赖、跑迁移、启动探活**

```bash
cd /Users/lixin/project/yining-note/server
uv venv
uv pip install -e ".[dev]"
mkdir -p data
uv run alembic upgrade head
uv run uvicorn app.main:app --port 8000
```

另开终端：

```bash
curl -s http://127.0.0.1:8000/api/health
```

Expected: `{"ok":true}`。然后停掉 uvicorn。

- [ ] **Step 6: 提交**

```bash
cd /Users/lixin/project/yining-note
git add .gitignore server
git commit -m "feat: 后端骨架与初始数据库模型"
```

---

### Task 2: 认证（登录、退出、当前用户、创建账号、锁定）

**Files:**
- Create: `server/app/security.py`
- Create: `server/app/deps.py`
- Create: `server/app/schemas.py`
- Create: `server/app/routers/__init__.py`
- Create: `server/app/routers/auth.py`
- Create: `server/app/cli.py`
- Create: `server/tests/conftest.py`
- Create: `server/tests/test_auth.py`
- Modify: `server/app/main.py`

**Interfaces:**
- Produces:
  - `POST /api/auth/login` body `{username, password}` → 204 + Set-Cookie
  - `POST /api/auth/logout` → 204
  - `GET /api/auth/me` → `{id, username, nickname}`
  - CLI：`yining create-user <username> <password> [--nickname NAME]`
  - 同一用户名连续失败 5 次锁定 15 分钟（进程内存）

- [ ] **Step 1: 写失败测试 `server/tests/test_auth.py`**

```python
def test_login_and_me(client, user):
    r = client.post("/api/auth/login", json={"username": user.username, "password": "secret123"})
    assert r.status_code == 204
    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["username"] == user.username


def test_login_wrong_password(client, user):
    r = client.post("/api/auth/login", json={"username": user.username, "password": "nope"})
    assert r.status_code == 401


def test_me_requires_auth(client):
    assert client.get("/api/auth/me").status_code == 401


def test_lockout_after_five_failures(client, user):
    for _ in range(5):
        client.post("/api/auth/login", json={"username": user.username, "password": "nope"})
    r = client.post("/api/auth/login", json={"username": user.username, "password": "secret123"})
    assert r.status_code == 429
```

`conftest.py` 使用临时 SQLite 文件、覆盖 `get_settings`/`get_db`，并用 `security.hash_password` 插入测试用户。Cookie 要用 `httpx.Client` 的 cookie 罐（`TestClient` 默认即可）。

- [ ] **Step 2: 跑测试确认失败**

```bash
cd /Users/lixin/project/yining-note/server && uv run pytest tests/test_auth.py -v
```

Expected: 导入或 404 失败。

- [ ] **Step 3: 实现 security、deps、auth 路由、cli，并挂到 main**

要点：
- `hash_password` / `verify_password` 用 argon2-cffi。
- 令牌：`secrets.token_urlsafe(32)`，库中存 `hashlib.sha256(token.encode()).hexdigest()`。
- Cookie 名来自 settings；`logout` 删库中会话并清 Cookie。
- 锁定字典：`{username: (failures, locked_until)}` 模块级变量。
- 错误响应统一：`JSONResponse({"code": "...", "message": "..."}, status_code=...)`。

- [ ] **Step 4: 测试通过并手工建用户**

```bash
uv run pytest tests/test_auth.py -v
# Expected: 全部 PASSED
uv run yining create-user lixin '改成你的密码'
```

- [ ] **Step 5: 提交**

```bash
git add server
git commit -m "feat: 登录会话与创建用户命令"
```

---

### Task 3: 文件夹 API

**Files:**
- Create: `server/app/routers/folders.py`
- Create: `server/tests/test_folders.py`
- Modify: `server/app/schemas.py`
- Modify: `server/app/main.py`

**Interfaces:**
- `GET /api/folders` → `[{id, parent_id, name, note_count, created_at, updated_at}, ...]`（平铺，仅当前用户；`note_count` 不含 `deleted_at` 非空的笔记）
- `POST /api/folders` `{name, parent_id?}` → 201 + 文件夹
- `PATCH /api/folders/{id}` `{name?, parent_id?}` → 200
- `DELETE /api/folders/{id}` → 204；若仍有子文件夹或笔记（未删除）则 409

- [ ] **Step 1: 写测试（含两用户隔离：B 访问 A 的 id 得 404）**
- [ ] **Step 2: 跑测试见红**
- [ ] **Step 3: 实现路由**
- [ ] **Step 4: 测试全绿**
- [ ] **Step 5: 提交 `feat: 文件夹增删改查接口`**

实现时注意：同一 `parent_id` 下重名 → 409；`parent_id` 必须属于当前用户；禁止把文件夹移到自己的子孙下（检测环）。

---

### Task 4: 笔记读写与版本化保存

**Files:**
- Create: `server/app/routers/notes.py`
- Create: `server/app/services/notes.py`
- Create: `server/tests/test_notes.py`
- Modify: `server/app/schemas.py`
- Modify: `server/app/main.py`

**Interfaces:**
- `GET /api/notes?folder=&offset=`：`folder` 为 id / `unfiled` / `all`；每次 100 条；不含 `content`；排除 `deleted_at` 非空
- `POST /api/notes` `{folder_id?}` → 201 `{id, title, content, version, ...}` 空笔记 `version=1`
- `GET /api/notes/{id}` → 全文
- `PUT /api/notes/{id}` `{title, content, base_version}`：一致则保存 `version+1` 并更新 `excerpt`；不一致或已删除 → 409，body 含服务器当前笔记
- `PATCH /api/notes/{id}` `{folder_id}` 移动；**不**改 `updated_at`（用 SQL 只更新 `folder_id`）
- `DELETE /api/notes/{id}`：若 title、content 皆空 → 物理删除；否则本阶段也物理删除或暂设 `deleted_at`（推荐：本阶段一律物理删除，回收站阶段 2 再改）。**计划选定：阶段 1 删除均为物理删除**，与「离开空笔记」一致，前端回收站入口先不出现。

`make_excerpt(markdown: str) -> str`：去掉代码块与简单标记后取前 120 个非空白字符（实现写死在 `services/notes.py`，并单测）。

正文上限：请求体 `content` 超过 5MB（5 * 1024 * 1024 字节，UTF-8）→ 413。

- [ ] **Step 1–5: 测试驱动实现后提交 `feat: 笔记读写与带版本号的保存`**

409 响应示例：

```json
{
  "code": "version_conflict",
  "message": "版本不一致",
  "note": { "id": "...", "title": "...", "content": "...", "version": 3 }
}
```

（`note` 字段为阶段 1 约定；若坚持错误体只有 `code/message`，则 409 时 `message` 不够用——**按设计 4.7「附带服务器当前的笔记内容」**，阶段 1 允许 409 响应在 `code/message` 之外多一个 `note` 字段。）

---

### Task 5: 图片上传 API

**Files:**
- Create: `server/app/routers/files.py`
- Create: `server/tests/test_files.py`
- Modify: `server/app/main.py`

**Interfaces:**
- `POST /api/files`：multipart 单文件；返回 `{url: "/files/年/月/32hex.ext"}`
- 校验文件头：PNG / JPEG / GIF / WebP；拒绝 SVG 与其它类型
- 压缩后上限 10MB；超限 413
- 静态文件：开发期由 FastAPI `StaticFiles` 挂载 `upload_dir` 到 `/files`；生产由 Caddy 提供

文件头嗅探示例：

| 类型 | 魔数 |
|---|---|
| JPEG | `FF D8 FF` |
| PNG | `89 50 4E 47` |
| GIF | `GIF87a` / `GIF89a` |
| WebP | `RIFF....WEBP` |

- [ ] **Step 1–5: 测试驱动实现后提交 `feat: 图片上传接口`**

---

### Task 6: 前端工程骨架、主题变量与登录页

**Files:**
- Create: `web/package.json`（精确依赖：`vue@3.5.45`、`vite@8.3.8`、`typescript@5.9.3`、`pinia@4.1.0`、`vue-router@4.6.3`、`tailwindcss@4.3.5`、`@tailwindcss/vite@4.3.5`、`vitest@5.1.1` 等；安装时以锁文件为准）
- Create: `web/vite.config.ts`（`/api` 与 `/files` 代理到 `http://127.0.0.1:8000`）
- Create: `web/index.html`、`web/tsconfig.json`、`web/src/main.ts`、`web/src/App.vue`、`web/src/router.ts`
- Create: `web/src/styles/themes.css`
- Create: `web/src/api/client.ts`、`web/src/api/auth.ts`
- Create: `web/src/stores/auth.ts`
- Create: `web/src/components/LoginView.vue`

**Interfaces:**
- `api/client.ts`：`api<T>(path, init) -> Promise<T>`，`credentials: 'include'`；4xx/5xx 抛出带 `code/message` 的错误
- 路由：`/login`、`/`（需登录）
- 登录成功进 `/`

主题：从 `prototypes/ui/index.html` 抽取纸墨/石墨/青瓷的 CSS 变量到 `themes.css`，`data-theme` 挂在 `document.documentElement`，默认 `paper`；选择存 `localStorage` 键 `yn-theme`。

- [ ] **Step 1: 脚手架并安装依赖**
- [ ] **Step 2: 实现登录页与 auth store（先手测：后端已有用户）**
- [ ] **Step 3: 提交 `feat: 前端工程与登录页`**

---

### Task 7: 三栏壳、文件夹树与笔记列表

**Files:**
- Create: `web/src/api/folders.ts`、`web/src/api/notes.ts`
- Create: `web/src/stores/workspace.ts`
- Create: `web/src/components/AppShell.vue`、`FolderTree.vue`、`NoteList.vue`、`EditorPane.vue`（先用 textarea 占位正文）
- Modify: `web/src/router.ts`、`App.vue`

**行为（阶段 1 最小可用）：**
- 左：全部 / 未归类 / 文件夹树 / 新建文件夹
- 中：当前范围笔记列表（标题或摘要、更新时间）
- 右：标题 input + 正文占位 + 新建笔记按钮
- 窄屏可先不做抽屉（阶段 3）；桌面三栏必做
- 点击笔记加载全文到右侧

- [ ] **实现并以浏览器手测后提交 `feat: 三栏布局与笔记列表`**

---

### Task 8: Milkdown 编辑器组件

**Files:**
- Create: `web/src/components/NoteEditor.vue`
- Modify: `web/package.json`（加入 `@milkdown/crepe@7.23.0`、`@milkdown/kit@7.23.0`）
- Modify: `EditorPane.vue`：用 `NoteEditor` 替换 textarea

**Interfaces（组件 props/emits）：**

```ts
props: {
  modelTitle: string
  markdown: string
  readonly: boolean
}
emits: {
  'update:modelTitle': [string]
  'update:markdown': [string]
  userEdit: []
  uploadFile: [file: File]  // 由父组件调用上传 API 并返回 url；或 props.upload
}
```

更干净的做法（本计划采用）：

```ts
// NoteEditor.vue
props: {
  markdown: string
  readonly: boolean
  upload: (file: File) => Promise<string>
}
emits: {
  userEdit: []
}
expose: {
  getMarkdown: () => string
  setMarkdown: (md: string) => void
}
```

实现约束（来自 4.3）：
- 关 `Latex`、`ImageBlock`
- `remarkStringifyOptionsCtx`：`bullet: '-' as const`，`rule: '-' as const`
- `loading` + `replaceAll` + 空事务消化 trailing
- 上传预览用装饰 `.upload-preview`，失败 `.is-failed`
- 不把原型文件复制进仓库路径混用

- [ ] **手测：语法样本粘贴、代码块 Tab、图片粘贴预览后提交 `feat: 接入 Milkdown 编辑器`**

---

### Task 9: 自动保存模块（含 409 重载）

**Files:**
- Create: `web/src/sync/autosave.ts`
- Create: `web/src/sync/autosave.test.ts`
- Modify: `EditorPane.vue`、`workspace` store

**行为：**
- 仅在 `userEdit` 后进入脏状态；`setMarkdown` 载入不算
- 停止输入 1.5s 保存；连续输入最长 10s 保存一次；切换笔记 / `visibilitychange=hidden` / `beforeunload` 立即保存
- `PUT` 带 `base_version`；成功后更新本地 version
- 409：弹 `window.alert`（或页内横幅）「内容在其他设备已更新，将加载服务器版本」并 `setMarkdown` 服务器内容、清脏
- 保存状态文案：已保存 / 保存中 / 未保存
- 本阶段不做 IndexedDB 草稿与离线重试队列（阶段 2）

Vitest 用例（用假时钟与 mock `saveFn`）：
1. 编辑后 1.5s 触发一次保存
2. 连续编辑在 10s 内至少触发一次
3. 409 时调用 `onConflict(serverNote)` 且不再保持脏（除非冲突回调里又编辑）

- [ ] **测试全绿后提交 `feat: 带版本号的自动保存`**

---

### Task 10: 浏览器端图片压缩与上传对接

**Files:**
- Create: `web/src/lib/compressImage.ts`
- Create: `web/src/lib/compressImage.test.ts`（可用最小 PNG fixture）
- Create: `web/src/api/files.ts`
- Modify: `NoteEditor` / `EditorPane` 的 `upload` 实现

**规则（设计 3.4）：**
- 非 GIF 且 >500KB：长边 ≤2560，转 WebP quality 0.9；若更大则用原图
- GIF 不重编码
- 压缩后 >10MB 拒绝并提示
- `POST /api/files` 每次一文件；多图并发上限 3

- [ ] **提交 `feat: 图片压缩与上传对接`**

---

### Task 11: Docker Compose、Caddy 与首次部署说明

**Files:**
- Create: `deploy/docker-compose.yml`
- Create: `deploy/Caddyfile`
- Create: `deploy/.env.example`
- Create: `server/Dockerfile`
- Modify: `web` 构建脚本；根目录可加极简 `README.md` **仅当作者要求时**——默认不写 README，部署步骤写在本计划本任务的 Step 里即可

**compose 服务：**
- `api`：uvicorn 单 worker；挂载宿主机 `./data`
- `caddy`：反代 `/api/*`；`/files/*` 根到 uploads；`/` 到前端静态文件目录

`.env.example` 键：`DATABASE_URL`、`COOKIE_SECURE`、`CORS_ORIGINS`（生产同源可留空并由代码默认）、`SESSION_DAYS`。

- [ ] **Step: 本地 `docker compose up` 手测登录写笔记**
- [ ] **Step: 提交 `feat: 部署用 Docker Compose 与 Caddy`**
- [ ] **Step: 在作者服务器上完成首次部署（IP 或域名），创建用户，写出一篇带代码和截图的笔记作为完成标志**

部署手测清单：
1. 打开站点 → 登录
2. 新建文件夹与笔记
3. 写标题、正文、代码块改语言
4. 粘贴截图，等待上传成功
5. 刷新页面内容仍在
6. 两终端用旧 `base_version` 故意制造 409，确认提示并重载

---

## 自我审阅（写计划后）

**Spec 覆盖（阶段 1）：**
- 工程骨架 ✓ Task 1/6/11
- 登录 ✓ Task 2/6
- 文件夹 ✓ Task 3/7
- 笔记读写 ✓ Task 4/7
- 编辑器 Milkdown ✓ Task 8
- 版本号自动保存与 409 重载 ✓ Task 9
- 代码块（Crepe 自带 + 配置）✓ Task 8
- 图片上传 ✓ Task 5/10
- 首次部署 ✓ Task 11

**阶段 1 不做（有意留到后续）：** SSE、草稿、冲突副本、回收站、历史版本、搜索、导出、迁移、备份、窄屏/PWA。

**占位符扫描：** 实施时若某依赖精确版本不存在，允许在 Task 内改为可用版本并写回 `pyproject.toml`/`package.json`，不得留 TBD。

