---
kind: upgrade-guide
description: "会话现在可以被永久删除，通过新的 SessionPersistence.delete 方法与 session/delete Remote 动词。"
---

# 永久删除会话

[English](guide.md) | 中文

## 变更

在 0.2.3-alpha.2 中，可以从工作区会话菜单永久删除一个会话。升级前，已存储的会话只能归档；其日志是 append-only 的，没有任何 API 能移除它。升级后，`SessionPersistence.delete(id, options?)` 会擦除单个会话的存储，Host 将其暴露为 `session/delete` Remote 动词。JSONL 与 SQLite 后端都实现了它；SQLite 触发器守卫只允许删除没有任何存活分叉引用的存储，且 schema 会就地升级到版本 4。`session/delete` 会先释放该会话的 Agent（从而停止任何进行中的工作），再移除存储。

## 迁移

1. 存储会话的第三方 `SessionPersistence` 后端必须覆盖 `delete`。继承的默认实现会抛出 `SessionDeleteUnsupportedError`，因此未覆盖它的后端会拒绝删除，而不是报告成功。
2. 调用新动词的客户端在子智能体的子会话上收到 `session/delete-refused`，在他人持有写句柄时收到 `session/writer-held`，在组合的后端不实现删除时收到 `session/delete-unsupported`。不存在的身份返回 `{ deleted: false }`。
3. SQLite 部署会在下次打开时把数据库升级到 schema 版本 4。请先备份数据库：该步骤新增 `session_deletions` 标记表并替换 `events_no_delete` 与 `paths_no_delete` 触发器，失败的步骤会让数据库保持不变。
