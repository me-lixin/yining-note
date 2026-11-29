# 笔记只读分享 — 实现计划

> Spec: `docs/superpowers/specs/2026-11-29-note-share-design.md`

## Task 1: 模型 + 迁移 + API + 测试

- `models.Note` 加 `share_token` / `is_shared`
- alembic `003_note_share.py`
- `routers/share.py`（或 notes 子路由）+ public GET
- `tests/test_share.py`

## Task 2: 前端面板 + 路由

- `api/share.ts`
- `SharePanel.vue`；接入 `NoteList` / `EditorPane`
- `ShareView.vue` + router `/s/:token`
