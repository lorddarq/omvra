# Changelog

All notable changes for Omvra release candidates should be documented in this file.

## 0.3.268 - 2026-12-17

### Changed

- Redesign the first-run tour around one task and one agent profile, built from Omvra's own components: how work moves across the board, making a task, giving an agent a profile, assigning it, connecting Claude Desktop, ChatGPT or Claude Code over MCP, starting work from Omvra and reviewing the outcome.
- Show how an AI app works as the assigned profile, with a switcher for Claude Desktop, ChatGPT and Claude Code.
- Explain the two MCP connection options: the Local connection command for Claude Desktop and Claude Code, and the Public URL for ChatGPT desktop.
- Redesign the "Let's get you started" checklist with step descriptions, a segmented progress bar and a Continue button that opens the next step.
- Show the new tour once to people who completed or dismissed the previous one.

## 0.3.267 - 2026-12-13

### Security

- Update Electron to 43.9.2 and Electron Builder to 26.18.0.
- Update the Windows process launcher and archive and file-matching dependencies used to build Omvra. A clean install of this release reported no known vulnerabilities in npm audit.

### Changed

- Show workspace data operation results as toast notifications in Settings.
- Add agent guidance for planning, resuming work, resolving blockers and handing completed work back for review.
- Refresh the Omvra website with interactive task previews, chat examples and clearer information about local storage and AI providers.

## 0.3.265 - 2026-11-17

- Restore permission and input cards for fresh tasks and follow-up turns by preserving request arrays across IPC, including request ID zero.
- Serialize permission responses with runtime completion events to avoid stale waiting states.
- Retry request details before displaying the unavailable-input notice.
- Handle Claude stream-json tool permission requests and return the selected allow or deny decision.
- Restrict scoped MCP resource reads to the assigned task or Goal and shared agent guidance.
- Reject conflicting task identifiers and unrelated tools under task write grants.
- Permit scoped reads of the assigned Goal while retaining lifecycle authorization restrictions.
- Keep managed Claude MCP grants valid for the session and revoke them on cancellation or cleanup.


## 0.3.264 - 2026-11-11

- Advertise human approval and MCP form-elicitation support in the Codex app-server handshake so approval requests can reach Omvra's task panel.

## 0.3.263 - 2026-11-11

- Standardize execution notices and toast notifications with Omvra's semantic colors and typography; show task blockers and restart prerequisites directly in the supervision panel.

## Unreleased

- Resolve task workspaces from Omvra's canonical task/project record when a launch surface omits the repository folder.
- Refresh execution preflight after a task restart clears its session cache, so orphaned working contributions can be recovered before starting a fresh attempt.
- Clarify the next action when no agent session is running and make the unavailable-input restart message describe the full restart behavior.
- Fixed milestone preflight passing task IDs as working directories; task, project, and global folder precedence now matches direct task launches. Missing folders block execution.
- Repaired TypeScript errors in product code and stale fixtures, including status derivation left over from removed agent watchers.
- Added type checking and tests to pull-request, branch, and packaging CI.
- Clarified storage ownership: electron-store remains canonical for planning records; SQLite in a dedicated worker owns agent-work history and projections. Workspace JSON backups do not include SQLite history.

## 0.3.259 - 2026-10-29

- Keep Timeline and Roadmap today markers current at local midnight and after waking from sleep.
- Open fresh app sessions at today while preserving Timeline scroll position when switching views.

The entries below describe their respective historical releases.

## 0.1.30-rc.1 - 2026-04-01

### Highlights

- Electron desktop planning app with synchronized Timeline and Kanban work surfaces.
- Canonical desktop persistence backed by Electron store, with portable local backup and restore support.
- Built-in MCP server with read tools, guarded write tools, prompts, resources, token auth, audit logging, and listener diagnostics.
- Cross-platform packaging for macOS, Windows, and Linux through `electron-builder`.

### Added

