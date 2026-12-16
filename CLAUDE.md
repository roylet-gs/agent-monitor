# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Dev Commands

- **Toolchain:** stable Rust (edition 2024), Cargo workspace in `crates/`. pnpm (v9) is only used for the Docker E2E harness.
- `cargo build --workspace` — debug build of `am`, `am-tui`, `am-hook` into `target/debug/`
- `cargo run -p am-cli -- <args>` — run the CLI (`am`). With no args it execs `am-tui` (next to the exe, else `$PATH`), so for the dashboard use `cargo run -p am-tui`
- `cargo test --workspace` — unit, snapshot and integration tests
- `cargo clippy --workspace --all-targets -- -D warnings` — lint (CI fails on any warning)
- `cargo test --release -p am-tui perf_budget -- --ignored --nocapture` — per-call timing budgets (dashboard/review-page frame, snapshot apply, key + frame) at a busy and a 4× size, printed as a table (`crates/am-tui/src/perf_tests.rs`; `AM_PERF_BUDGET_SCALE` multiplies the budgets, `AM_PERF_REPORT=<file>` appends a markdown table)
- `am perf [--since 1h] [--json]` — per-stage timings from `debug.log` against their budgets (`am_core::perf`)
- `INSTA_UPDATE=always cargo test -p am-tui` — accept changed insta snapshots (`crates/am-tui/src/snapshots/*.snap`); review the diff before committing
- `cargo install --path crates/am-cli && cargo install --path crates/am-tui && cargo install --path crates/am-hook` — install all three binaries to `~/.cargo/bin`, then `am hooks install` to point Claude Code at `am-hook`
- `cargo run -p am-core --example integrations_probe -- <repo> <branch>...` — manual GitHub/Linear fetch against a throwaway DB
- `pnpm test:e2e` — Docker E2E: run the Playwright specs the branch affects (`e2e/affected-specs.sh`) against the real binaries, exit with the tests' exit code; skips the build entirely when nothing affects E2E. Safe to run from several worktrees at once (see Docker E2E Tests)
- `pnpm test:e2e:all` — every spec; `pnpm test:e2e -- 04 09` — just those specs (Playwright file filters)
- `pnpm test:e2e:build` — pre-build the Docker images only
- `pnpm test:e2e:ports` / `bash e2e/run.sh logs` — host ports / container logs of this worktree's running E2E stack
- `pnpm test:e2e:clean` — tear down containers, remove local images and volumes

## What This Is

`agent-monitor` (`am`) is a terminal dashboard for monitoring coding-agent sessions (Claude Code, Codex, Gemini CLI, Cursor, Copilot CLI, Qwen Code, Factory Droid, Qoder CLI, CodeBuddy Code, Antigravity CLI, Grok CLI, Muse Code, Kiro CLI, Rovo Dev, Kimi Code, Hermes Agent, OpenCode, Pi, OMP, Campfire, Amp) across git worktrees, written in Rust (ratatui + crossterm, rusqlite). Version 2.x is a native rewrite of the 1.x TypeScript/Ink app and reads and writes the same SQLite DB and `settings.json` in place (history and decisions: `docs/rewrite-plan.md`).

## Where the detail lives

This file only holds what applies everywhere. The rest loads when you need it:

| Topic | File |
|---|---|
| Dashboard: UI state, keymap, review page, filters, folds, jobs pane, mouse, rendering, `am-tui` modules | `crates/am-tui/CLAUDE.md` |
| `am-core` modules (harness plugins, db, settings, integrations, telemetry, installers…), persistence, `AM_DATA_DIR` | `crates/am-core/CLAUDE.md` |
| Hook handler and how agent status gets in | `crates/am-hook/CLAUDE.md` |
| `am` entry flow, CLI commands, MCP server | `crates/am-cli/CLAUDE.md` |
| Data flow across processes and threads: collector, integrations, cache, stacks, opening, worktree lifecycle | `docs/architecture.md` |
| Harness plugin design and manifest format | `docs/agent-providers.md` |
| Status rules | `STATUS_MAPPING.md` |
| Docker E2E harness, helpers, spec table, mock API routes | `e2e/README.md` |
| npm / Homebrew packaging, CI, publish, versioning | `docs/release.md` |

