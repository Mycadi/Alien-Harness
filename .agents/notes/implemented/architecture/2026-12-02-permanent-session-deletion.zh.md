# Agent Note: Permanent Session deletion

Status: implemented

[English](2026-12-02-permanent-session-deletion.md) | 中文

## Problem

工作区会话菜单此前只能隐藏会话（归档），无法移除。用户要求新增「删除会话」入口，永久擦除会话。但 harness 当初就设计成会话存储日志只能追加：`docs/architecture.md` 写明已提交的 generation 永不删除，SQLite store 用 `ABORT` 触发器守护 `events` 与 `segment_paths`，引入这些表的设计笔记也记录了「Sessions still cannot be deleted」。因此真正的删除必须同时跨越三个面：`SessionPersistence`、两个随附后端，以及 Workspace 投影。

## Decision

`SessionPersistence` 新增一个具体方法 `delete(id, options)`，默认实现抛出 `SessionDeleteUnsupportedError`，使从未覆盖它的第三方后端明确拒绝，而不是假装删除成功。其约定是对单个会话后端所保存的全部内容做不可恢复的移除；不存在的 id 返回 `false`（幂等）；活跃写句柄抛出 `SessionAlreadyOwnedError`，因为调用方必须先释放该会话的 Agent。通过分叉共享的会话，其继承前缀对每个存活兄弟会话保持可读。

- **JSONL。** `delete` 先取得会话目录的内核写租约，`rm` 整个目录（所有 generation 加 `session.lock`），并清理进程缓存（`coldLogMemo`、`migrationPreparations`、列表头缓存）。不残留任何墓碑，因此该 id 可以重新创建。
- **SQLite。** schema 版本 4 新增 `session_deletions` 标记表，并放宽两个 `ABORT` 触发器：`events_no_delete` 仅在一次删除进行中、且没有任何存活会话的 `segment_paths` 仍能到达该事件所属 Segment 时才放行；`paths_no_delete` 仅对正在回收的 head 放行其 path 行。一个 `IMMEDIATE` 事务写入标记、删除 Session 行（使其自身 path 行不再保护其 Segment）、读出没有兄弟共享的 Segment、按子先父后的顺序删除其派生行、事件、path 行与 Segment 行，最后清除标记。冷备档文件在提交后删除。该事务之外的任何普通 `DELETE` 仍被拒绝。
- **Workspace。** `WorkspaceRegistry.forgetSession(id)` 把该 id 从归档与置顶集合中移除，并从每个账号解绑，发出普通领域变更，使 follow 流重新同步。

在 Host 上，`session/delete` 释放本控制器持有的 Agent（保留此前被丢弃的 `AgentHandle.disposer`），调用 `persistence.delete`，再调用 `workspaceRegistry.forgetSession`。运行中的工作通过 Agent 拆除停止，因此调用方只需确认是否删除。子智能体的子会话被拒绝；不存在的 id 返回 `deleted: false`。Web 行菜单在归档之下新增该入口，置于确认对话框之后，活动的移除广播或列表刷新会移除该行。

## Alternatives considered

- **用墓碑代替移除。** 只标记会话已删除而保留其日志，无法满足「无法恢复」；字节仍在，未来的读取方仍可能暴露它们。
- **回收整个 SQLite 文件。** 删库重建会擦除所有会话，而非一个；schema 版本守卫存在的意义正是让单个会话的行能在不重写存储的前提下删除。
- **只在客户端删除。** 客户端隐藏行却保留已存储日志，刷新或另一客户端仍会再次显示它。

## Consequences

删除仅作用于存储该会话的这个 Host：本仓库没有账号侧的会话同步。若移除 SQLite 的触发器例外，需要新的 schema 版本；v4 升级步骤只新增标记表并替换两个守卫，因此版本 3 的数据库会就地升级，不重写行。派生表会丢失被删除 Segment 的行，只有当某次重建被请求时才会重新填充——它们可从事件重建，从不作为权威。

## Related

- [Handle-based session persistence](2026-08-27-handle-based-session-persistence.zh.md) 定义了本动词扩展的服务。
- [SQLite event rows with derived tables](2026-11-25-sqlite-event-rows-and-derived-tables.zh.md) 引入了 append-only 触发器与本决策取代的「cannot be deleted」说明。
