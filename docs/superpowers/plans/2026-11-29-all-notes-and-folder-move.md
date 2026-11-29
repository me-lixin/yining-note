# 全部笔记不可点 + 文件夹移动

> Spec: `docs/superpowers/specs/2026-11-29-all-notes-and-folder-move-design.md`

## Task 1: 后端移动深度校验 + 拍平

- 改 `server/app/routers/folders.py`：目标父只能是 null 或一级；移动后拍平过深节点；同名自动加后缀。
- 创建也禁止挂在二级下。
- 测：`tests/test_folders.py` 覆盖移到一级带孙节点拍平、拒绝对二级目标。

## Task 2: 前端全部笔记不可点

- `workspace.ts` 默认 `unfiled`；删文件夹/恢复/搜索不再进 `all`。
- `AppShell.vue` 侧栏项禁用样式。

## Task 3: 前端文件夹移动菜单

- `FolderTree.vue`：「移动到…」→ 根 + 一级文件夹列表；调用 `updateFolder`。
- `workspace.moveFolder` 封装并刷新树。