The `crates/<crate>/CLAUDE.md` files are loaded automatically when you work on files in that crate; read the `docs/` and `e2e/` files when a task touches them.

## Architecture

Three binaries over one library:

| Crate | Binary | Role |
|---|---|---|
| `am-core` | (lib) | Paths, logger, DB + migrations, status rules, settings, grouping/sort, git/worktree ops, integrations, process scan, launching |
| `am-hook` | `am-hook` (lib + bin) | Agent CLI hook handler, on the per-event hot path (~3 ms) |
| `am-tui` | `am-tui` | ratatui dashboard |
| `am-cli` | `am` | clap CLI; no subcommand execs `am-tui` |

- `am` with `argv[1] == "hook-event"` runs the hook before clap, settings or logger init; with no subcommand it `exec`s `am-tui`.
- `am-tui` runs one single-threaded event loop; anything slow (git, gh, launching, create/delete) runs on a spawned thread and reports back over an `mpsc` channel. A `collector` thread polls `PRAGMA data_version` every 200 ms, so hook writes show up with no socket; an `integrations` thread owns GitHub/Linear fetches.
- `app.rs` is pure state + key handling: a `Snapshot` comes in, `on_key` returns an `Action` that `main.rs` executes.

## Persistence

All data lives in `~/.agent-monitor/` (or `$AM_DATA_DIR`): `agent-monitor.db` (SQLite, WAL), `settings.json`, `debug.log` (+ `debug.log.1` after rotation), `scripts/<repo-id>.sh` (startup) and `scripts/<repo-id>.review.sh` (review), `telemetry/` (usage reports: `spool.jsonl`, `batch-*.jsonl`, `install-id`, `state.json`, `upload.lock`), `themes/<name>.json` (custom themes), `agents/<id>.json` (harness plugin manifests), `update-check.json` (last release check), and `hook-captures/` (only with `AM_HOOK_CAPTURE=1`). Hook config lives in `~/.claude/settings.json`. The 1.x files `am.sock` and `sessions/` are no longer used.

The DB and `settings.json` are shared with 1.x in place, so never rename or drop a column or setting key. Add schema changes as a new `user_version` step in `db::migrate` (idempotent, in one transaction) and bump `SCHEMA_VERSION`. New settings take their default from `Settings::default()` when absent, and unknown keys must keep round-tripping.

`am_core::paths::app_dir()` honours `AM_DATA_DIR` and every other path derives from it, so any binary can run against a temp directory without touching real data. Tests set it, plus a temp `HOME` so `~/.claude` is isolated too. Other env vars: the standard `OTEL_*` ones (`telemetry/`), `DO_NOT_TRACK`/`AM_TELEMETRY`/`CI` (usage reports off), `AM_TELEMETRY_ENDPOINT` (where usage reports go), `AM_HOOK_BIN`, `AM_NO_NATIVE_HOOK`, `AM_HOOK_CAPTURE`, `AM_LINEAR_API_URL`, `AM_INSTALL_METHOD` and `AM_RELEASES_API_URL` (update tests), `AM_BINARY_DIR` (npm launcher), `AM_PROCSCAN_ROOTS` (procscan probe test only).

## Testing

