# Component Inventory

Read-only inventory of the `packages/*/*` workspaces and `apps/*` applications of DeepSeek Harness. Purposes are the `description` field of each `package.json`; categorization (Application / Infrastructure / Shared / Test) is an analysis label applied per package *group*, not a product classification. Data derived from `package.json` files; see `packages/README.md` for the authoritative group map and `AGENTS.md` for the repository layout.

## Totals

| Category | Groups | Packages |
| --- | --- | --- |
| Application | 29 | 190 |
| Infrastructure | 25 | 197 |
| Shared | 1 | 24 |
| Test | 1 | 8 |
| **Subtotal (packages/)** | **56** | **419** |

`packages/` contains 56 groups in total. In addition there are 6 applications under `apps/` (listed at the end). Every workspace package is named `@deepseek-ai/dsh-*` and lives at `packages/<group>/<pkg>/`.

## Application

### `account/` — 2 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `deepseek-account` | `@deepseek-ai/dsh-deepseek-account` | Sign in to DeepSeek and manage account credentials and notifications |
| `deepseek-auth` | `@deepseek-ai/dsh-deepseek-auth` | DeepSeek request authentication (ctx.deepseekAuth): choose between the API key and the account sign-in for one DeepSeek API request and release its headers |

### `acp/` — 1 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `acp` | `@deepseek-ai/dsh-acp` | Automation-only Agent Client Protocol server for driving DeepSeek Harness agents over JSON-RPC stdio |

### `browser-use/` — 1 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `browser-use` | `@deepseek-ai/dsh-browser-use` | Exclusive named browser-use provider registration |

### `compaction/` — 5 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `command-compact` | `@deepseek-ai/dsh-command-compact` | Human-facing slash command for explicit session compaction |
| `compaction` | `@deepseek-ai/dsh-compaction` | Abstract compaction service seam (ctx.compaction) for the DeepSeek Harness |
| `compaction-basic` | `@deepseek-ai/dsh-compaction-basic` | Token-meter-driven compaction policy and LLM summarization backend for the DeepSeek Harness |
| `compaction-image-offload` | `@deepseek-ai/dsh-compaction-image-offload` | Durable image offload for image-capable routes: replace over-budget request images with placeholders and retry |
| `compaction-tool-result-pruner` | `@deepseek-ai/dsh-compaction-tool-result-pruner` | Replay-safe model-free head/middle/tail pruning for tool-result surface nodes |

### `computer-use/` — 1 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `computer-use` | `@deepseek-ai/dsh-computer-use` | Exclusive named computer-use provider registration |

### `connector/` — 9 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `cli-account` | `@deepseek-ai/dsh-cli-account` | Host Service of CLI app plugins: each plugin registers its third-party CLI and account, and the Service gives the model the CLI's absolute path, runs one account operation at a time, and shows the account on the Plugins page |
| `dingtalk` | `@deepseek-ai/dsh-dingtalk` | DingTalk plugin: the official dws CLI with its skills, and sign-in from the Plugins page |
| `feishu` | `@deepseek-ai/dsh-feishu` | Feishu plugin: the official lark-cli with its embedded skills, and account connection from the Plugins page |
| `linear` | `@deepseek-ai/dsh-linear` | Linear plugin: Linear's hosted MCP server, authorized through the shared MCP manager |
| `notion` | `@deepseek-ai/dsh-notion` | Notion plugin: Notion's hosted MCP server, authorized through the shared MCP manager |
| `tencent-docs` | `@deepseek-ai/dsh-tencent-docs` | Tencent Docs plugin: Tencent Docs' hosted MCP server, authorized through the shared MCP manager |
| `tencent-meeting` | `@deepseek-ai/dsh-tencent-meeting` | Tencent Meeting plugin: the official tmeet with its skill, and account connection from the Plugins page |
| `upstream-skills` | `@deepseek-ai/dsh-upstream-skills` | Host Service of CLI app plugins: each plugin registers its entry skill and a pinned directory of the vendor's GitHub repository, and the Service downloads that directory into the DSH cache and lists the entry skill over it |
| `wecom` | `@deepseek-ai/dsh-wecom` | WeCom plugin: the official wecom-cli with its skills, and authorization from the Plugins page |

### `context/` — 7 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `agent-instructions` | `@deepseek-ai/dsh-agent-instructions` | Workspace context loader for AGENTS.md/CLAUDE.md instruction files |
| `file-reference` | `@deepseek-ai/dsh-file-reference` | File-reference discovery contract and shared @file grammar |
| `file-reference-local` | `@deepseek-ai/dsh-file-reference-local` | Local-filesystem ctx.fileReferences provider with bounded fuzzy indexes |
| `harness-dev-context` | `@deepseek-ai/dsh-harness-dev-context` | Model context naming the DeepSeek Harness checkout and Web GUI URL without letting either change the system prompt |
| `session-reference` | `@deepseek-ai/dsh-session-reference` | Cross-session snapshot references and durable untrusted model context (ctx.sessionReferenceResolver) |
| `time-context` | `@deepseek-ai/dsh-time-context` | Durable per-step context with the current time and elapsed time |
| `tmux-context` | `@deepseek-ai/dsh-tmux-context` | Opt-in durable per-step context with this agent's tmux pane and window location |

### `deliverables/` — 3 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `deliverable-file-references` | `@deepseek-ai/dsh-deliverable-file-references` | Shared model guidance for file links and deliverables across DeepSeek Harness hosts |
| `tool-present` | `@deepseek-ai/dsh-tool-present` | Explicit workspace file delivery declarations for the DeepSeek Harness |
| `workspace-changes` | `@deepseek-ai/dsh-workspace-changes` | Per-turn workspace file changes recorded from git working-tree snapshots and whole-file captures, with per-file comparisons, for the DeepSeek Harness |

### `document/` — 2 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `office-kit` | `@deepseek-ai/dsh-office-kit` | Shared Office rendering, conversion, and recalculation with bounded queues and caching |
| `tool-document` | `@deepseek-ai/dsh-tool-document` | Model-facing Office tools for rendering, converting, and recalculating documents |

