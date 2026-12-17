# am-cli (the `am` CLI and MCP server)

Read with the root `CLAUDE.md`.

## Entry flow

`am` (`crates/am-cli/src/main.rs`) first checks `argv[1] == "hook-event"` and, if so, calls `am_hook::run_hook_event` **before clap, settings or logger init** (same code as `am-hook`, ~2 ms). Otherwise clap parses the command; usage errors exit 1 (help/version exit 0), matching 1.x scripts. `am mcp` runs the MCP server (`src/mcp/`) and must never print anything to stdout but protocol messages. No subcommand `exec`s `am-tui` via `commands::find_sibling_or_path` (`tui::launch(watch, Page)`); `am setup` passes `--setup` (reopen the wizard), `am reviews` (alias `review`) passes `--reviews` (the review page alone, this once) and `am --watch` passes `--log` (open the log pane). Command handlers live in `crates/am-cli/src/commands/`.

## Modules

`am-cli` (`crates/am-cli/src/`): `main.rs` (clap tree), `commands/*.rs`, `mcp/` (`am mcp`: a stdio MCP server, hand-rolled newline-delimited JSON-RPC 2.0 with no new dependencies. `server.rs` handles `initialize`/`ping`/`tools/list`/`tools/call` (pure `handle(req, run)` for tests) and runs each call as a child `am <argv>` (`current_exe`, stdin closed, the server's cwd, killed after 60 s, 180 s for create/delete) so a command's `exit(1)` can't take the server down; stdout is protocol only, compact JSON goes in the text content plus `structuredContent`, a non-zero exit is `isError`. `tools.rs` is the static tool table: typed `Param`s → `inputSchema`, MCP annotations, validation (unknown keys, types, enums, and no value starting with `-` so nothing becomes a flag) and the argv builder), `output.rs` (table / key-value / `--json`, same layout as 1.x), `resolve.rs` (branch/path → DB rows; detects the repo from the CWD, including from inside a tracked linked worktree), `store.rs` (CLI-only queries).

## CLI Commands
`crates/am-cli/src/commands/`:
- `worktree.rs` — `worktree list|info|open` (`wt` alias; `ls` and `open` shortcuts). `list` refreshes the shared integration cache (batched) and sorts with `grouping::build_groups`
- `lifecycle.rs` — `worktree create|delete|sync`, `new` shortcut (`create --tmp` checks out an existing branch in the tmp space; without a mode flag a branch only on origin is retried as `--track`, one only local as `--reuse`, instead of failing; a branch that doesn't exist is refused)
- `worktree.rs`: `list --json` rows carry `tmpSpace`
- `agent.rs` — `agent attach` (`a` alias): resume the worktree's latest session of any agent (`claude --resume`, `gemini --resume`, `codex resume`…) in this terminal
- `repo.rs` — `repo list|add|remove`
- `settings.rs` — `settings list|get|set|reset` (`worktreeSort` and `keyBindings` can't be set from the CLI; `theme` must name an existing theme; `appMode` must be `full`/`reviews`; `contextWindowTokens` takes `200k`/`1m` and must be ≥ 1000; `reviewRequestsScope` must be `all`/`direct`/`teams`; `reviewGroups`/`reviewDefaultGroup`/`ignoredReviews`/`collapsedStacks`/`collapsedHeaders` can't be set from the CLI; `reset` keeps unknown keys such as `setupCompleted`)
- `theme.rs` — `theme list|show|use|export|import|remove`. `export` writes every colour with no base (a template). `import` is strict and reports each bad token or colour.
- `hooks.rs` — `hooks install|uninstall [--agent <id>]…|status`, plus `install-hooks` / `uninstall-hooks`; default is every detected agent; `status --json` keeps 1.x `installed` (Claude) and adds `agents`
- `pr.rs`, `linear.rs` — `pr|linear [target]`, `show`, `open`
- `script.rs` — `script edit|remove|show [--review]` (`--review`: the review script; MCP `script_show`/`script_remove` take `review`)
- `cmux.rs` — `cmux dock [--reviews] [--project] [--remove]`: am's Dock controls (`am` plus `am reviews`; the absolute path in `~/.config/cmux/dock.json`, plain `am` in a project's shared `./.cmux/dock.json`) merged by id, the personal file backed up as `dock.json.<unix>.bak` (a project's isn't); `--remove` is a no-op when the file or am's controls aren't there; also the MCP `cmux_dock` tool
- `doctor.rs` — app dir, DB, settings, mode (missing hooks are fine in review-only mode), hooks, native hook binary, MCP server registration, `gh`, `ttyd`, `zmx` (only when installed or `ide: zmx`), active theme + unreadable theme files, Linear key, stages over budget in the last hour (`perf::report`), usage reports (consent, waiting events, last send error)
- `telemetry.rs` — `telemetry status [--json]|on|off|show [--json]|reset-id|flush` (the usage reports; `show --json` prints the exact OTLP/JSON body; `off` clears the spool); MCP `telemetry_status` is read-only (on/off is the user's choice)
- `update.rs` — `update [--check] [--json]`: install the latest release with `update_check::run_upgrade` (the TUI notice's steps), printing the command's output; `--check` only reports, `--json` reports `{current, latest, updateAvailable, installMethod, command, hint}` (implies `--check`); an install `upgrade_steps` can't handle exits 1 with the hint. Not an MCP tool (it changes installed software)
- `perf.rs` — `perf [--since 30m|1h|2d|all] [--json]`: the `am_core::perf` report from `debug.log` + `debug.log.1` as a table (Samples, p50, p95, Max, Budget, Status `ok`/`SLOW`/`was slow`); also the MCP `perf` tool
- `mcp.rs` — `mcp install|uninstall [--agent <id>]…|status` (ids are harness ids or `claude-desktop`) (`am_core::mcp_installer`); `am mcp` / `am mcp serve` runs the server in `src/mcp/`
- `logs.rs` — `logs [-n N] [-f] [--level] [--module] [--clear] [--open]` (`--open`: same `launch::log_view` choice as Settings → View logs… in the TUI; `$EDITOR` in this terminal for `ide: terminal`)
- `status.rs` — `status --worktree <path> [--set <status>]`
- `tui.rs` — no subcommand / `setup` / `reviews`: exec `am-tui` (`Page`)
- `hook-event` — dispatched in `main.rs` before clap (see Entry flow above)
