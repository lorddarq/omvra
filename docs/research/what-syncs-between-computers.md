# What syncs between computers

Follows [How synced folders behave](synced-folder-behaviour.md), plan task 2. Date: 2026-12-25. Sorin decides.

**Update, 2026-12-25:** Sorin chose to sync the five preferences, and it is built. The tables below describe the state before that.

## Answer

Tasks and agent profiles already sync. Preferences do not: all of them stay on each computer. That is right for most, but five are really rules about the shared work and should move into the synced part.

**Confidence:** high on what syncs today (read in the code, and the 31 sync and folder tests pass). The "should sync" column is a recommendation.

**Second computer:** Sorin linked a laptop through iCloud on 2026-12-25 and reports that it syncs as intended. No timings were recorded.

## Today

A copy contains only the lists in `WORKSPACE_KEYS` (`electron/services/workspace-keys.cjs`), plus attachments.

| Data | Syncs today | Should sync |
| --- | --- | --- |
| Tasks, comments, time, archive, attachments | Yes | Yes |
| Projects, milestones, columns | Yes, without the project folder path | Yes |
| People and agent profiles: instructions, model, provider, skill names | Yes | Yes |
| Goals, their policy, schedules, evidence and history | Yes | Yes |
| Preferences | No | Five of them, below |
| Skill files that agent profiles name | No | Later, as an opt-in |
| Agent connections: app path, arguments, permission mode, defaults | No | No |
| MCP access, address, port and token | No | No |
| Agent sessions, live events, MCP audit log | No | No |
| Filters, column widths, sidebar, onboarding | No | No |

## Preferences, one by one

Test used: *would two computers with different values treat the same work differently?* If yes, it belongs to the workspace.

| Preference | Recommendation | Why |
| --- | --- | --- |
| `autoArchivePolicy` | **Sync** | It archives shared tasks. The stricter computer decides for both, without saying so. |
| `executionLoadStatusIds`, `pipelineLoadStatusIds` | **Sync** | They point at columns, which already sync. Load figures can differ for the same tasks. |
| `skillFallback` | **Sync** | It decides whether a Goal stops or continues when a skill is missing. |
| `markdownAppearance` | **Sync** | Personal reading style, with no tie to one computer. The least important of the five. |
| `cleanupGoalArtifacts` | Keep local | It removes files. Turning it on here should not start deleting files elsewhere. |
| `appearance`, `condensedUI`, `customScrollbarsEnabled` | Keep local | They depend on the screen. |
| `skillRoots`, `goalAuditArchiveDirectory` | Keep local | Folder paths. Skill folders also carry a trust choice that must be made on each computer. |
| `updateChannel`, `performanceLoggingEnabled` | Keep local | They describe this installation. |
| All `mcp…` fields | **Never sync** | They include the access token and what agents may do. |

Agent permission mode is also "never": one computer must not loosen what an agent may do on another.

## How to add it

1. Add one new record, `omvra.workspaceSettings.v1`, to `WORKSPACE_KEYS`, holding only those five fields. **Do not** sync `omvra.preferences.v1` and filter it: a preference added later could then leak, such as a new token.
2. Treat it as a single document in `workspace-sync.cjs` and `workspace-storage-service.cjs` (`DOCUMENT_KEYS`), so it combines field by field.
3. Fill it once from the current preferences. When joining a folder, the folder's values win, as for all other work.
4. No new folder format is needed. A test already shows that an older version passes unknown records on unchanged. That version keeps using its own preferences until it is updated.
5. Say in Settings, next to the linked folder, what syncs and what stays. It does not say so today.

## Gap to know about: skills

An agent profile syncs the *names* of its skills, not the files. On the second computer the agent can therefore run without a skill, or a Goal can stop. The storage design lists an optional skills folder, but it is not built: the linked folder has only `copies` and `attachments`. Synced skills are instructions that agents follow, so each computer should ask before trusting them.

## Not tested

- The laptop result is one report of normal use. Arrival times, closing the lid, sleep, offline and conflict names from [the first report](synced-folder-behaviour.md) are still open.
- Different preference values on two real computers. The effects above are read from the code.