### Rust tests
- `cargo test --workspace` runs everything; `cargo clippy --workspace --all-targets -- -D warnings` must be clean.
- Unit tests sit next to the code (`#[cfg(test)] mod tests`). Pure logic is tested directly: status rules, grouping/sort, settings parsing, cache/breaker rules, GitHub/Linear response parsing through the `GhRunner`/`HttpTransport` fixtures, procscan with fixture processes, and `worktrees` against real temp git repos.
- `am-tui`: `App` is driven directly with `Key`s; `ui.rs` renders to a ratatui `TestBackend` and compares against **insta** snapshots in `crates/am-tui/src/snapshots/`. After an intended UI change run `INSTA_UPDATE=always cargo test -p am-tui` and review the `.snap` diffs.
- Integration tests: `crates/am-hook/tests/hook.rs` replays real event sequences through the binary; `crates/am-cli/tests/cli.rs` runs `am` with temp `AM_DATA_DIR`/`HOME` and fake `gh`/editor/Linear on `PATH`; its `Env` also clears every env var that moves an agent's config dir (`AGENT_ENV`: `XDG_CONFIG_HOME`, `GROK_HOME`, `KIRO_HOME`, `KIMI_*`, `PI_*`…; add a new harness's there) and the telemetry switches (`TELEMETRY_ENV`: `CI`, `DO_NOT_TRACK`, `AM_TELEMETRY*`, `OTEL_*`) unless a test sets one through `extra_env`. Snapshots of Settings pass through `fixed_plugin_count`, so adding a harness doesn't change them.
- `log::log` is a no-op under `cfg(test)`, and every other crate root and integration-test file calls `am_core::silence_unit_tests!()`, so tests never write the real `debug.log` (a new integration-test file needs the macro too). Tests that touch process-global env (`AM_DATA_DIR`) hold a lock.
- **Performance:** prefer deterministic work counts and scaling ratios over wall-clock asserts: `worktrees::tests::sync_writes_nothing_when_git_matches_the_db` (`total_changes()` unchanged), `transcript::tests::cached_reads_only_reread_a_changed_transcript`, `gitwork::tests` (unchanged worktrees spawn no git between deep sweeps), and `perf_tests::work_grows_no_worse_than_linearly_with_worktrees_and_reviews`. Absolute budgets are `#[ignore]`d and run in release (see Build & Dev Commands).

Docker E2E tests (`pnpm test:e2e`, real binaries behind ttyd with GitHub and Linear mocked, driven by Playwright) are described in `e2e/README.md`. A spec must not rely on what an earlier spec left behind; when adding one, add its number to the rows of `e2e/affected-specs.sh` for the code it covers.

## Evidence Capture & PR Workflow

### Slash Commands
- `/capture-evidence` — Runs clippy, then spawns two parallel sub-agents: Agent A runs `cargo test --workspace`, Agent B runs `pnpm test:e2e` (affected specs only) for Docker E2E tests and screenshots, using `e2e/affected-specs.sh --explain` to see which specs cover the diff and add specs for gaps.
- `/create-pr` — Idempotent PR creation: clippy + tests, detects an existing PR via `gh pr view`, runs `/capture-evidence`, then creates or updates the PR with the evidence.
- `/merge-main` — Merge the latest main into the branch, then clippy + tests, fix, push.
- `/suggest-changes` — Analyse `am logs` output against the `crates/` sources and propose concrete fixes.

### Scripts (`.claude/scripts/`)
- `upload-evidence.sh [evidence-dir]` — Uploads screenshots as assets to the `evidence-store` GitHub release via `gh release upload --clobber` (branch-prefixed names) and prints the asset URLs. Called with `tests/e2e/tmp`.
- `seed-evidence-data.sh` — **Deprecated.** Local manual debugging only (isolated `AM_DATA_DIR` + `am repo add .`). Use `pnpm test:e2e` instead.
- `capture-tui.sh` — **Deprecated.** Local manual debugging only (serves a command such as `am-tui` via ttyd). Use `pnpm test:e2e` instead.
- `cleanup-tui.sh` — **Deprecated.** Local manual debugging only. Use `pnpm test:e2e:clean` instead.

### GitHub API Note
`gh pr edit --body` triggers a "Projects (classic) is being deprecated" GraphQL error. Use the REST API instead:
```bash
gh api "repos/OWNER/REPO/pulls/NUMBER" -X PATCH -f body='...'
```

