# 阶段 2+3：可靠性与查找 Implementation Plan

> **For agentic workers:** Execute task-by-task. Checkbox tracking. Prefer TDD for API.

**Goal:** 完成设计文档阶段 2（可靠性）与阶段 3（查找与手机）中可用本地交付的全部能力。对象存储备份与真实服务器部署依赖作者环境，代码与脚本先齐备。

**Architecture:** 沿用 FastAPI 单进程 + SQLite、Vue SPA。推送用进程内 SSE；草稿用 IndexedDB；冲突时建副本；回收站用 `deleted_at`；历史写入 `note_versions`。

**Tech Stack:** 现有栈 + `sse-starlette` 或原生 StreamingResponse；前端 `idb` 或自写 IndexedDB 薄封装；导出用标准库 zip。

## 范围

### 阶段 2 做
1. 回收站：软删、列表、恢复、彻底删除、清空、30 天清理任务
2. 历史版本：保存时快照、列表/查看/恢复
3. 冲突副本：409 时本地内容另存副本，编辑区载服务器版
4. 本地草稿 + 断网重试
5. SSE：`note` / `tree` 事件与前台对齐
6. 导出全部 zip
7. `deploy` 备份脚本（S3 可选；无密钥则仅本地备份文件）

### 阶段 3 做
8. 搜索 API + ⌘K 面板
9. 窄屏抽屉布局
10. 基础 PWA（manifest + service worker 可缓存壳）

### 不做 / 外置
- 作者云服务器首次部署手测（需作者机器）
- 旧库迁移脚本可后置 `scripts/migrate_legacy.py`
- 真机 PWA「添加到主屏幕」完整验收需 HTTPS

## 文件结构（增量）

```
server/app/
  models.py              # + NoteVersion
  routers/trash.py
  routers/versions.py
  routers/search.py
  routers/export.py
  routers/events.py
  services/events.py     # 进程内连接登记
  services/versions.py
  services/cleanup.py
  alembic/versions/002_*.py
web/src/
  sync/drafts.ts
  sync/events.ts
  sync/autosave.ts       # 冲突副本 + 重试
  api/trash.ts | versions.ts | search.ts | export.ts
  components/…           # 回收站、历史、搜索面板、移动抽屉
deploy/backup.sh
```

## 任务顺序

- [x] Task 1: 回收站 API + 测试 + 前端
- [x] Task 2: note_versions + 保存快照 + 历史 API/UI
- [x] Task 3: 冲突副本（改 autosave / workspace）
- [x] Task 4: IndexedDB 草稿与重试
- [x] Task 5: SSE 推送与多标签对齐
- [x] Task 6: 导出 zip
- [x] Task 7: 备份脚本
- [x] Task 8: 搜索 + ⌘K
- [x] Task 9: 窄屏布局
- [x] Task 10: PWA 基础

本地自动化：`server` pytest / `web` vitest + typecheck 通过。仍依赖作者环境：真实服务器部署验收、S3 备份密钥、旧库迁移脚本。