- Timeline view for calendar-style scheduling across project swimlanes.
- Kanban view for board-based task planning, drag-and-drop task movement, task ordering, and status-column management.
- Support for configurable status columns including reorder, rename, recolor, add, and delete flows.
- Support for project/timeline swimlanes with task allocation and timeline placement.
- People management for both human and agentic contributors.
- Task metadata support for:
  - notes
  - assignee
  - multiple projects
  - timeline placement
  - date range
  - size
  - complexity
  - priority
  - blocked state
  - swimlane-only visibility
- Structured task comments and structured activity entries.
- Markdown authoring support for task details.
- Markdown rendering support for task preview and detail surfaces.
- Workspace backup and import support from Preferences.
- Portable workspace snapshot support including mirrored Electron store data and local storage state.
- MCP HTTP endpoint and stdio entrypoint for agent workflows.
- MCP prompts for guided agent work discovery, task execution, and handoff flows.
- MCP resource templates for task, agent, board, and project lookups.
- MCP board watcher polling for delta-based task monitoring without duplicate processing.
- MCP audit logging for write attempts and diagnostics visibility in Preferences.
- MCP token authentication with TTL and capability-profile gating.
- Git-tag-aware Electron packaging version resolution.
- Automated icon generation for desktop packaging targets.
- GitHub Pages build support for the companion site under `pages/`.

### Improved

- Desktop persistence flow now treats Electron store as the canonical desktop source while preserving portability-friendly mirrored storage.
- Packaged builds resolve release artifact versions from Git tags when present.
- Local desktop builds avoid accidental macOS signing identity auto-discovery unless signing is explicitly configured.
- Electron packaging logs now suppress the giant duplicate transitive dependency dump into a concise single-line summary.
- Windows packaging compatibility in the Electron build wrapper was restored by launching `electron-builder.cmd` through a shell when required.
- MCP task creation now resolves projects by either internal project ID or human-readable project name, reducing intermittent task creation failures for clients that send names instead of IDs.
- Kanban board creation was moved into the top toolbar beside search for both desktop and web implementations.
- Kanban task creation now inserts new tasks at the top of the target board instead of appending them to the bottom.
- Kanban column reorder logic was stabilized to reduce drag jitter by resolving the live drag index and applying midpoint checks.
- Markdown editing behavior was improved so empty content stays truly empty instead of being forced into a newline-backed placeholder state.
- Markdown list rendering was improved to restore visible ordered and unordered list markers.

### MCP Support

Current supported read capabilities include:

- `workspace.get_snapshot`
- `tasks.list`
- `tasks.get`
- `cards.kanban.list`
- `cards.timeline.list`
- `boards.watch.poll`

Current supported write capabilities include:

- `task_write`
- `tasks.create`
- `tasks.transition_under_review`
- `tasks.update_agent_summary`
- `tasks.update_completion_description`
- `tasks.complete_and_request_review`
- `tasks.move_to_status`
- `tasks.move_to_ready_for_human_review`
- `tasks.move_to_requires_human_review`
- `tasks.assign`
- `tasks.add_comment`
- `tasks.add_activity_entry`

Current supported MCP resource and prompt surfaces include:

- `omvra://workspace`
- `omvra://agent/guide`
- `omvra://schema/task-execution`
- `omvra://tasks/{taskId}`
- `omvra://agents/{personId}/assigned`
- `omvra://projects/{projectId}/tasks`
- `omvra://boards/{statusId}/tasks`
- `agent.find_assigned_work`
- `agent.execute_task`
- `agent.complete_and_handoff`

### Build and Release

- Renderer build supported through Vite via `npm run build:renderer`.
- Electron packaging supported through `npm run build:electron`, which now builds renderer assets first and emits packaged artifacts to `release/`.
- Full artifact build supported through `npm run dist`.
- Pages site build supported through `npm run build:pages`.
- MCP smoke and contract verification supported through:
  - `npm run test:mcp`
  - `npm run mcp:smoke`
  - `npm run mcp:stdio`

### Notes For RC Review

- This changelog entry is a current-capabilities release candidate summary, not a complete historical release log.
- If the release is tagged with a version other than `0.1.30`, the heading should be updated to match the final release tag.
