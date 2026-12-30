# Changelog

All notable changes for Omvra release candidates should be documented in this file.

## 2.4.0 - 2026-12-30

See which agent is working, by its color.

### Agents

- **A color for each agent:** Claude glows orange, OpenAI blue and OpenCode black (white in the dark theme). Any other agent gets a rainbow of colors.
- **A new glow instead of the rainbow wave:** light rises from the bottom edge and stays while the agent works. It pulses twice when work starts, then every 10 seconds.
- **It is in every view:** Kanban, Timeline, Projects, Agents, Milestones and the task you have open. It is softer in Milestones, on task bars and on agent rows, so names stay easy to read.
- **See who is working:** Kanban cards show a label such as “Claude · Working”.
- **Agents in other apps:** when an agent changes a task over MCP, the task glows in that agent’s color for 10 seconds, with a label such as “Claude · Updated”. If Omvra can’t tell which agent it was, you see the rainbow of colors.

### Settings

- **Turn it off:** switch off “Light up what agents work on” in Settings › General to save power on a slower computer. If your system is set to reduce motion, you see the glow without the pulses.

## 2.3.1 - 2026-12-30

See what agents in other apps change.

### Agents

- **Agents in other apps light up too:** when an agent changes a task over MCP, the task lights up once in Kanban and Timeline, its project in Projects and its milestone in Milestones. New tasks an agent adds light up as well.
- **Changes close together share one rainbow,** so a busy agent doesn’t fill the screen. There is at most one every 4 seconds.
- **Sessions you start in Omvra** work as before: the rainbow repeats every 10 seconds while the agent is working.

## 2.3.0 - 2026-12-29

See at a glance what your agents are working on.

### Agents

- **See where agents work:** a rainbow rises through a task, project, milestone or agent the moment work starts, and every 10 seconds while it goes on. It plays in Projects, Kanban, Timeline, Agents and Milestones, for sessions you start in Omvra.
- **Notice changes to an open task:** the task you have open lights up when an agent changes it, also when the agent works in another app. Your own changes don’t set it off.

### Settings

- **Turn it off:** switch off “Light up what agents work on” in Settings › General to save power on a slower computer. If your system is set to reduce motion, you only see a soft light.

## 2.2.2 - 2026-12-26

Fixes scrolling in Notifications and cut-off comment cards.

### Fixes

- **Notifications stay in the window:** a long review with a checklist could stretch the whole page, so you could scroll far past the end. The lists and profiles in People, Projects and Agents are protected from the same problem.
- **Whole comment cards:** the outline of a task comment was cut off at the sides, top and bottom.

### Agents

- **Model name check:** Omvra asks Claude Code which models it offers. If you type another name, you see a warning and a suggestion. Your name is still used as you wrote it.
- **Long task descriptions:** only the first 12,000 characters are sent with a task. Omvra now warns you when a description is longer, and the agent is told to read the rest before it starts.

## 2.2.1 - 2026-12-25

See who does what when you assign a task.

### Tasks

- **Roles in the assignee list:** when you assign a task, each agent and person shows their role under their name.
- **Cleaner descriptions:** the hidden markers around an agent’s summary no longer show in task descriptions or PDF exports.

## 2.2.0 - 2026-12-25

Find the notification you need, and see what changed since 1.0.

### Notifications

- **Search:** find a notification by typing in the box above the list.
- **Filters:** show one project, or only today, the last 7 days, the last 30 days or older. Omvra tells you when something that needs you is hidden by a filter.
- **Pop-up messages** no longer cover the Accept button.

### What’s new

- **A short tour of the major changes since Omvra 1.0.** New users see it after the welcome tour. Everyone else sees it once after this update. Open it again in Settings › Help.

## 2.1.1 - 2026-12-25

Fixes updating on Windows.

### Updates

- **Windows updates work again:** Omvra looked for the new version under the wrong file name, so updating from inside the app failed. If it still fails, download Omvra once from the release page.

## 2.1.0 - 2026-12-25

Answer your agents and review their work in one place.

### Notifications

- **One place for your agents:** the new Notifications view shows questions, permission requests, finished work and failed sessions. Answer there, without opening the session.
- **Review finished work:** read what the agent did, then accept it or ask for changes. Accept moves the task to Done, and you can undo it.
- **Your changes reach the agent:** Omvra saves your note on the task and sends it to the agent. If the session is over, the next one starts with your latest comment. An agent that works in another app has to be told there.
- **Count in the sidebar:** it shows how many items need you. Tasks that already wait for your review count too, so it can start high.
- **The bar at the bottom is gone.** Agent tasks moved to Notifications.

### Other changes

- **Quieter syncing:** saving and syncing now show as a short message that goes away by itself. Problems stay until you close them.
- **Connected apps** moved to the bottom of the Agents list.
- **Compact view** is removed, because it changed only one view.

### Linked computers

