# Project health, contribution and token figures

The figures are calculated when they are needed and never saved. The code is `src/app/domain/figures.ts`; `readWorkHistory()` in `src/app/services/projectFigures.ts` supplies agent sessions and attempts. The worked example below is also the first test in `figures.test.ts`: change both together.

All contribution figures are estimates of work, not of quality or cost. Show them with ≈.

## Health and progress

Progress is finished tasks out of all tasks. Tasks in excluded columns do not count. Archived tasks count only when they were finished.

The first line that applies is the project's health. It uses the same names and order as milestone health.

| Health | When |
|---|---|
| Empty | It has no tasks |
| Complete | Every task is finished |
| At risk | An unfinished task ends after its milestone, a milestone or task is past its date, or a task starts before a task it depends on ends |
| In progress | Work has started or is in review |
| Planned | Nothing has started |

Every reason for "at risk" is returned with its tasks, so the screen can say "2 tasks end after the Desktop release date". Milestone health itself is unchanged and knows only the first reason.

## Contribution

1. A task counts as **size × complexity**: XS 1, S 2, M 3, L 5; routine 1, medium 1.2, hard 1.5. These are the weights the team load already uses.
2. Only started tasks count, at their full amount. Planned work is nobody's contribution yet.
3. The lead gets the full amount when nobody helped.
4. When others helped, the amount is divided by logged time. If anyone on the task has no logged time, the log is incomplete and the amount is **divided equally**. `basis.sharedEqually` says how many tasks that was.
5. Helpers are people with a contribution that was at least started, with an attempt, or with logged time. The current assignee is not the only source.
6. Shares are whole percents that add up to exactly 100. They are rounded down, then the largest remainders get the missing points. Agents and people totals add up the rounded rows.
7. A removed person or agent stays, with `removed: true`. Their name is kept on the task when they are removed. Anyone removed before this existed appears as "Removed contributor".

A task in two projects counts in full in both, so project figures must not be added together.

Time counts for a person when `tasks_log_time` names them in `actorPersonId`. Time logged without a name goes to the only contributor, or is returned as `unattributedMinutes` on a shared task.

## Tokens

Each session counts once, for the agent that ran its attempt. Task, milestone, project and agent totals add up sessions.

- Cached input counts as input. Tokens are not a bill.
- Providers report either running totals or steps. A running total replaces the previous one; steps are added.
- Claude and Codex send running totals. Omvra stores only what was added since the last report, so continuing an older Codex conversation does not count its earlier work again.
- `sessionsReporting` out of `sessions` gives "22 of 24". `tokens: null` means not reported and must never be shown as zero.
- Sessions of deleted tasks are in no project. They stay in the agent's own total and in `usageOutsideTasks`.

Known gaps:

- Sessions recorded before this change have no usable token report. They count as not reported.
- Other ACP agents have no agreed usage report yet. They count as not reported.
- A turn that is stopped before Claude reports is missing from that session's total.
- Agent history is removed after 30 days by default, and its token reports go with it. Those sessions still count as sessions that did not report, so the gap is visible. Keeping the totals longer needs a small change to the agent-work database.

## Worked example

Today is 24 December 2026. The Release milestone ends on 31 December.

| Task | Size, complexity | Status | Lead | Helped | Logged | Amount |
|---|---|---|---|---|---|---|
| Installer | L, hard | Done | Edgar | – | 120 min | 7.5 |
| Restore | M, medium | Done | John | Iris | John 90, Iris 30 | 3.6 |
| Keyboard, ends 5 January | S, routine | In progress | Edgar | Iris | – | 2 |
| Notes, no milestone | M, hard | Open | John | – | – | not started |
| Website, no milestone | XS, medium | Done | Mark, removed | – | – | 1.2 |

| Contributor | Sum | Exact | Shown | Tokens | Sessions reporting |
|---|---|---|---|---|---|
| Edgar (agent) | 7.5 + 1 = 8.5 | 59.44% | 60% | 1.5M | 2 of 2 |
| John (person) | 2.7 | 18.88% | 19% | – | – |
| Iris (agent) | 0.9 + 1 = 1.9 | 13.29% | 13% | 0.4M | 1 of 2 |
| Mark (agent, removed) | 1.2 | 8.39% | 8% | 0.15M | 1 of 1 |
| **Total** | **14.3** | | **100%** | **2.05M** | **4 of 5** |

Agents 81%, people 19%. One task was shared by logged time and one equally. Three of five tasks are done (60%). The project is at risk because Keyboard ends after the milestone.

## Speed

650 tasks with 1,000 sessions, 20 projects and 40 milestones take about 9 ms on the development Mac (Node 26). The test fails above 100 ms.