## Documentation

Keep docs next to what they describe:

- A change to one crate's behaviour or modules goes in that crate's `CLAUDE.md`; a change to how data moves between processes or threads goes in `docs/architecture.md`; E2E harness and spec changes go in `e2e/README.md`; status-rule changes go in `STATUS_MAPPING.md`.
- Edit this root file only for new commands, conventions or invariants that apply across the workspace. Keep it short: it loads into every session.
- Describe intent, invariants and non-obvious gotchas. Don't narrate what a function does when its name and code already say it.
- User-facing changes also go in `README.md`.

## Logging

When adding or modifying code paths, add log calls with the `am_core` macros (`use am_core::{debug, info, warn};`; the first argument is the module tag). They are `tracing` events (see `log.rs`), so structured fields can be added with `am_core::tracing::warn!(target: "<module>", field = value, "…")`. A WARN/ERROR becomes an anonymous `am.error` usage report (file, line, module, never the message): give it a short fixed `kind` when the failure has one, `warn!("github", kind = "rate_limited", "…")` (`breaker::error_kind` classifies integration failures), and never put user data in a `kind`:
- `info!("module", ...)` for key state changes (status updates, hook install/uninstall, worktree create/delete, settings changes, integration recovery)
- `debug!("module", ...)` for branching decisions, mapping logic and timings (e.g. why `map_event_to_status` returned no change). `debug!` checks the level before formatting, so it is cheap when disabled.
- `warn!("module", ...)` for recoverable errors or unexpected state. Don't WARN on every cycle of a repeating failure; log the transition (see `breaker.rs`).
- Always include context (event names, tool names, paths, computed values, elapsed times).
- Timings of anything that runs repeatedly go through a `perf::Perf` (`perf.record("<thread>.<stage>", elapsed)`), and a new stage gets a budget in `perf::BUDGETS`; don't add per-cycle timing lines at INFO.

Every call becomes exactly one line (`[ISO] [LEVEL] [module] message`; embedded newlines are joined with ` ⏎ `), written with a single `O_APPEND` write so concurrent hook processes never interleave. Each binary calls `log::init(level, maxLogSizeMb)` at startup, which rotates by renaming `debug.log` → `debug.log.1` once it exceeds `maxLogSizeMb`. Never print to stdout/stderr from `am-tui` (it owns the terminal) or from the hook path.

## Conventions

- Rust edition 2024, resolver 3; shared dependency versions in `[workspace.dependencies]`; every crate inherits the workspace version.
- `cargo clippy --workspace --all-targets -- -D warnings` must pass, and `cargo test --workspace` must stay green on Linux and macOS.
- **No async runtime.** Concurrency is `std::thread` + `std::sync::mpsc` channels (collector, integrations, launcher/ops jobs, scoped threads for parallel git). Blocking work never runs on the UI thread.
- The hook path must stay fast and infallible: no clap/TUI code in `am-hook`, one SQLite connection, no git spawns, always exit 0.
- One SQLite DB is shared by every process (hooks write while the TUI reads): WAL, busy timeout, `PRAGMA user_version` migrations. Keep the schema readable by 1.x (additive changes only).
- External tools are shelled out to (`git`, `gh`, `osascript`/`open`, `pbcopy`) rather than reimplemented, so the user's auth and config apply. Wrap them in traits where tests need fixtures.
- Shared types live in `am_core::model`. Dashboard logic used by both the TUI and the CLI lives in `am_core` (`grouping`, `worktrees`, `integrations`) so they can't diverge.
- `am-tui` keeps state and key handling pure (`app.rs`, `modals.rs`, `settings_ui.rs`, `setup.rs`) and side effects in `main.rs`/`launcher.rs`/`ops.rs`/`data.rs`.
- Unix only (macOS + Linux); `std::os::unix` APIs are fine.
- Published to GitHub Packages as `@roylet-gs/agent-monitor` (plus the per-platform packages) and to the in-repo Homebrew tap.