- **Update Omvra on every linked computer.** One that still runs 1.1.0 can undo changes when both sync at the same moment.

## 2.0.1 - 2026-12-25

Smaller updates, and update notes you can read.

### Updates

- **Smaller updates:** the app no longer carries files it never uses, so there is less to download when something changes. The first update after a new Mac install, and updates with a new Electron version, are still close to a full download.
- **Smaller app:** the full Mac download is about 17 MB smaller.
- **Readable update notes:** the update card shows three highlights and a link to all changes. Settings, Updates shows the full notes with headings and lists. Before, they were one long block of text.

### Linked computers

- **Update Omvra on every linked computer.** One that still runs 1.1.0 can undo changes when both sync at the same moment.

## 2.0.0 - 2026-12-25

### New look and wording

- **What's new** shows a short tour of the main 2.0 features once after you update. Open it again from Settings, Help.
- **Plain wording** throughout the app: labels, Help, empty states and error messages. Workflows and their steps now go by the same names everywhere.
- **New app icon and logo.**
- **Smoother corners** on cards, buttons, menus and dialogs.
- **First-run guide** has a refreshed design and clearer steps.

### Two computers (Data folder, Beta)

- **Faster syncing:** Omvra saves a copy 3 seconds after your last change, and at once when you leave the window or quit.
- **Clear status:** the status bar says what was saved and where. It says "Synced with iCloud" only when macOS confirms the upload. Version 1.1.0 could never confirm it.
- **Shared preferences:** automatic archiving, workload columns, missing-skill behavior and Markdown style now travel with the workspace. All other preferences stay on each computer.

**Update Omvra on every linked computer.** One that still runs 1.1.0 can still undo changes, as described under Fixes.

### Agents

- **Session preview** shows the last lines of an agent session, and whether it needs you, without opening it.

### Fixes

- Keep later changes when both computers sync at the same moment. Before, a reopened task could return to Done, and a deleted task could come back.
- Add up time logged on both computers when the amounts are equal, or when it is the first time logged on a task. Totals that are already wrong are not changed.
- Count logged time once when Omvra stops while loading a copy.
- Keep new tasks visible on a filtered Kanban board. They now get the project and assignee you filtered by.
- Shorten long names in dropdowns so they no longer overflow, and give the Status field more room.
- Say clearly when workflow limits were reset after restoring a backup.

## 1.1.0 - 2026-12-25

### Planning and navigation

- **Calendar** shows scheduled work by week or month.
- **Sidebar** puts the main workspace views one click away.
- **Timeline, Kanban and Milestones** now use a consistent toolbar and layout.
- **Milestone linking** lets you add existing tasks directly from a milestone.
- **Task attachments** keep files with a task and flag missing files.
- **Appearance** lets you choose light mode, dark mode or your system setting.
- **Settings** now groups related controls on separate pages.

### Projects and reports

- **Projects** brings tasks, milestones, project health and risks into one view.
- **Allocation** shows how work is divided across a project or an individual milestone.
- **Project history** lets you review past activity alongside the current plan.
- **Project reports** can be exported as PDFs.
- **Token usage** shows the figures Claude and Codex report for their work.

### Agents and skills

- **Agents** gives you a dedicated place to manage agent profiles and review their contributions.
- **Guided setup** walks you through connecting an agent.
- **Model preferences** let you choose a preferred model for each agent.
- **Profile import and export** lets you reuse agent profiles as Markdown files.
- **Agent reports** can be exported as PDFs.
- **Skill import** lets you add skills from Settings.
- **Goal skills** let you choose skills from your configured folders.
- **Archive search** lets agents find past tasks by searching their comments as well as task text.

### Live sessions

- **Live terminal** shows agent output as it arrives and highlights the current step.
- **Permission requests** can be answered directly in the session.
- **Follow-up messages** let you steer a running agent from the terminal.
- **Session history** keeps the agent’s final message locally for later review. The live terminal transcript stays in memory.

### Workspace and storage

- **Data folder (Beta)** lets you link a synced folder, such as one in iCloud Drive, to continue work on another computer.
- **First-run setup** lets you open an existing workspace from a linked folder.
- **Folder status** shows when a workspace copy is ready or attachments are still waiting to transfer.
- **Version comparison** lets you review conflicting edits and choose which changes to keep.
- **Smaller saves** update only changed fields so independent edits can coexist.
- **Unsaved changes** trigger a warning before you close Omvra.
- **Local SQLite storage** is available on an opt-in basis. Existing workspaces stay in their current format by default.

### Fixes

- Keep fast agent output in order without reporting false storage failures.
- Keep Stop responsive when storage stalls.
- Prevent a second run from starting when you reopen a task an agent is working on.
- Keep Timeline bars in place when you finish resizing them.
- Point dependency arrows in the correct direction.
- Improve Timeline title contrast across preset colors.
- Return keyboard focus to a nearby card when a dialog removes the original card.

