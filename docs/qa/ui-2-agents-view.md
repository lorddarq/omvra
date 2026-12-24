# Agents view, editing, import and reports

Task 19 of the UI 2.0 plan (gaps A1, A5, A7). Checked on 24 December 2026 in the built app on a temporary workspace of made-up data, in light and dark, at 1440×900 and 980×720. Figma has no dark design; dark uses the colour tokens.

## Screens

[Profile](ui-2-agents-view/1-profile.png), [edit](ui-2-agents-view/2-edit.png), [import](ui-2-agents-view/3-import.png), [review](ui-2-agents-view/4-review.png), [a file without a role](ui-2-agents-view/5-needs-role.png), [report](ui-2-agents-view/6-report.png), [provider and model not set](ui-2-agents-view/7-not-set.png), [delete](ui-2-agents-view/8-delete.png), [narrow](ui-2-agents-view/narrow.png), [dark](ui-2-agents-view/dark.png), [dark review](ui-2-agents-view/dark-review.png). Also a [sample report](ui-2-agents-view/sample-report.pdf) and a [saved profile](ui-2-agents-view/sample-profile.md).

## How it works

- Working, needs you and idle come from agent sessions, never from task status (`src/app/domain/agents.ts`). If sessions cannot be read, the list says so and gives no state.
- The file format is in [agent-profile-markdown.md](../architecture/agent-profile-markdown.md).
- Report totals are the sum of the rows, with how many sessions reported their use.

## Different from the design

- The design shows Provider and Model as one field. They stay two, as in Settings, because they are saved separately.
- The preview has no page count. Omvra only knows it once the PDF is made.
- The list is grouped as the task says, Working first; the design calls that group Active.
- Added: estimated tokens on the profile, Save as Markdown, and Delete agent, which is off while the agent works.

## Checks

`src/app/domain/agents.test.ts` and `src/app/utils/agentMarkdown.test.ts`.
