# 笔记只读分享

日期：2026-11-29

## 范围

- 单篇笔记公开只读链接；实时同步当前正文。
- 入口：列表行「更多」、编辑区右上角「更多」。
- 不做：密码、多链接、访问统计、分享管理页、快照。

## 行为

- 有链接即可阅读；token 不可猜测。
- 进回收站 → 链接 404；恢复且仍为开启状态 → 同一链接可用。
- 可「关闭分享」；再开复用原 `share_token`。
- 彻底删除笔记 → 记录删除，链接永久失效。

## 数据

`notes` 表：

| 字段 | 类型 | 说明 |
|---|---|---|
| `share_token` | `String(32)` nullable unique | 首次开启时生成，关闭不清除 |
| `is_shared` | `Boolean` default false | 是否对外可访问 |

## API

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| `GET` | `/api/notes/{id}/share` | 登录 | `{ enabled, url }`；`url` 在有 token 时返回（即使已关闭，便于展示「将复用」） |
| `POST` | `/api/notes/{id}/share` | 登录 | 开启；无 token 则生成；返回 `{ enabled: true, url }` |
| `DELETE` | `/api/notes/{id}/share` | 登录 | 关闭；保留 token |
| `GET` | `/api/public/shares/{token}` | 无 | `{ title, content, updated_at }`；未开启或已进回收站 → 404 |

公开页前端路由：`/s/:token`（`meta.public`）。

## UI

- 菜单项「分享…」打开同一面板组件。
- 未开启：说明 +「开启并复制链接」。
- 已开启：URL +「复制链接」+「关闭分享」（确认后关闭）。
- 公开页：居中文档栏，只读 Milkdown；无侧栏/编辑控件；默认 paper 主题 + default 写作样式。失效时简短「链接无效或已关闭」。

## 成功标准

- 开启后未登录可打开 `/s/:token` 看到最新正文。
- 改笔记后刷新公开页内容更新。
- 关闭 / 进回收站后公开页 404；恢复笔记且未关分享后链接再可用。
