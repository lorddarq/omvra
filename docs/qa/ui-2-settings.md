# Settings

Task 27 of the UI 2.0 plan. Checked on 24 December 2026 in the built app on a workspace of made-up data, in light and dark, at 1160×907.

## Screens

| Page | App | Dark | Design |
| --- | --- | --- | --- |
| General | [app](ui-2-settings/01-general.png) | [dark](ui-2-settings/dark-01-general.png) | [design](ui-2-settings/design-general.png) |
| Tasks | [app](ui-2-settings/02-tasks.png) | [dark](ui-2-settings/dark-02-tasks.png) | [design](ui-2-settings/design-tasks.png) |
| Workflows | [app](ui-2-settings/03-workflows.png), [end](ui-2-settings/03-workflows-end.png) | [dark](ui-2-settings/dark-03-workflows.png) | [design](ui-2-settings/design-workflows.png) |
| ACP | [app](ui-2-settings/04-acp.png), [profile](ui-2-settings/acp-profile.png), [handoff](ui-2-settings/acp-handoff.png) | [dark](ui-2-settings/dark-04-acp.png) | [design](ui-2-settings/design-acp.png) |
| MCP | [app](ui-2-settings/05-mcp.png), [checked](ui-2-settings/mcp-checked.png) | [dark](ui-2-settings/dark-05-mcp.png) | [design](ui-2-settings/design-mcp.png) |
| Troubleshooting | [app](ui-2-settings/06-troubleshooting.png) | [dark](ui-2-settings/dark-06-troubleshooting.png) | [design](ui-2-settings/design-troubleshooting.png) |
| Activity | [empty](ui-2-settings/07-activity.png), [with requests](ui-2-settings/activity-with-requests.png) | [dark](ui-2-settings/dark-07-activity.png) | [design](ui-2-settings/design-activity.png), [empty](ui-2-settings/design-activity-empty.png) |
| Agent activity cache | [app](ui-2-settings/08-agent-activity-cache.png), [end](ui-2-settings/08-agent-activity-cache-end.png), [review](ui-2-settings/policy-review.png) | [dark](ui-2-settings/dark-08-agent-activity-cache.png) | [design](ui-2-settings/design-agent-activity-cache.png) |
| Data & backup | [app](ui-2-settings/09-data-backup.png), [end](ui-2-settings/09-data-backup-end.png) | [dark](ui-2-settings/dark-09-data-backup.png) | [design](ui-2-settings/design-data-backup.png) |
| About | [app](ui-2-settings/10-about.png) | [dark](ui-2-settings/dark-10-about.png) | [design](ui-2-settings/design-about.png) |
| Updates | [app](ui-2-settings/11-updates.png) | [dark](ui-2-settings/dark-11-updates.png) | [design](ui-2-settings/design-updates.png) |
| Help | [app](ui-2-settings/12-help.png) | [dark](ui-2-settings/dark-12-help.png) | [design](ui-2-settings/design-help.png) |

Also: [a narrow window](ui-2-settings/narrow.png) and [importing agents from JSON](ui-2-settings/agents-import-json.png).

## Where every option is now

| Option | Now in |
| --- | --- |
| Appearance, condensed UI, custom scrollbars, performance logging, open and clear logs, Markdown appearance | General |
| Completed work on Timeline and Roadmap, Kanban workflow categories | Tasks |
| Goal artefact cleanup, audit history location, skill folders, Goal limits and acceptance, confirmation for graph changes | Workflows |
| Allow runtime connections, connected agents, runtime profiles, defaults, working location, connection test, handoff | ACP |
| Allow connected agents, connected apps, host, port, token, token life, access, public URL, local connection, connection health | MCP |
| Test, write and tunnel commands | Troubleshooting |
| Activity log, export, benchmark summary, recent requests, listener details | Activity |
| Data policies, stored records, compact, prune | Agent activity cache |
| Data folder, backup, restore, auto-archive, archived work, archive file, storage usage, erase | Data & backup |
| Version, contact, licenses | About |
| Release channel, check, download, install | Updates |
| Onboarding, tutorials, FAQs | Help |
| Add, edit and delete a person | People view |
| Add, edit and delete an agent, availability for delegation, import | Agents view |
| Export agents | Agents view, as Export profiles. Import there also reads that JSON file |

**Removed, needs a decision:** changing an existing agent into a person, or a person into an agent. The old form had a Type menu. The People and Agents views each keep their own kind.

## Links

- The Agent app link on a project opens ACP.
- The [read-only notice](ui-2-settings/read-only-notice.png) on a task has a new Change access button that opens MCP.
- Other messages in wizards, errors, empty states and Help name the page to open, as text.

## Different from the design

- Appearance, Allow runtime connections, connected agents and connected apps are not in the frames. They exist in the app, so they are kept.
- Buttons are as wide as their label, and Cancel comes before the main button.
- The frames that still list People and Agents are ignored.

## Checks

- All test groups pass, with new tests in `src/app/utils/agentImport.test.ts` and `src/app/components/settings/mcpStatus.test.ts`. `npm run test:data-policies-ui` passes.
- In the app: keyboard, focus after saving and closing, Escape, wrong port, token life and limit, half-typed text after changing pages, a handoff profile, a real MCP request in Activity, a health check, and an export and import of agents.
- No page is wider than the panel.
- Preferences: storage keys and formats are unchanged. An upgrade from an installed older version was not run.

Not checked: Windows and Linux, a screen reader, a real update download, and Erase local storage.