### Security and build reliability

- Update Vite to 8.3.8 to fix a critical development server vulnerability.
- Update semver 7.x to 7.8.6 to fix a denial-of-service vulnerability in version range parsing.
- Install Electron before parallel CI tests to prevent competing downloads.

## 0.3.268 - 2026-12-17

A new first-run tour, built around one task and one agent profile.

### Changed

- Redesign the first-run tour around one task and one agent profile, built from Omvra's own components: how work moves across the board, making a task, giving an agent a profile, assigning it, connecting Claude Desktop, ChatGPT or Claude Code over MCP, starting work from Omvra and reviewing the outcome.
- Show how an AI app works as the assigned profile, with a switcher for Claude Desktop, ChatGPT and Claude Code.
- Explain the two MCP connection options: the Local connection command for Claude Desktop and Claude Code, and the Public URL for ChatGPT desktop.
- Redesign the "Let's get you started" checklist with step descriptions, a segmented progress bar and a Continue button that opens the next step.
- Show the new tour once to people who completed or dismissed the previous one.

## 0.3.267 - 2026-12-13

Security updates, and a refreshed website.

### Security

- Update Electron to 43.9.2 and Electron Builder to 26.18.0.
- Update the Windows process launcher and archive and file-matching dependencies used to build Omvra. A clean install of this release reported no known vulnerabilities in npm audit.

### Changed

- Show workspace data operation results as toast notifications in Settings.
- Add agent guidance for planning, resuming work, resolving blockers and handing completed work back for review.
- Refresh the Omvra website with interactive task previews, chat examples and clearer information about local storage and AI providers.

## 0.3.266 - 2026-11-17

A fix for a workspace that stopped reacting to clicks.

- Restore workspace clicks after closing or minimizing task supervision. Menus, popovers, dialogs and drawers now share one manager, so none of them can leave the page locked.

## 0.3.265 - 2026-11-17

Permission and input requests now appear for new tasks and follow-ups.

- Restore permission and input cards for fresh tasks and follow-up turns by preserving request arrays across IPC, including request ID zero.
- Serialize permission responses with runtime completion events to avoid stale waiting states.
- Retry request details before displaying the unavailable-input notice.
- Handle Claude stream-json tool permission requests and return the selected allow or deny decision.
- Restrict scoped MCP resource reads to the assigned task or Goal and shared agent guidance.
- Reject conflicting task identifiers and unrelated tools under task write grants.
- Permit scoped reads of the assigned Goal while retaining lifecycle authorization restrictions.
- Keep managed Claude MCP grants valid for the session and revoke them on cancellation or cleanup.

## 0.3.264 - 2026-11-11

Codex can ask for your approval in the task panel.

- Advertise human approval and MCP form-elicitation support in the Codex app-server handshake so approval requests can reach Omvra's task panel.

## 0.3.263 - 2026-11-11

Clearer notices when a task is blocked or needs a restart.

- Standardize execution notices and toast notifications with Omvra's semantic colors and typography; show task blockers and restart prerequisites directly in the supervision panel.

## 0.3.262 - 2026-11-11

Tasks find their project folder again, and restarts recover unfinished work.

- Resolve task workspaces from Omvra's canonical task/project record when a launch surface omits the repository folder.
- Refresh execution preflight after a task restart clears its session cache, so orphaned working contributions can be recovered before starting a fresh attempt.
- Clarify the next action when no agent session is running and make the unavailable-input restart message describe the full restart behavior.

## 0.3.261 - 2026-11-11

Restarting a task now starts from a clean session.

- Clear a task's cached sessions, events and notifications before a restart begins a fresh session.
- Offer a task restart when a permission request is no longer available.
- Stop a task's existing sessions before clearing their cache, and refuse to clear a task whose agent is still working.

## 0.3.260 - 2026-11-10

Agents can ask for permission inside Omvra.

- Show permission requests in task supervision, with the choices the agent's own app provides.
- Keep unresolved Codex approval requests for Omvra's tools in the review queue instead of accepting them automatically.

## 0.3.259 - 2026-10-29

The Timeline opens at today, and stays correct overnight.

- Keep Timeline and Roadmap today markers current at local midnight and after waking from sleep.
- Open fresh app sessions at today while preserving Timeline scroll position when switching views.

## 0.3.256 - 2026-10-01

Milestones start agents in the right project folder.

- Fixed milestone preflight passing task IDs as working directories; task, project, and global folder precedence now matches direct task launches. Missing folders block execution.
- Repaired TypeScript errors in product code and stale fixtures, including status derivation left over from removed agent watchers.
- Added type checking and tests to pull-request, branch, and packaging CI.
- Clarified storage ownership: electron-store remains canonical for planning records; SQLite in a dedicated worker owns agent-work history and projections. Workspace JSON backups do not include SQLite history.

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