### `experimental/` — 79 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `api-speech-to-text` | `@deepseek-ai/dsh-experimental-api-speech-to-text` | Authenticated experimental speech transcription for browser clients |
| `auto-review` | `@deepseek-ai/dsh-experimental-auto-review` | Per-tool LLM authorization review for the DeepSeek Harness Auto permission preset |
| `badge-skill-bundle` | `@deepseek-ai/dsh-experimental-badge-skill-bundle` | Let agents add a “powered by dsh” badge to documents, pull requests, and other outputs. |
| `browser-use-chrome-devtools-mcp` | `@deepseek-ai/dsh-experimental-browser-use-chrome-devtools-mcp` | Experimental per-Session Chromium browser tools through chrome-devtools-mcp |
| `browser-use-playwright-mcp` | `@deepseek-ai/dsh-experimental-browser-use-playwright-mcp` | Experimental per-Session Chromium browser tools through @playwright/mcp |
| `browser-use-runtime` | `@deepseek-ai/dsh-experimental-browser-use-runtime` | Session-owned browser resource lifecycles and MCP integration for experimental providers |
| `browser-use-stagehand-native` | `@deepseek-ai/dsh-experimental-browser-use-stagehand-native` | Experimental Stagehand browser tools with separately configured native models |
| `claude-code-mods` | `@deepseek-ai/dsh-experimental-claude-code-mods` | Experimental bridge: load Claude Code mods (hooks modules) and run their hook chains on DeepSeek Harness extension points |
| `client-ui-claude-code-mods` | `@deepseek-ai/dsh-experimental-client-ui-claude-code-mods` | Web band above the prompt for Claude Code mods: draws each session's mod tree and sends button presses back to the bridge |
| `client-ui-connectors` | `@deepseek-ai/dsh-client-ui-connectors` | Plugins page tab that lists, installs, and opens the official connectors and manages custom MCP servers |
| `client-ui-cot-translation` | `@deepseek-ai/dsh-experimental-client-ui-cot-translation` | Optional machine translation of expanded reasoning, preserving original Session text |
| `client-ui-forge` | `@deepseek-ai/dsh-experimental-client-ui-forge` | Session panel entries for a Session's change requests, with a worktree option for new Sessions and its Host Remote |
| `client-ui-office-frame-forwarding` | `@deepseek-ai/dsh-client-ui-office-frame-forwarding` | Experimental Desktop Office native read-only preview |
| `client-ui-read-aloud` | `@deepseek-ai/dsh-client-ui-read-aloud` | Read assistant replies aloud from the message action row |
| `client-ui-sidechat` | `@deepseek-ai/dsh-client-ui-sidechat` | Branch the conversation at its current point into a side conversation that opens in the right Sidebar |
| `client-ui-stats` | `@deepseek-ai/dsh-experimental-client-ui-stats` | Per-turn and per-step context, timing, cache, and tool-cost table contributed as an experimental conversation View |
| `client-ui-voice-input` | `@deepseek-ai/dsh-experimental-client-ui-voice-input` | Record speech and insert editable text into the conversation draft |
| `computer-use-cua-driver-mcp` | `@deepseek-ai/dsh-experimental-computer-use-cua-driver-mcp` | Experimental computer use through an installed Cua Driver MCP executable |
| `computer-use-cua-driver-native` | `@deepseek-ai/dsh-experimental-computer-use-cua-driver-native` | Experimental computer-use provider embedding the Cua Driver native npm SDK |
| `cot-translation-bundle` | `@deepseek-ai/dsh-experimental-cot-translation-bundle` | Experimental machine translation of expanded reasoning |
| `cua` | `@deepseek-ai/dsh-cua` | Shared Computer Use application objects, authorization, and logged tool execution |
| `cua-bundle` | `@deepseek-ai/dsh-cua-bundle` | Optional Computer Use for macOS and Windows |
| `cua-macos` | `@deepseek-ai/dsh-cua-macos` | macOS native provider for shared Computer Use application and window objects |
| `cua-mcp` | `@deepseek-ai/dsh-cua-mcp` | Computer Use as an MCP stdio server: a dsh profile bundle that exposes cua_run_code to external agent harnesses |
| `cua-windows` | `@deepseek-ai/dsh-cua-windows` | Windows C# computer use through shared application and window objects |
| `deepseek-chat-import` | `@deepseek-ai/dsh-deepseek-chat-import` | Import DeepSeek chat exports as stored Sessions in a chosen Workspace |
| `environment` | `@deepseek-ai/dsh-environment` | Runs tool-owned functions in provider-managed execution processes, with calls back to host handlers |
| `environment-local` | `@deepseek-ai/dsh-environment-local` | Local execution environment provider using a managed Node process |
| `environment-ssh` | `@deepseek-ai/dsh-environment-ssh` | OpenSSH transport for the execution environment, with strict host-key checking |
| `environment-ssh-config` | `@deepseek-ai/dsh-environment-ssh-config` | Execution environments contributed from OpenSSH configuration aliases |
| `forge` | `@deepseek-ai/dsh-experimental-forge` | Provider-neutral change request registry with shared status polling |
| `forge-bundle` | `@deepseek-ai/dsh-experimental-forge-bundle` | Experimental change request panel and worktree option for Sessions in Git repositories |
| `forge-github` | `@deepseek-ai/dsh-experimental-forge-github` | GitHub provider for the experimental forge registry, read through the GitHub CLI on the host |
| `forge-gitlab` | `@deepseek-ai/dsh-forge-gitlab` | GitLab provider for the experimental forge registry, read and written through the GitLab CLI on the host |
| `forge-session` | `@deepseek-ai/dsh-experimental-forge-session` | Binds change requests to the Session that created, pushed, or tracked them |
| `frame-forwarding` | `@deepseek-ai/dsh-frame-forwarding` | Experimental native frame forwarding: transferable channels whose producer processes present frames through Desktop shared textures |
| `hook-protocol` | `@deepseek-ai/dsh-hook-protocol` | Shared Claude Code / Codex hook wire protocol: matcher engine, stdin/exit-code/stdout codec, multi-hook merge, and hook/* session events |
| `hooks-claude-code` | `@deepseek-ai/dsh-hooks-claude-code` | Bridge plugin: run a Claude Code hooks.json / settings hook config on the DeepSeek Harness interception seams |
| `hooks-codex` | `@deepseek-ai/dsh-hooks-codex` | Bridge plugin: run a Codex hooks.json hook config on the DeepSeek Harness interception seams |
| `im` | `@deepseek-ai/dsh-im` | Platform-neutral IM host: intake, message store, im/message waterfall, hosted sessions, send funnel and output renderers |
| `im-bundle` | `@deepseek-ai/dsh-im-bundle` | Connect Feishu/Lark chats to one shared agent session. |
| `im-session-commands` | `@deepseek-ai/dsh-im-session-commands` | Slash-command handling at the head of the dsh-im message waterfall |
| `inspector` | `@deepseek-ai/dsh-experimental-inspector` | Experimental cross-realm CDP hub for Host debugging and Client Runtime inspection |
| `inspector-profile` | `@deepseek-ai/dsh-experimental-inspector-profile` | Optional Web bundle for raw Session logs and Chat node inspection |
| `liveshare` | `@deepseek-ai/dsh-experimental-liveshare` | Opt-in LiveShare host bundle: share a Session through a separate Relay at the view or bounded-write tier, with forking and attachment uploads as independent switches |
| `liveshare-protocol` | `@deepseek-ai/dsh-experimental-liveshare-protocol` | Liveshare wire frames and the identity contract shared by the owner bundle and the Relay |
| `llm-mock` | `@deepseek-ai/dsh-llm-mock` | Keyless mock model route that answers every call with fixed text |
| `office-frame-forwarding-bundle` | `@deepseek-ai/dsh-office-frame-forwarding-bundle` | Experimental native read-only Office preview; disabled by default, renders only in Desktop |
| `plugin-market-bundle` | `@deepseek-ai/dsh-experimental-plugin-market-bundle` | Experimental custom plugin indexes: a Discover tab that browses and installs bundles from plugin indexes |
| `ralph-bundle` | `@deepseek-ai/dsh-experimental-ralph-bundle` | Run explicitly requested repeated work with fresh agents. |
| `read-aloud` | `@deepseek-ai/dsh-read-aloud` | Experimental paced read-aloud of assistant replies for browser clients |
| `read-aloud-bundle` | `@deepseek-ai/dsh-read-aloud-bundle` | Experimental read-aloud of assistant replies with DeepSeek cloud speech synthesis |
| `sandbox-policy-git` | `@deepseek-ai/dsh-sandbox-policy-git` | Grants a Session that works in a linked Git worktree write access to its repository's Git directory |
| `session-inspector` | `@deepseek-ai/dsh-experimental-session-inspector` | Experimental virtualized Session log and live Chat group/node inspectors |
| `session-search` | `@deepseek-ai/dsh-experimental-session-search` | Give agents tools to search and read earlier sessions from the current workspace. |
| `session-title-all-prompts-llm` | `@deepseek-ai/dsh-session-title-all-prompts-llm` | All-user-messages LLM provider plugin for DeepSeek Harness session titles |
| `session-titles-bundle` | `@deepseek-ai/dsh-experimental-session-titles-bundle` | Refresh session titles as new human prompts arrive. |
| `skill-badge` | `@deepseek-ai/dsh-skill-badge` | Bundled dsh badge skill provider for DeepSeek Harness |
| `speech-to-text` | `@deepseek-ai/dsh-experimental-speech-to-text` | Experimental speech recognition with independently selectable providers |
| `speech-to-text-deepseek` | `@deepseek-ai/dsh-speech-to-text-deepseek` | DeepSeek speech recognition through the /v1/tools/asr API, authenticated by the DeepSeek account or API key |
| `speech-to-text-sensevoice` | `@deepseek-ai/dsh-experimental-speech-to-text-sensevoice` | Local SenseVoice ONNX transcription with a managed sherpa-onnx process |
| `subagent-oar` | `@deepseek-ai/dsh-experimental-subagent-oar` | Experimental one-shot subagents through OAR runtimes |
| `terminal-bundle` | `@deepseek-ai/dsh-experimental-terminal-bundle` | Let the agent run long-lived commands in terminals you can watch in the sidebar. |
| `terminal-panel` | `@deepseek-ai/dsh-terminal-panel` | Persistent Agent terminals shown in the Web sidebar, plus read-only access to the user's terminals |
| `text-to-speech` | `@deepseek-ai/dsh-text-to-speech` | Experimental speech synthesis with independently registered providers |
| `text-to-speech-deepseek` | `@deepseek-ai/dsh-text-to-speech-deepseek` | DeepSeek speech synthesis through the /v1/tools/tts API, authenticated by the DeepSeek account or API key |
| `timeline` | `@deepseek-ai/dsh-timeline` | Replace Todo in long-running sessions with task trees, a live progress bar, and timed reports |
| `tool-ralph` | `@deepseek-ai/dsh-tool-ralph` | Model-facing fresh-agent Ralph loop over the workflow and subagent seams |
| `tool-session-query` | `@deepseek-ai/dsh-tool-session-query` | Workspace-authorized model-facing session history search, trace, and event read tools |
| `tool-subagent-oar` | `@deepseek-ai/dsh-experimental-tool-subagent-oar` | Delegate standalone tasks to configured external subagent providers |
| `tool-terminal` | `@deepseek-ai/dsh-tool-terminal` | Six model-facing persistent PTY tools with owner isolation and generic background-job integration |
| `tool-worktree` | `@deepseek-ai/dsh-experimental-tool-worktree` | Model tool that creates and enters a new Git worktree |
| `translator` | `@deepseek-ai/dsh-experimental-translator` | Machine translation with reusable Session results |
| `voice-input-bundle` | `@deepseek-ai/dsh-experimental-voice-input-bundle` | Experimental voice input with DeepSeek cloud recognition through a DeepSeek account or API key, and optional local SenseVoice |
| `webhook` | `@deepseek-ai/dsh-webhook` | Fire-and-forget webhook rule runtime that creates Workspace-backed DeepSeek Harness Sessions |
| `webhook-github` | `@deepseek-ai/dsh-webhook-github` | Signed GitHub HTTP webhook adapter for the DeepSeek Harness webhook runtime |
| `webworker-packer` | `@deepseek-ai/dsh-experimental-webworker-packer` | Build-time packer for the browser runtime's base VFS image and ordered data-overlay archives |
| `webworker-runtime` | `@deepseek-ai/dsh-experimental-webworker-runtime` | Browser-only harness runtime: in-memory VFS, module transform and loader, postMessage tunnel, and the dedicated Web Worker assembly, with the Node-compatibility layer that lets the host tree run unchanged |
| `worktree` | `@deepseek-ai/dsh-experimental-worktree` | Creates a named Git worktree and changes the calling Session working directory |

### `extensions/` — 6 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `cordis-client-runner` | `@deepseek-ai/dsh-cordis-client-runner` | Browser half of dynamic dual-half plugin packages: event subscription, closure evaluation, guard facade, and loader entries |
| `cordis-host-runner` | `@deepseek-ai/dsh-cordis-host-runner` | Dynamic package definition registry, host-half sandbox lifecycle, and invoke handler table for model-mounted dual-half packages |
| `creation-recommendations` | `@deepseek-ai/dsh-creation-recommendations` | Create persistent removable interface plugins from explicit conversation needs |
| `plugin-recommendations` | `@deepseek-ai/dsh-plugin-recommendations` | Official plugin suggestions with explicit user activation and persistent conversation decisions |
| `tool-cordis` | `@deepseek-ai/dsh-tool-cordis` | Read-only runtime API inspection for Harness plugin development |
| `ui-cordis` | `@deepseek-ai/dsh-client-ui-cordis` | Cordis dynamic-plugin definition card: the keyed cordis_define tool row with its run/stop switch |

### `feedback/` — 2 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `command-feedback` | `@deepseek-ai/dsh-command-feedback` | Log-only session feedback: the record event, the sessionFeedback Host Remote, and the human-facing slash command |
| `message-feedback` | `@deepseek-ai/dsh-message-feedback` | Canonical Session-log ratings and notes for finalized assistant messages |

### `goal/` — 4 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `command-goal` | `@deepseek-ai/dsh-command-goal` | Human-facing slash command for persisted same-session goals |
| `goal` | `@deepseek-ai/dsh-goal` | Event-sourced same-session goal state and lifecycle service for the DeepSeek Harness |
| `goal-round-driver` | `@deepseek-ai/dsh-goal-round-driver` | Race-fenced same-session goal-round driver |
| `tool-goal` | `@deepseek-ai/dsh-tool-goal` | Model-facing same-session goal tools with execution-time authority checks |

### `guard/` — 2 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `repeat-tool-reminder` | `@deepseek-ai/dsh-repeat-tool-reminder` | Repeat-tool-call guard plugin: advisory reminders when an agent loops on identical tool calls |
| `timeout-policy` | `@deepseek-ai/dsh-tool-call-timeout-policy` | Tool-call timeout policy: a tools/execute wrapper that arms a per-tool deadline on exec.signal and returns TOOL_TIMEOUT when it wins |

### `interaction/` — 6 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `action-cards` | `@deepseek-ai/dsh-action-cards` | Optional action cards below answers: card state, user actions and status notices |
| `commands` | `@deepseek-ai/dsh-commands` | Plugin-owned human command registry for DeepSeek Harness UIs |
| `permission-presets` | `@deepseek-ai/dsh-permission-presets` | User-facing permission presets (ctx.permissionPresets) for the DeepSeek Harness: one product-level Permissions select bundling the sandbox-mode and approval-policy knobs, written through to their own session events |
| `tool-ask-user` | `@deepseek-ai/dsh-tool-ask-user` | Model-facing ask_user_question tool over the ctx.userQuestions seam |
| `user-approval` | `@deepseek-ai/dsh-user-approval` | User-approval seam (ctx.approval) for the DeepSeek Harness: one-shot permission decisions dispatched to composed answerers over the approval/request waterfall, fail-closed by default |
| `user-questions` | `@deepseek-ai/dsh-user-questions` | Abstract user-questions seam (ctx.userQuestions) for asking the human during agent runs |

### `jobs/` — 3 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `jobs` | `@deepseek-ai/dsh-jobs` | Background job registry (ctx.jobs) for the DeepSeek Harness — shared ids, owner isolation, polling, cancellation, and completion listeners for long-running tool work |
| `jobs-local` | `@deepseek-ai/dsh-jobs-local` | Process-local implementation of the DeepSeek Harness background job registry seam |
| `tool-jobs` | `@deepseek-ai/dsh-tool-jobs` | Model-facing background job control tools (job_output, job_list, job_kill) over the ctx.jobs registry |

### `llm/` — 9 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `deepseek-llm-api-extensions` | `@deepseek-ai/dsh-deepseek-llm-api-extensions` | Additive request-field registry for the official DeepSeek LLM API adapter |
| `llm` | `@deepseek-ai/dsh-llm` | Provider-neutral LLM service interface for the DeepSeek Harness |
| `llm-deepseek` | `@deepseek-ai/dsh-llm-deepseek` | DeepSeek Messages adapter |
| `llm-deepseek-account` | `@deepseek-ai/dsh-llm-deepseek-account` | DeepSeek account provider authentication and discovery |
| `llm-deepseek-api-key` | `@deepseek-ai/dsh-llm-deepseek-api-key` | DeepSeek api-key provider authentication and discovery |
| `llm-pi-ai` | `@deepseek-ai/dsh-llm-pi-ai` | pi-ai-backed DeepSeek adapter for the DeepSeek Harness LLM seam (design-verification twin of dsh-llm-deepseek) |
| `llm-retry` | `@deepseek-ai/dsh-llm-retry` | Provider-routed LLM request retry policy for the DeepSeek Harness |
| `plugin-package-inventory-deepseek` | `@deepseek-ai/dsh-plugin-package-inventory-deepseek` | Active Loader-backed plugin package inventory for official DeepSeek LLM API requests |
| `token-meter` | `@deepseek-ai/dsh-token-meter` | Replay-aware token measurement service (ctx.tokenMeter) for the DeepSeek Harness |

### `lsp/` — 3 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `lsp` | `@deepseek-ai/dsh-lsp` | Abstract LSP capability seam (ctx.lsp) for the DeepSeek Harness — language-server provider registry keyed by branded id and extension mapping, order-independent per-query selection, normalized definition/references/implementation/hover requests and results, and the LspError taxonomy |
| `lsp-stdio` | `@deepseek-ai/dsh-lsp-stdio` | Generic stdio language-server provider for the DeepSeek Harness LSP capability seam (ctx.lsp) — spawns configured servers, translates JSON-RPC, and serves transient-open goToDefinition/findReferences/goToImplementation/hover queries in the host filesystem namespace |
| `tool-lsp` | `@deepseek-ai/dsh-tool-lsp` | Model-facing lsp tool over the DeepSeek Harness LSP capability seam (ctx.lsp) — one read-only tool with goToDefinition/findReferences/goToImplementation/hover operations, one-based UTF-16 cursor coordinates, bounded location rendering, and hover normalization |

### `mcp/` — 4 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `mcp-account` | `@deepseek-ai/dsh-mcp-account` | MCP connector accounts on the Plugins page: each connector's OAuth server in the connector account registry, authorized through the MCP manager |
| `mcp-client` | `@deepseek-ai/dsh-mcp-client` | MCP client bridge: connects to MCP servers and registers their tools on ctx.tools |
| `mcp-manager` | `@deepseek-ai/dsh-mcp-manager` | MCP server manager: a settings-driven fleet of mcp-client instances with runtime status, restart, and probe |
| `mcp-resources` | `@deepseek-ai/dsh-mcp-resources` | Scoped MCP resource discovery and reading through shared model tools |

### `plan/` — 1 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `plan-mode` | `@deepseek-ai/dsh-plan-mode` | Logged per-agent plan mode with deployment guidance, a direct slash command, and a user-reviewed exit |

### `preset/` — 3 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `agent-preset` | `@deepseek-ai/dsh-agent-preset` | Declare an Agent capability composition in Cordis YAML |
| `agent-preset-registry` | `@deepseek-ai/dsh-agent-preset-registry` | Declarative Agent preset registry and profile-backed editing |
| `persona` | `@deepseek-ai/dsh-persona` | Composition-authored deployment persona section for the DeepSeek Harness |

### `schedule/` — 2 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `schedule` | `@deepseek-ai/dsh-schedule` | Host-wide durable reminders with shared management and delivery to existing or new Sessions |
| `tool-schedule` | `@deepseek-ai/dsh-tool-schedule` | Model-facing scheduled task tools (schedule_create, schedule_list, schedule_view, schedule_edit) over the Host ctx.schedule service |

### `shell/` — 10 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `bash-local` | `@deepseek-ai/dsh-bash-local` | Local-subprocess implementation of the DeepSeek Harness bash executor seam |
| `bash-sandbox` | `@deepseek-ai/dsh-bash-sandbox` | Sandbox-consuming implementation of the DeepSeek Harness bash executor seam (confines every command via ctx.sandbox, reports denial/enforcement result facts) |
| `pwsh-local` | `@deepseek-ai/dsh-pwsh-local` | Local PowerShell implementation of the DeepSeek Harness bash executor seam |
| `pwsh-sandbox` | `@deepseek-ai/dsh-pwsh-sandbox` | Sandbox-consuming implementation of the DeepSeek Harness PowerShell executor seam (confines every command via ctx.sandbox, reports denial/enforcement result facts) |
| `shell` | `@deepseek-ai/dsh-shell` | Abstract bash executor seam (ctx.shell) for the DeepSeek Harness |
| `shell-env` | `@deepseek-ai/dsh-shell-env` | Tool-independent managed DSH_* shell environment registry |
| `tool-bash` | `@deepseek-ai/dsh-tool-bash` | Model-facing bash tool with optional generic background-job and sandbox-escalation support |
| `tool-bash-persistent` | `@deepseek-ai/dsh-tool-bash-persistent` | Model-facing owner-scoped persistent Bash tool backed by the Harness PTY service |
| `tool-pwsh` | `@deepseek-ai/dsh-tool-pwsh` | Model-facing pwsh tool over the bash executor seam |
| `tool-pwsh-persistent` | `@deepseek-ai/dsh-tool-pwsh-persistent` | Model-facing owner-scoped persistent PowerShell tool backed by the Harness PTY service |

### `skill/` — 5 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `skill` | `@deepseek-ai/dsh-skill` | Agent skill provider registry for the DeepSeek Harness |
| `skill-filesystem` | `@deepseek-ai/dsh-skill-filesystem` | Local filesystem skill provider for the DeepSeek Harness |
| `skill-office` | `@deepseek-ai/dsh-skill-office` | Bundled Word, PowerPoint, and Excel workflows and Office operation guidance |
| `tool-skill` | `@deepseek-ai/dsh-tool-skill` | Model-facing skill loading tool for the DeepSeek Harness |
| `tool-workspace-dependencies` | `@deepseek-ai/dsh-tool-workspace-dependencies` | The load_workspace_dependencies tool: absolute paths into a bundled Python, Node.js, and pnpm payload |

### `subagent/` — 9 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `subagent` | `@deepseek-ai/dsh-subagent` | Abstract subagent seam (ctx.subagents): named-provider registry for delegating to child agents |
| `subagent-acp` | `@deepseek-ai/dsh-subagent-acp` | Out-of-process ACP subagent backend: drives a child agent in a spawned subprocess over the Agent Client Protocol |
| `subagent-claude-code` | `@deepseek-ai/dsh-subagent-claude-code` | One-shot Claude Code subagent provider over the official Agent SDK |
| `subagent-codex` | `@deepseek-ai/dsh-subagent-codex` | One-shot Codex subagent provider over the official app-server protocol |
| `subagent-dsh-sdk` | `@deepseek-ai/dsh-subagent-dsh-sdk` | Out-of-process SDK subagent backend: drives a child DeepSeek Harness runtime subprocess over stdio JSON-RPC through the TypeScript SDK client |
| `subagent-fork-in-process` | `@deepseek-ai/dsh-subagent-fork-in-process` | In-process fork subagent backend: runs a child agent seeded with a prefix of the parent's log |
| `subagent-spawn-in-process` | `@deepseek-ai/dsh-subagent-spawn-in-process` | In-process spawn subagent backend: runs a fresh child agent on ctx.agents |
| `tool-subagent` | `@deepseek-ai/dsh-tool-subagent` | Model-facing subagent delegation tool over the ctx.subagents seam |
| `tool-subagent-control` | `@deepseek-ai/dsh-tool-subagent-control` | Shared messaging, interruption, and child discovery tools for subagents |

### `team/` — 2 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `agent-team` | `@deepseek-ai/dsh-agent-team` | Shared task DAG and change waits for subagent trees |
| `tool-agent-team` | `@deepseek-ai/dsh-tool-agent-team` | Scoped model-facing Agent Teams tools over ctx.agentTeams |

### `todo/` — 1 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `tool-todo` | `@deepseek-ai/dsh-tool-todo` | Model-facing todo_write tool over the DeepSeek Harness event-sourced session log |

### `web/` — 5 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `tool-web` | `@deepseek-ai/dsh-tool-web` | Model-facing web tools (web_search, web_fetch) over the DeepSeek Harness web capability seam (ctx.web) |
| `web` | `@deepseek-ai/dsh-web` | Abstract web access capability seam (ctx.web) for the DeepSeek Harness — search/fetch provider registry, registration-order-independent selection, request/result vocabulary, and the WebError taxonomy |
| `web-deepseek-api` | `@deepseek-ai/dsh-web-deepseek-api` | DeepSeek Search and Fetch API providers for the DeepSeek Harness web capability seam (ctx.web) |
| `web-fetch-http` | `@deepseek-ai/dsh-web-fetch-http` | Anonymous HTTP(S) fetch provider for the DeepSeek Harness web capability seam (ctx.web) |
| `web-search-deepseek` | `@deepseek-ai/dsh-web-search-deepseek` | DeepSeek-backed search provider (native web_search via the Anthropic-compatible API) for the DeepSeek Harness web capability seam (ctx.web) |

### `workflow/` — 3 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `tool-workflow` | `@deepseek-ai/dsh-tool-workflow` | Model-facing workflow tool: run a JavaScript orchestration script over ctx.workflowEngine |
| `workflow` | `@deepseek-ai/dsh-workflow` | Workflow capability seam: ctx.workflowEngine service, run vocabulary, and workflow/* events |
| `workflow-ptc` | `@deepseek-ai/dsh-workflow-ptc` | Workflow orchestration in the shared sandboxed Node PTC runtime |

## Infrastructure

### `api/` — 9 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `gateway` | `@deepseek-ai/dsh-api-gateway` | Typert Remote Host dispatcher and Client API endpoint |
| `job-controller` | `@deepseek-ai/dsh-api-job-controller` | Job Remote observation stream and the reference-counted client job-output service |
| `remote-access` | `@deepseek-ai/dsh-api-remote-access` | Method-level Remote access control for non-owner Peers and the per-Peer access snapshot |
| `remotes` | `@deepseek-ai/dsh-api-remotes` | Remote BFF assembly for application-selected Host capabilities |
| `session-controller` | `@deepseek-ai/dsh-api-session-controller` | Session Remote commands, cold reads, and live control transport |
| `settings-controller` | `@deepseek-ai/dsh-api-settings-controller` | Remote owner for the configuration surfaces over the settings-domain seams |
| `terminal-controller` | `@deepseek-ai/dsh-api-terminal-controller` | Session-owned interactive terminals with shell discovery, screen recovery and typed Remote control |
| `workspace-controller` | `@deepseek-ai/dsh-api-workspace-controller` | Workspace Remote commands and reconnect-safe state transport |
| `workspace-files` | `@deepseek-ai/dsh-api-workspace-files` | Workspace file service and Client resource provider: bounded reads, directory listing, and live metadata over the workspaceFiles Remote namespace |

### `attachment/` — 2 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `attachment` | `@deepseek-ai/dsh-attachment` | Durable immutable attachment storage seam for the DeepSeek Harness |
| `attachment-local` | `@deepseek-ai/dsh-attachment-local` | Private content-addressed DSH_HOME attachment storage |

### `boot/` — 6 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `app-boot` | `@deepseek-ai/dsh-app-boot` | Shared boot glue for the app bins: .env loading, fail-loud Loader guards, snapshot-aware config resolution, and the Loader boot sequence |
| `cmdline` | `@deepseek-ai/dsh-cmdline` | Immutable command-line handoff from a dsh launcher to any app plugin that injects cmdlineArgs |
| `config-editor` | `@deepseek-ai/dsh-config-editor` | Persist plugin configuration through profile patches and Loader reconciliation |
| `hmr` | `@deepseek-ai/dsh-hmr` | Coordinated module and profile configuration hot reload |
| `plugin-manager` | `@deepseek-ai/dsh-plugin-manager` | Current-profile plugin and bundle management shared by dsh CLI, Web and agent tools |
| `plugin-market` | `@deepseek-ai/dsh-plugin-market` | Configured plugin market indexes for the Web Discover page and the plugin_market agent tool |

### `bundle/` — 6 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `acp-app` | `@deepseek-ai/dsh-acp-app` | The dsh ACP profile bundle: automation-only JSON-RPC stdio and process lifecycle over dsh-base |
| `base` | `@deepseek-ai/dsh-base` | The shared dsh core as a profile bundle: the first patch layer of base-backed profiles, inserting core rows over the empty profile root |
| `headless` | `@deepseek-ai/dsh-headless` | The dsh one-shot bundle: a direct core Agent/Session runner over dsh-base with no Host, HTTP, or browser layer |
| `sdk-app` | `@deepseek-ai/dsh-sdk-app` | The dsh SDK profile bundle: stdio JSON-RPC serving and process lifecycle over dsh-base |
| `sdk-minimal` | `@deepseek-ai/dsh-sdk-minimal` | The standalone minimal SDK profile bundle: JSON-RPC, one DeepSeek adapter, persistent shell, and JSONL sessions |
| `web-app` | `@deepseek-ai/dsh-web-app` | The dsh browser-surface bundle: the web patch layer over dsh-base plus the runtime glue plugin (frontend dist serving, bash runtime variables, URL line) |

### `client/` — 80 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `config` | `@deepseek-ai/dsh-client-config` | Types of browser-synced plugin configuration |
| `connection` | `@deepseek-ai/dsh-client-connection` | Authenticated RPC transport and generation lifecycle |
| `file-upload` | `@deepseek-ai/dsh-client-file-upload` | Agent-scoped browser file upload, streaming intake, and staged receipt service |
| `hmr` | `@deepseek-ai/dsh-client-hmr` | Web client graph and rebuilt-bundle delivery over an authenticated Remote stream |
| `locale` | `@deepseek-ai/dsh-client-locale` | Locale plugin: Host-backed preference, extensible language catalog, browser fallback, and typed built-in dictionaries |
| `modules` | `@deepseek-ai/dsh-client-modules` | Client module system, dual-face: node half composes the __DSH_BOOT__ entry graph (incremental dsh.client scan, bundle route, index tap, webPlugins service); browser half is the lazy-CJS module table the vendored cordis Loader consumes as its internal seam |
| `product-analytics` | `@deepseek-ai/dsh-client-product-analytics` | Desktop product event collection and authenticated Host reporting |
| `remote-connection` | `@deepseek-ai/dsh-client-remote-connection` | QR login, private login links, and owner-approved browser pairing |
| `resources` | `@deepseek-ai/dsh-client-resources` | Unified client resource model: protocol-registered providers turn URL addresses into live values, consumed through the useResource global standard hook |
| `script-realm` | `@deepseek-ai/dsh-client-script-realm` | Direct-reference script environments and Cordis-owned provider registration |
| `script-realm-iframe` | `@deepseek-ai/dsh-client-script-realm-iframe` | Optional iframe ScriptRealm provider |
| `shortcuts` | `@deepseek-ai/dsh-client-shortcuts` | Application keyboard command registry and physical-key routing |
| `store` | `@deepseek-ai/dsh-client-store` | React-free observable and snapshot-store contracts with the shared Zustand/Immer engine |
| `ui-account-notifications` | `@deepseek-ai/dsh-client-ui-account-notifications` | Display account notifications and refresh localized content |
| `ui-action-cards` | `@deepseek-ai/dsh-client-ui-action-cards` | Action cards below completed answers: the shared card frame, kind bodies and the layer that hides the answer blocks offering them |
| `ui-agent-preset` | `@deepseek-ai/dsh-client-ui-agent-preset` | Agent-preset surfaces: the default for later sessions, this session's seat, and the composition editor |
| `ui-agent-team` | `@deepseek-ai/dsh-client-ui-agent-team` | Web shared task board for a subagent tree |
| `ui-approval` | `@deepseek-ai/dsh-client-ui-approval` | Approval composer takeover over the scoped Remote Event waterfall |
| `ui-attachment` | `@deepseek-ai/dsh-client-ui-attachment` | Dynamic attachment presentation plugin for conversation input, message-image, and trajectory image slots |
| `ui-brand-official` | `@deepseek-ai/dsh-client-ui-brand-official` | Official DeepSeek Harness brand artwork and click-triggered home background |
| `ui-chat` | `@deepseek-ai/dsh-client-ui-chat` | Chat Conversation target, node definitions, renderers, and details surface |
| `ui-commands` | `@deepseek-ai/dsh-client-ui-commands` | Client command surface: global directory cache, '/' source, three command UI kinds, popupSelect registry |
| `ui-connector-account` | `@deepseek-ai/dsh-client-ui-connector-account` | Connector account surfaces: the Host registry CLI app plugins and MCP connectors register their accounts with, and the Plugins page section, title tag, activation prompt, and notices it serves over one Remote |
| `ui-context-menu` | `@deepseek-ai/dsh-client-ui-context-menu` | Typed, plugin-extensible context menus with captured targets and shared Web presentation |
| `ui-conversation` | `@deepseek-ai/dsh-client-ui-conversation` | Target-neutral Conversation assembly, shell, composer, queue, and view navigation |
| `ui-creation-recommendations` | `@deepseek-ai/dsh-client-ui-creation-recommendations` | Body of the personalized page card: location choice, creation progress, Undo and Restore |
| `ui-deliverables` | `@deepseek-ai/dsh-client-ui-deliverables` | Changed-files card with per-file comparison tabs, delivery cards, and clickable final-response file references for Web |
| `ui-directory-picker-browse` | `@deepseek-ai/dsh-client-ui-directory-picker-browse` | In-app directory browsing surface: the workspace directory-flow owner rendering the host's listing and creation primitives |
| `ui-directory-picker-native` | `@deepseek-ai/dsh-client-ui-directory-picker-native` | Native directory-picker surface: the renderless workspace directory-flow occupant driving the local Desktop or Host OS chooser |
| `ui-dockkit` | `@deepseek-ai/dsh-client-ui-dockkit` | Docking layout kit: split-tree engine with invertible operations, and the React components that render and drive it (zero cordis) |
| `ui-entry-customization` | `@deepseek-ai/dsh-client-ui-entry-customization` | Customize plugin entries in the left sidebar, conversation views, and right sidebar, and quickly create new plugins. |
| `ui-file-actions` | `@deepseek-ai/dsh-client-ui-file-actions` | Original-file saving and image clipboard actions for Web and Desktop |
| `ui-file-drag` | `@deepseek-ai/dsh-client-ui-file-drag` | Application-owned file drag transfers and localized failure feedback |
| `ui-goal` | `@deepseek-ai/dsh-client-ui-goal` | Session goal surface: GoalBar docked above the composer, read from the goal session projection |
| `ui-input-trigger` | `@deepseek-ai/dsh-client-ui-input-trigger` | Input trigger pipeline: '/' and '@' detection, candidate menu, pick routing to registered sources |
| `ui-jobs` | `@deepseek-ai/dsh-client-ui-jobs` | Session panel background-job list with on-demand streaming record panels |
| `ui-layout` | `@deepseek-ai/dsh-client-ui-layout` | Shell plugin: three-column AppFrame with drag handles, ctx.layout viewing-state service (navigation + panels) |
| `ui-message-feedback` | `@deepseek-ai/dsh-client-ui-message-feedback` | The Web feedback surface: per-message Like/Dislike in the assistant-message action strip and the feedback dialog behind both ratings and /feedback, backed by the messageFeedback and sessionFeedback Host Remotes |
| `ui-model-selection` | `@deepseek-ai/dsh-client-ui-model-selection` | Model selection over the shared model catalog, Session projection, and session.selectModel |
| `ui-open-in-app` | `@deepseek-ai/dsh-client-ui-open-in-app` | Session application submenus and native opening controls for directories and previewed files |
| `ui-permission-presets` | `@deepseek-ai/dsh-client-ui-permission-presets` | Permission surfaces: a new-session default in General settings and a current-session /permission popup over the permissions projection |
| `ui-plan` | `@deepseek-ai/dsh-client-ui-plan` | Plan mode controls, persistent transcript plan cards, and sidebar Markdown previews |
| `ui-plugin-manager` | `@deepseek-ai/dsh-client-ui-plugin-manager` | Plugin management for the dsh web client: the sidebar Plugins panel installs, enables, disables, retries, and composes installed plugin packages |
| `ui-plugin-market` | `@deepseek-ai/dsh-client-ui-plugin-market` | Discover tab of the dsh web Plugins page: browse configured plugin market indexes and install their bundles |
| `ui-plugin-recommendations` | `@deepseek-ai/dsh-client-ui-plugin-recommendations` | Official plugin card body with catalog text and enabling |
| `ui-primitives` | `@deepseek-ai/dsh-client-ui-primitives` | Pure React atoms for the dsh web UI: controls, icons, markdown, and JSON inspectors (zero cordis) |
| `ui-reference` | `@deepseek-ai/dsh-client-ui-reference` | Unified Web @file and @session reference source |
| `ui-renderer` | `@deepseek-ai/dsh-client-ui-renderer` | Browser UI renderer: React slot bindings, ctx.uiRenderer, and the assembled application root |
| `ui-responsive` | `@deepseek-ai/dsh-client-ui-responsive` | Window media-query answers and mobile-device detection for every Web Client Slot component |
| `ui-schedule` | `@deepseek-ai/dsh-client-ui-schedule` | Host task management page and Session reminder catalog |
| `ui-secret-mask` | `@deepseek-ai/dsh-client-ui-secret-mask` | Web display masking for recognized credentials in sent user text |
| `ui-session` | `@deepseek-ai/dsh-client-ui-session` | Session Controller adapter for React and session-scoped slots |
| `ui-session-panel` | `@deepseek-ai/dsh-client-ui-session-panel` | Floating Session panel opened from the Session header, composed of sections that plugins register |
| `ui-session-status` | `@deepseek-ai/dsh-client-ui-session-status` | Client Session status table over Host reading records: running state, the effective pending interaction, and read or unread reminders shared by clients of one Host |
| `ui-settings` | `@deepseek-ai/dsh-client-ui-settings` | Settings domain base plugin: shared configuration forms and the canonical settings slot-type contract |
| `ui-settings-account` | `@deepseek-ai/dsh-client-ui-settings-account` | Manage DeepSeek login and open Platform billing pages |
| `ui-settings-agent-loop` | `@deepseek-ai/dsh-client-ui-settings-agent-loop` | Settings page of the agent loop on the dsh web client's Plugins page: the parallel tool-call cap of the agent-loop namespace |
| `ui-settings-general` | `@deepseek-ai/dsh-client-ui-settings-general` | Settings ownerless-copy and product onboarding plugin: the General section, shell trigger/header chrome content, settings dictionaries, and the versioned welcome notice |
| `ui-settings-models` | `@deepseek-ai/dsh-client-ui-settings-models` | Models settings and shared product-onboarding dialogs over existing settings and credential joins |
| `ui-settings-session-log` | `@deepseek-ai/dsh-client-ui-settings-session-log` | General settings control for Session-log upload with DeepSeek API requests |
| `ui-settings-shell` | `@deepseek-ai/dsh-client-ui-settings-shell` | Settings page of the shell executor on the dsh web client's Plugins page: the command timeout and the per-stream output cap of the shell namespace |
| `ui-settings-subagent` | `@deepseek-ai/dsh-client-ui-settings-subagent` | Settings page of Subagent delegation on the dsh web client's Plugins page: recursion depth, parallel capacity, the default Subagent model, and the models agents may choose for subagents |
| `ui-settings-web-search` | `@deepseek-ai/dsh-client-ui-settings-web-search` | Settings page for web search and fetch on the dsh web client's Plugins page: the Search and Fetch provider menus, the DeepSeek Search API result count, DeepSeek Search and Fetch API billing, and legacy Messages search settings |
| `ui-shortcuts` | `@deepseek-ai/dsh-client-ui-shortcuts` | Keyboard shortcut reference, recording, and local preference editing |
| `ui-sidebar` | `@deepseek-ai/dsh-client-ui-sidebar` | Sidebar plugin: session multi-level tree, search, grouping, state dots |
| `ui-sidebar-browser` | `@deepseek-ai/dsh-client-ui-sidebar-browser` | Sandboxed Web browser tabs for the right Sidebar |
| `ui-sidebar-documentpreview` | `@deepseek-ai/dsh-client-ui-sidebar-documentpreview` | Extensible Sidebar previews for Office documents, spreadsheets, Markdown, code, images, PDF, HTML, and plain text |
| `ui-sidebar-files` | `@deepseek-ai/dsh-client-ui-sidebar-files` | The workspace files page and one workspace directory tree per pane beside docked and floating file previews, listed lazily over the workspaceFiles Remote namespace |
| `ui-sidebar-right` | `@deepseek-ai/dsh-client-ui-sidebar-right` | Right Sidebar: the docking surface's session-bound state, its panel and header expand control, and the navigation service over it |
| `ui-sidebar-terminal` | `@deepseek-ai/dsh-client-ui-sidebar-terminal` | Interactive shell tabs for the right Sidebar |
| `ui-skill` | `@deepseek-ai/dsh-client-ui-skill` | Web skill references and the dedicated skill tool row |
| `ui-slots` | `@deepseek-ai/dsh-client-ui-slots` | Slot registry pure core: typed ordinary Slots and reusable Component Factories, derived props, Store seats, and renderer installation |
| `ui-subagent` | `@deepseek-ai/dsh-client-ui-subagent` | Subagent conversation catalog, continuation routing UI, and '@' reference source |
| `ui-theme` | `@deepseek-ai/dsh-client-ui-theme` | Theme plugin: Host bootstrap for the pre-plugin palette; ThemeRuntime for light/dark/system state and icon replacements; --dsw-* token styles and Appearance settings row |
| `ui-tool` | `@deepseek-ai/dsh-client-ui-tool` | Client Tool call-tree renderer and keyed per-tool presentation slot |
| `ui-trajectory` | `@deepseek-ai/dsh-client-ui-trajectory` | Trajectory event ledger and timing overview with live tool-result inspection |
| `ui-user-questions` | `@deepseek-ai/dsh-client-ui-user-questions` | Web ask_user_question composer takeover and plan-review presentation UI |
| `ui-workflow-run` | `@deepseek-ai/dsh-client-ui-workflow-run` | Durable workflow-run Conversation Node and nested member disclosure for dsh web |
| `ui-workspace` | `@deepseek-ai/dsh-client-ui-workspace` | Workspace picker plugin: one WorkspacePicker registered into the sidebar and empty-state workspace slots |
| `web` | `@deepseek-ai/dsh-client-web` | Web boot kernel: static module table, Cordis loader, framework-free boot page, and UI-renderer handoff |

### `core/` — 10 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `agent` | `@deepseek-ai/dsh-agent` | Agent interface, registry, initiator scope, and event vocabulary for the DeepSeek Harness |
| `agent-default-model` | `@deepseek-ai/dsh-agent-default-model` | Default model selection shared by Agent entry points |
| `agent-loop` | `@deepseek-ai/dsh-agent-loop` | The concrete agent loop plugin for the DeepSeek Harness |
| `agent-tool-presentation` | `@deepseek-ai/dsh-agent-tool-presentation` | Deprecated tool presentation selector; use dsh-tool-registry-native or dsh-tool-registry-ptc directly |
| `scope` | `@deepseek-ai/dsh-scope` | Scoped-context registration primitive (scope tags, scope-filtered event dispatch) for the DeepSeek Harness |
| `session` | `@deepseek-ai/dsh-session` | Event-sourced session store for the DeepSeek Harness |
| `system-prompt` | `@deepseek-ai/dsh-system-prompt` | System prompt assembly registry for the DeepSeek Harness |
| `tool-registry-native` | `@deepseek-ai/dsh-tool-registry-native` | Native tool registry plugin |
| `tool-registry-ptc` | `@deepseek-ai/dsh-tool-registry-ptc` | PTC program execution, tool bindings, and generated SDK prompts |
| `tools` | `@deepseek-ai/dsh-tools` | Tool registry and execution pipeline for the DeepSeek Harness |

### `credentials/` — 3 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `authorization` | `@deepseek-ai/dsh-authorization` | Authorization seam (ctx.authorization): plugin-owned flows that obtain a credential through a conversation with the human |
| `credentials` | `@deepseek-ai/dsh-credentials` | Abstract credential seam (ctx.credentials): settings carry references to secrets, providers own the values |
| `credentials-local` | `@deepseek-ai/dsh-credentials-local` | File-backed credentials provider ($DSH_HOME/.env under the live process environment) for the DeepSeek Harness |

### `fs/` — 8 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `fs` | `@deepseek-ai/dsh-fs` | Abstract filesystem capability seam (ctx.fs) for the DeepSeek Harness — vocabulary types, the FileSystem service (text IO + optional version-guarded atomic mutations), and the fs/* policy event vocabulary |
| `fs-local` | `@deepseek-ai/dsh-fs-local` | Local-filesystem implementation of the DeepSeek Harness filesystem seam (ctx.fs) |
| `fs-observation-policy` | `@deepseek-ai/dsh-fs-observation-policy` | File-context policy plugin for the DeepSeek Harness — observed-state, read-before-edit, and version-guarded write/edit added over the ctx.fs provider seam through the fs/* event gate (no service API) |
| `fs-patch` | `@deepseek-ai/dsh-fs-patch` | Pure Codex-style patch parser and LF text updater with structured match failures |
| `fs-sandbox` | `@deepseek-ai/dsh-fs-sandbox` | Sandbox-enforcing implementation of the DeepSeek Harness filesystem seam: fences write/edit by the per-call sandbox mode (read-only denies mutation, workspace-write contains it to the workspace + temp roots) while reads pass through |
| `tool-fs` | `@deepseek-ai/dsh-tool-fs` | Model-facing filesystem tools (read, write, edit) over the DeepSeek Harness filesystem seam (ctx.fs) |
| `tool-fs-search` | `@deepseek-ai/dsh-tool-fs-search` | Model-facing filesystem discovery tools (glob, grep) backed by the packaged ripgrep binary (@vscode/ripgrep) |
| `tool-str-replace-editor` | `@deepseek-ai/dsh-tool-str-replace-editor` | Model-facing view, create, literal replace, and line insert tool over the Harness filesystem service |

### `host/` — 11 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `authentication-desktop` | `@deepseek-ai/dsh-host-authentication-desktop` | Desktop private-channel authentication provider |
| `authentication-token` | `@deepseek-ai/dsh-host-authentication-token` | Default token authentication provider and HTTP cookie exchange |
| `directory-picker` | `@deepseek-ai/dsh-host-directory-picker` | Abstract workspace-directory picking seam (ctx.directoryPicker) for the DeepSeek Harness web GUI host |
| `directory-picker-auto` | `@deepseek-ai/dsh-host-directory-picker-auto` | Adaptive chooser of the directory-picker seam: resolves the host situation at boot and mounts the native or browse backend for the DeepSeek Harness web GUI host |
| `directory-picker-browse` | `@deepseek-ai/dsh-host-directory-picker-browse` | In-app browsing backend of the directory-picker seam (listing/creation primitives over the host filesystem) |
| `directory-picker-native` | `@deepseek-ai/dsh-host-directory-picker-native` | Native-OS-chooser backend of the directory-picker seam for the DeepSeek Harness web GUI host |
| `frontend-static` | `@deepseek-ai/dsh-host-frontend-static` | SPA dist server for the Web shell: owns the webserver fallback seat, serving explicit index entries and static assets with traversal rejection and 404 misses |
| `open-in-app` | `@deepseek-ai/dsh-host-open-in-app` | Host half of open-in-app: resolved application catalog, icons, and the launch endpoint as three webServer routes |
| `plugin-inventory` | `@deepseek-ai/dsh-host-plugin-inventory` | Read-only Remote projection of current Cordis Loader plugin state |
| `product-telemetry-otel` | `@deepseek-ai/dsh-host-product-telemetry-otel` | Explicit product usage events exported through OpenTelemetry HTTP logs |
| `webserver` | `@deepseek-ai/dsh-host-webserver` | Web route-registration plugin: HTTP and upgrade routes, per-Peer index transform taps, and static dist fallback |

### `identity/` — 1 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `anonymous-user-id` | `@deepseek-ai/dsh-anonymous-user-id` | Shared anonymous user identity for DeepSeek Harness telemetry and feedback correlation |

### `ptc-runtime/` — 2 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `ptc-runtime` | `@deepseek-ai/dsh-ptc-runtime` | Abstract PTC execution seam (ctx.ptcRuntime) for the DeepSeek Harness |
| `ptc-runtime-node` | `@deepseek-ai/dsh-ptc-runtime-node` | Node PTC execution with async function, REPL, scoped REPL and VM Script evaluators and optional retained state |

### `sandbox/` — 4 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `sandbox` | `@deepseek-ai/dsh-sandbox` | Abstract process-sandbox seam (ctx.sandbox) for the DeepSeek Harness: same-world confinement vocabulary and the SandboxProvider contract |
| `sandbox-local` | `@deepseek-ai/dsh-sandbox-local` | Local process-sandbox backends for the DeepSeek Harness sandbox seam: bwrap, the npm-distributed landlock-run launcher, macOS Seatbelt, or the Windows ACL restricted-token runner — functionally probed, fail-closed |
| `sandbox-policy` | `@deepseek-ai/dsh-sandbox-policy` | Per-call sandbox policy resolver and current model context: deployment fallbacks plus each session's mode and workspace root, shared by every enforcing capability family |
| `sandbox-windows-acl` | `@deepseek-ai/dsh-sandbox-windows-acl` | Windows ACL write-restriction sandbox backend (restricted-token spawn with capability-SID write allowlist) for the DeepSeek Harness sandbox seam |

### `sdk/` — 3 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `client` | `@deepseek-ai/dsh-sdk-client` | TypeScript client SDK for driving a DeepSeek Harness runtime subprocess over stdio JSON-RPC: the DeepSeekHarness high-level turns API and the lower-level HarnessClient |
| `protocol` | `@deepseek-ai/dsh-sdk-protocol` | Shared wire protocol for the DeepSeek Harness SDK runtime: the newline-delimited JSON-RPC stdio transport and the named request, result, and notification types spoken between the runtime server and SDK clients |
| `server` | `@deepseek-ai/dsh-sdk-jsonrpc-server` | Stdio JSON-RPC server plugin for out-of-process DeepSeek Harness SDK clients |

### `session/` — 23 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `message-quotes` | `@deepseek-ai/dsh-message-quotes` | Selected-text quotation and Markdown blockquote presentation |
| `session-checkpoint-policy` | `@deepseek-ai/dsh-session-checkpoint-policy` | Semantic session durability checkpoints before model requests and tool side effects |
| `session-format` | `@deepseek-ai/dsh-session-format` | Streaming adjacent Session format migration machinery |
| `session-format-catalog` | `@deepseek-ai/dsh-session-format-catalog` | Build-static first-party Session format codec and migration catalog |
| `session-format-v0-to-v1` | `@deepseek-ai/dsh-session-format-v0-to-v1` | Frozen released-v0 Session codec and identity migration to v1 |
| `session-format-v1-to-v2` | `@deepseek-ai/dsh-session-format-v1-to-v2` | Frozen released-v1 Session codec and assistant-stream migration to v2 |
| `session-format-v2-to-v3` | `@deepseek-ai/dsh-session-format-v2-to-v3` | Streaming system-prompt, canonical-envelope and PTC migration into V3 |
| `session-format-v3-to-v4` | `@deepseek-ai/dsh-session-format-v3-to-v4` | Streaming tool-role migration and delivery validation from Session V3 to V4 |
| `session-log-deepseek` | `@deepseek-ai/dsh-session-log-deepseek` | Incremental lossless session-log request extension for the official DeepSeek LLM API |
| `session-persistence` | `@deepseek-ai/dsh-session-persistence` | Abstract durable session persistence seam (ctx.sessionPersistence) for the DeepSeek Harness |
| `session-persistence-jsonl` | `@deepseek-ai/dsh-session-persistence-jsonl` | JSONL durable session persistence backend for the DeepSeek Harness |
| `session-persistence-sqlite` | `@deepseek-ai/dsh-session-persistence-sqlite` | SQLite Session event storage backend for the DeepSeek Harness |
| `session-projection` | `@deepseek-ai/dsh-session-projection` | Session-projection seam: the merge-extensible projection type table, the provider contract, and the ctx.sessionProjections registry serving whole current values of log-derived per-session state |
| `session-projection-cache` | `@deepseek-ai/dsh-session-projection-cache` | Persisted projection cache (ctx.sessionProjectionCache): durable per-session checkpoint records on the session_projcache storage domain (per-record layout), throttled write-behind, and the cached listing read |
| `session-stats` | `@deepseek-ai/dsh-session-stats` | Whole-log conversation counts and wall times projection (sessionStats) for the DeepSeek Harness |
| `session-telemetry` | `@deepseek-ai/dsh-session-telemetry` | SessionTelemetryBackend seam for the DeepSeek Harness: session-event capture, projection, redaction, and handoff to a reporting backend |
| `session-telemetry-otel` | `@deepseek-ai/dsh-session-telemetry-otel` | Feedback-authorized Session logs over byte-bounded OpenTelemetry HTTP requests |
| `session-title` | `@deepseek-ai/dsh-session-title` | Log-backed session title service and provider registry for the DeepSeek Harness |
| `session-title-first-prompt-llm` | `@deepseek-ai/dsh-session-title-first-prompt-llm` | First-message LLM provider plugin for DeepSeek Harness session titles |
| `session-title-llm` | `@deepseek-ai/dsh-session-title-llm` | Shared LLM generation policy for DeepSeek Harness session-title providers |
| `session-turn-outline` | `@deepseek-ai/dsh-session-turn-outline` | Whole-log turn outline projection (turnOutline) for the DeepSeek Harness |
| `tool-session-control` | `@deepseek-ai/dsh-tool-session-control` | Send model-authored messages to ordinary Web Sessions with acceptance receipts |
| `working-directory` | `@deepseek-ai/dsh-working-directory` | Session working directories with durable changes and model context |

### `session-query/` — 4 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `session-log-export` | `@deepseek-ai/dsh-session-log-export` | Web Session-log ZIP export and Session Markdown copy |
| `session-query` | `@deepseek-ai/dsh-session-query` | Combined session query service contract with concrete reads, traces, and filters |
| `session-query-sqlite` | `@deepseek-ai/dsh-session-query-sqlite` | Concrete ctx.sessionQuery backend with SQLite FTS5 search |
| `tool-session-list` | `@deepseek-ai/dsh-tool-session-list` | Read-only paginated Workspace and Session metadata tools |

### `settings/` — 1 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `settings` | `@deepseek-ai/dsh-settings` | Abstract user-settings seam (ctx.settings) for the DeepSeek Harness |

### `shared-texture/` — 1 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `shared-texture` | `@deepseek-ai/dsh-shared-texture` | Host and Client shared-texture Cordis services (ctx.sharedTexture) and renderer bridge types |

### `spill/` — 3 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `spill` | `@deepseek-ai/dsh-spill` | Abstract spill storage seam (ctx.spillStore) for the DeepSeek Harness — save oversized tool text and return a retrieval locator |
| `spill-local` | `@deepseek-ai/dsh-spill-local` | Local-filesystem implementation of the DeepSeek Harness spill storage seam (private session-scoped files) |
| `spill-policy` | `@deepseek-ai/dsh-spill-policy` | Token-budgeted tool-result retention with recoverable text and image paths |

### `ssh/` — 5 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `fs-ssh` | `@deepseek-ai/dsh-fs-ssh` | Filesystem provider over the shared POSIX SSH helper |
| `sandbox-ssh` | `@deepseek-ai/dsh-sandbox-ssh` | Remote POSIX sandbox argv provider over the shared SSH helper |
| `ssh` | `@deepseek-ai/dsh-ssh` | Shared OpenSSH connection and versioned POSIX remote helper |
| `ssh-helper-runtime` | `@deepseek-ai/dsh-ssh-helper-runtime` | Private executable carrier for the POSIX SSH helper and managed workers |
| `subprocess-ssh` | `@deepseek-ai/dsh-subprocess-ssh` | Subprocess and terminal provider over the shared POSIX SSH helper |

### `storage/` — 4 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `storage` | `@deepseek-ai/dsh-storage` | Storage hub (ctx.storage): named backend registry plus mounted data-form facilities for the DeepSeek Harness |
| `storage-domain` | `@deepseek-ai/dsh-storage-domain` | Domain data form (ctx.storage.domain): schema-validated, event-emitting KV domains over storage backends for the DeepSeek Harness |
| `storage-json` | `@deepseek-ai/dsh-storage-json` | JSON file KV storage backend for the DeepSeek Harness storage hub |
| `storage-sqlite` | `@deepseek-ai/dsh-storage-sqlite` | SQLite storage backend (kv facet) for the DeepSeek Harness storage hub |

### `subprocess/` — 3 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `subprocess` | `@deepseek-ai/dsh-subprocess` | Subprocess seam (ctx.subprocess) for the DeepSeek Harness — managed process groups, bounded spill-backed output, and escalated kills behind one abstract service |
| `subprocess-local` | `@deepseek-ai/dsh-subprocess-local` | Local-subprocess implementation of the DeepSeek Harness subprocess seam |
| `win32-process` | `@deepseek-ai/dsh-win32-process` | Shared low-level Win32 process, stdio, and Job Object primitives |

### `telemetry/` — 1 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `otel` | `@deepseek-ai/dsh-otel` | Cordis service for independent ordinary-event and byte-bounded Session-log OTLP channels |

### `terminal/` — 2 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `terminal` | `@deepseek-ai/dsh-terminal` | Persistent PTY session seam for the DeepSeek Harness — owner-scoped ids, backend registry, interactive sends, reads, signals, and awaited cleanup |
| `terminal-bash` | `@deepseek-ai/dsh-terminal-bash` | Persistent shell PTY backend over the DeepSeek Harness subprocess terminal primitive |

### `typert/` — 4 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `generator` | `@deepseek-ai/dsh-typert-generator` | TypeScript project analyzer and model-driven Typert artifact generator |
| `loader` | `@deepseek-ai/dsh-typert-loader` | Loader integration for generated Typert package contributions |
| `protocol` | `@deepseek-ai/dsh-typert-protocol` | Compiler-independent Remote metadata and Typert provider protocols |
| `registry` | `@deepseek-ai/dsh-typert-registry` | Runtime registry for generated package reflection and Zod schemas |

### `workspace/` — 1 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `workspace` | `@deepseek-ai/dsh-workspace` | Workspace entity registry (ctx.workspaceRegistry): durable workspace records with validated session attachment over the domain data form for the DeepSeek Harness |

## Shared

### `util/` — 24 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `atomic-write` | `@deepseek-ai/dsh-atomic-write` | Atomic file replacement: exclusive-create random-suffix temp + rename carrying the caller-stated permissions (writeFileAtomic) |
| `brand` | `@deepseek-ai/dsh-brand` | Stateless branded primitive types for the DeepSeek Harness |
| `chunked-list` | `@deepseek-ai/dsh-chunked-list` | Persistent append-only chunked lists with bounded copying and JSON checkpoint validation |
| `code-language` | `@deepseek-ai/dsh-util-code-language` | Single file-extension to syntax-highlighting language table shared by Client code surfaces and the Host read card |
| `crypto` | `@deepseek-ai/dsh-util-crypto` | Zero-dependency browser-safe UUID and byte-encoding helpers |
| `deque` | `@deepseek-ai/dsh-deque` | Zero-dependency circular deque with amortized constant-time end operations and bounded vacant storage |
| `error` | `@deepseek-ai/dsh-error` | Dependency-free HarnessError base class with a stable machine-routable code for the DeepSeek Harness |
| `file-drag` | `@deepseek-ai/dsh-util-file-drag` | Shared file drag names and native transfer requests |
| `home-paths` | `@deepseek-ai/dsh-home-paths` | Shared filesystem path helpers for the DeepSeek Harness |
| `http-proxy` | `@deepseek-ai/dsh-http-proxy` | Process-wide outbound HTTP proxy policy for DeepSeek Harness: resolve it from the launch environment and install it as undici's global dispatcher |
| `launch-environment` | `@deepseek-ai/dsh-launch-environment` | Immutable DeepSeek Harness launch environment that records which layer supplied each value |
| `lazy-require` | `@deepseek-ai/dsh-lazy-require` | Caller-relative, success-cached lazy loading for CommonJS-compatible Host dependencies |
| `native-command` | `@deepseek-ai/dsh-native-command` | Host-native command and path-opening utilities with shell-free execution, cancellation, desktop detection, and WSL handoff |
| `official-bundles` | `@deepseek-ai/dsh-official-bundles` | Installation-owned lists of official dsh bundles (shipped profile templates, optional, on-demand, connector, and retired bundles) and the plugin manager's protected and presented packages |
| `output-retention` | `@deepseek-ai/dsh-output-retention` | Zero-dependency bounded-retention primitive: ItemRetainer/TextRetainer + neutral notice helpers (what did we keep, what did we omit) |
| `package-manifest` | `@deepseek-ai/dsh-package-manifest` | Shared type declarations for package.json.dsh configuration fields |
| `plugin-detail` | `@deepseek-ai/dsh-plugin-detail` | Plugin detail documents: meta.detail or README selection, image paths, and local and npm CDN file sources |
| `plugin-market-index` | `@deepseek-ai/dsh-plugin-market-index` | Plugin market index format 1: JSON validation, relative icon resolution, and pinned install arguments |
| `ripgrep` | `@deepseek-ai/dsh-util-ripgrep` | Packaged ripgrep resolution and subprocess streaming helpers |
| `text-search` | `@deepseek-ai/dsh-util-text-search` | Multilingual fuzzy filtering for in-memory search lists |
| `time` | `@deepseek-ai/dsh-util-time` | Strict instant and IANA zone parsing, millisecond spans, and bounded Cron/RRULE recurrence arithmetic |
| `timeout` | `@deepseek-ai/dsh-timeout` | Zero-dependency timeout/deadline primitive: clampTimeout, deadline, timeoutOf, TimeoutReason (timing + classification only, no termination) |
| `values` | `@deepseek-ai/dsh-util-values` | Duplicate-install-safe value primitives for the DeepSeek Harness |
| `workspace-path` | `@deepseek-ai/dsh-util-workspace-path` | Browser-safe Workspace path and display helpers |

## Test

### `test-support/` — 8 package(s)

| Package | npm name | Purpose |
| --- | --- | --- |
| `agent-loop-testkit` | `@deepseek-ai/dsh-agent-loop-testkit` | Prerequisite mounting, production AgentLoop drivers, and Inbox stubs for tests |
| `client-runtime` | `@deepseek-ai/dsh-client-test-runtime` | Browser test runtimes: a jsdom slot bench with test-owned Session and Workspace doubles, and a whole-client tier that boots the web roster through the production bootClient over an endpoint-named Remote mock |
| `llm-mock-server` | `@deepseek-ai/dsh-llm-mock-server` | Scriptable Messages HTTP/SSE fault server for LLM recovery tests |
| `llm-replay` | `@deepseek-ai/dsh-llm-replay` | Replay LLM plugin: short-circuits llm/stream with model chunks reconstructed from a recorded session JSONL (keyless snapshot tests) |
| `loader-smoke` | `@deepseek-ai/dsh-loader-smoke` | Shared subprocess and direct-agent harness for keyless real-Loader example smoke tests |
| `remote-mock` | `@deepseek-ai/dsh-remote-mock` | Endpoint-named mock for Typert Remote traffic: unary answers and stream scripts per <namespace>/<method>, live stream control, a log, and the Connection carrier face whole-client specs install |
| `session-snapshot` | `@deepseek-ai/dsh-session-snapshot` | Session-log snapshot core with an ACP protocol adapter, expected-output normalization, and fixture invariants |
| `tool-testkit` | `@deepseek-ai/dsh-tool-testkit` | Tool definition and execution fixtures for tests and benchmarks |

## Applications (`apps/*`)

| App | npm name | Purpose |
| --- | --- | --- |
| `apps/cli` | `@deepseek-ai/dsh` | dsh CLI: profile launch, plugin management, and configuration inspection |
| `apps/desktop` | `@deepseek-ai/dsh-desktop` | Electron desktop shell for a bundled dsh runtime and external plugins |
| `apps/desktop-host` | `@deepseek-ai/dsh-desktop-host` | Private Node-mode host process for the Electron desktop application |
| `apps/desktop-publisher` | `@deepseek-ai/dsh-desktop-publisher` | Private Desktop release metadata, rollout and website publisher |
| `apps/plugin-market-generator` | `@deepseek-ai/dsh-plugin-market-generator` | Reference generator of plugin market index files from a list of npm packages and Git repositories |
| `apps/web` | `@deepseek-ai/dsh-web-frontend` | Web application entry: vite build over the @deepseek-ai/dsh-client-web shell library; dist/ served by apps/cli's dsh web |
