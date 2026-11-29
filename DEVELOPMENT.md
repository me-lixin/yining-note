# 本地开发

需要两个进程：后端 `:8000`，前端 `:5173`。

## 前置

- Python：`uv`（在 `server/`）
- Node：`pnpm`（在 `web/`）
- 本地默认账号：`lixin` / `123456`（若没有可 `uv run yining create-user …`）
- 线上游客账号：`guest` / `guest123`

## 启动

终端 1 — 后端：

```bash
cd server
uv run uvicorn app.main:app --port 8000 --reload
```

终端 2 — 前端：

```bash
cd web
pnpm dev --host 127.0.0.1 --port 5173
```

浏览器打开：http://127.0.0.1:5173/

## 常用检查

```bash
# 后端健康
curl -s http://127.0.0.1:8000/api/health

# 后端测试
cd server && uv run pytest

# 前端类型检查
cd web && pnpm exec vue-tsc --noEmit
```

## 停止

在对应终端里 `Ctrl+C`。
