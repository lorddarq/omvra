# UI 2.0 redesign: functionality gaps and delivery plan

**Status:** Scope approved by Sorin on 2026-12-24. Documented, not implemented.
**Date:** 2026-12-24
**Design:** Figma file "Omvra", page "UI 2.0". Section IDs are given per area below.
**Replaces for planning:** [UI 2.0 Implementation PRD](UI-2.0-IMPLEMENTATION-PRD.md) (June 2026). Its milestone shipped. It moved People and Agents *into* Settings; the current design gives them their own views.
**Storage design:** [Workspace storage portability](../architecture/workspace-storage-portability.md)

## Outcome

Omvra looks and works as designed in UI 2.0, and what the new screens show is backed by real data. People can also keep their workspace in a folder they choose and carry on from another computer.

**Who it is for:** one person planning work and running AI agents, who may switch between computers.

### Not in this milestone

- Several people sharing a workspace, a phone app, or an Omvra-hosted service.
- More than one agent running at a time. The one-session rule stays.
- One agent starting another by itself. The contract is written here; building it comes later.
- Redrawing the Goals canvas. No UI 2.0 design exists for it.
- Billing-grade token or cost figures. All token numbers are estimates.

## Gaps by area

**Kind:** *Look* = exists, needs the new design. *Missing* = no code for it. *Data* = the interface needs data or behaviour that does not exist. *Design* = the design itself is incomplete.

### Foundations and navigation (components 1502:4719, sidebar 1497:2265)

| ID | Gap | Kind |
| --- | --- | --- |
| F1 | Views switch from a header toggle with four entries: timeline, kanban, roadmap and goals. The design uses a collapsible sidebar with separate views. | Missing |
| F2 | The design uses the Geist font. The app uses the system font and `fonts.css` is empty. | Look |
| F3 | The design's main action is orange. Code tokens define it as blue (`#1a60cb`). Figma has colour ramps but no named variables for action, text, surface or border. | Design, Look |
| F4 | Shared controls (buttons, fields, dropdowns, toasts, tables, date navigation) differ from the Figma components. Some duplicates remain from the last clean-up. | Look |
| F5 | The expanded sidebar lists Dashboard, which has no screen, and leaves out Calendar. A Notifications icon exists without a screen. | Design |
| F6 | No designs for dark mode or narrow windows. Dark mode works from tokens in the code. | Design |

### Planning views (1504:5654)

| ID | Gap | Kind |
| --- | --- | --- |
| V1 | Calendar view, week and month, with multi-day bars, "2 more" overflow and adding from a day. | Missing |
| V2 | Timeline, Kanban and Milestones need the new toolbar, cards and headers. Their existing filters stay. | Look |
| V3 | 51 empty-state designs (1733:25814) for no data, no filter results and first use. | Look |

### Projects (1917:32352)

| ID | Gap | Kind |
| --- | --- | --- |
| P1 | Project directory grouped by health, with progress, work in flight, next milestone and team. | Missing |
| P2 | Project page: tasks by status, milestones, details, and default folder and runtime. | Missing |
| P3 | Allocation split between people and agents, per project and per milestone. | Missing, Data |
| P4 | Estimated contribution: task size × complexity, with shared tasks split by logged time. | Data |
| P5 | Project PDF report. Task, milestone and person reports exist and can be reused. | Missing |
| P6 | Projects today hold only a name, description, colour and folder. Health and progress must be calculated, not stored. | Data |

### People (1970:55698)

| ID | Gap | Kind |
| --- | --- | --- |
| H1 | People have their own view, grouped by workload. Today they are in Settings. | Missing |
| H2 | Assign tasks from a person, with a preview of the resulting load. | Missing |
| H3 | Deleting a person unassigns all their tasks. The design offers to hand them over. | Data |

### Agents (1917:32352, 1949:43390)

| ID | Gap | Kind |
| --- | --- | --- |
| A1 | Agents have their own view: profile, work in progress and past sessions. | Missing |
| A2 | An agent cannot keep a preferred model. The start check looks for one, but the person record has no such field and saving drops it. | Data |
| A3 | No provider per agent, so there is no provider icon and no mismatch warning. | Data |
| A4 | Preferred skills exist only as names inside instruction text. The design needs a list, including free-text names Omvra cannot check. | Data |
| A5 | Import a profile from Markdown, with a review step before anything is replaced. | Missing |
| A6 | Add skills by picking, typing or dropping files, saved in a skills folder in Documents and set in Settings. | Missing |
| A7 | Reports with estimated tokens per agent and for all agents. Sessions record what the provider reported, but nothing adds it up across tasks. | Data |

### Connecting agents (ACP 1874:36732, MCP 1874:36731)

| ID | Gap | Kind |
| --- | --- | --- |
| C1 | ACP setup means typing an exact path and arguments. The wizard finds installed agent apps. A list of likely folders already exists. | Missing |
| C2 | Start task without a connection should open the wizard, then carry on starting the task. | Missing |
| C3 | Claude's sign-in state is reported as unknown. Codex's is known. The wizard must be honest about this. | Data |
| C4 | The connection test gives one result. The design lists each check. | Data |
| C5 | MCP setup has no list of connected apps. The server already receives each app's name when it connects. | Data |
| C6 | Changing MCP access, host or port needs a manual restart. The design does it for the person and offers a free port. | Data |
| C7 | The "local command" uses a path that exists only in the source code, so it likely fails in the installed app. To be confirmed. | Data |

### Tasks, milestones and agent sessions (1953:43031)

| ID | Gap | Kind |
| --- | --- | --- |
| T1 | Task manager with Session, Details and History tabs, live output and a message box, in 12 session states. | Look, Data |
| T2 | See and answer an agent's work from the Agents view without leaving it. | Missing |
| T3 | Bursts of agent output can freeze the interface. Must be fixed before T1. | Data |
| T4 | An agent asks to bring in another agent. The person approves and the first one pauses. | Contract only |
| T5 | Milestone editor with inline goals, and task linking that warns when a task ends after the milestone. | Look, Missing |

### Settings, dialogs and first use (1699:10150, 1733:25811, 1733:25815)

| ID | Gap | Kind |
| --- | --- | --- |
| G1 | New Settings structure. People and Agents leave; ACP stays. Two older Settings frames still show them and should be ignored. | Look |
| G2 | Dialogs for columns, swimlanes, deletes, contributors, data maintenance and updates. | Look |
| G3 | Onboarding tour and Help describe the old navigation. | Look |

### Storage

| ID | Gap | Kind |
| --- | --- | --- |
| D1 | Every change rewrites the full 5.18 MB workspace file. | Data |
| D2 | A failed save falls back to browser storage without telling the person. | Data |
| D3 | The data folder cannot be chosen or linked. | Missing |
| D4 | No way to carry a workspace from one computer to another. | Missing |
| D5 | Attachments use absolute paths and break on another computer. | Data |
| D6 | "Storage usage" measures the browser, not the workspace. | Data |
| D8 | No defined way to bring a 1.0 workspace into 2.0. It has to cover upgrading in place and opening a 1.0 backup file, for every task field, comment, time entry, attachment, agent contribution and archived task. | Missing |
| D7 | No designs for choosing a folder, "safe to switch" status or recovering when two copies differ. | Design |

## Delivery plan

One milestone. "Existing" tasks are already in Omvra and are reused with their notes kept.

| # | Task | Owner | After | Gaps |
| --- | --- | --- | --- | --- |
| 1 | Close the design gaps and name the design tokens | Ulysses | – | F3 F5 F6 D7 |
| 2 | Research how linked and synced folders behave | Remy | – | D4 |
| 3 | Settle the storage and data folder contract | Arc | 2 | D3 D4 D5 |
| 4 | Save only what changed, through one storage service | Edgar | – | D1 D2 D6 |
| 5 | Move the workspace to a local SQLite database, including the 1.0 → 2.0 migration | Edgar | 3, 4 | D1 D8 |
| 6 | Let people choose and link their data folder | Edgar | 5 | D3 D5 |
| 7 | Carry the workspace between computers through the folder | Edgar | 6 | D4 |
| 8 | Build the data folder, switching and recovery screens | Ted | 1, 7, 10 | D3 D4 D7 |
| 9 | Prove storage and switching computers are safe | Teddy | 8 | D1–D5 D8 |
| 10 | Apply the new tokens, font and shared controls (existing) | Ted | 1 | F2 F3 F4 |
| 11 | Build the sidebar and new view navigation | Ted | 10 | F1 F5 |
| 12 | Restyle Timeline, Kanban and Milestones with empty states | Ted | 11 | V2 V3 |
| 13 | Build the Calendar view | Ted | 11 | V1 |
| 14 | Calculate project health, contribution and token use | Edgar | 4 | P3 P4 P6 A7 |
| 15 | Build the Projects view and PDF report | Ted | 11, 14 | P1 P2 P3 P5 |
| 16 | Build the People view and task handover | Ted | 11 | H1 H2 H3 |
| 17 | Save model, provider and skills with each agent (existing) | Edgar | 4 | A2 A3 A4 |
| 18 | Resolve skills from the folders set in Settings (existing) | Edgar | 17 | A6 |
| 19 | Build the Agents view, editing, import and reports | Ted | 11, 14, 17 | A1 A5 A7 |
| 20 | Add skills by picking, typing or dropping (existing) | Ted | 18, 19 | A4 A6 |
| 21 | ACP connection wizard (existing) | Edgar | 10 | C1–C4 |
| 22 | MCP connection wizard (existing) | Edgar | 10 | C5–C7 |
| 23 | Stop agent output from freezing the interface (existing) | Edgar | – | T3 |
| 24 | Build the task manager and in-place agent sessions | Ted | 19, 23 | T1 T2 |
| 25 | Write the contract for bringing in a second agent | Arc | – | T4 |
| 26 | Build the milestone editor and refresh all dialogs | Ted | 10 | T5 G2 |
| 27 | Restructure Settings | Ted | 16, 19, 21, 22 | G1 |
| 28 | Update onboarding, Help and interface wording | Cora | 13, 15, 24, 26, 27 | G3 |
| 29 | Accept the full redesign | Teddy | 9, 12, 20, 25, 28 | All |

**Longest chain, storage:** 2 → 3 → 5 → 6 → 7 → 8 → 9.
**Longest chain, interface:** 1 → 10 → 11 → 19 → 24 → 28 → 29.

The two tracks meet at tasks 4 and 8. Task 4 comes first for both, because the new screens read and write through it. Ted carries 12 tasks and Edgar 10, so those two set the pace.

## Rules for every task

- Read `AGENTS.md`, `design.md`, this plan and the linked Figma section first.
- Task, contribution and Goal completion come only from governed commands, never from a session ending.
- Calculated numbers (health, contribution, tokens) say how they were estimated and show "not reported" when data is missing. Never show zero for unknown.
- Every screen covers loading, empty, error and long-content states, keyboard use, visible focus and reduced motion.
- Evidence is test output plus screenshots beside the Figma frame. "Looks right" is not evidence.
- An agent moves finished work to human review. Sorin accepts visual and product changes. Teddy verifies behaviour.

## Accepted when

1. Every gap above is implemented, or moved out with Sorin's agreement and a named follow-up.
2. Each screen matches its Figma frame, with differences written down.
3. The storage proof list in the storage note passes on two real Macs.
4. A 1.0 workspace upgrades to 2.0 without loss, both in place and from a 1.0 backup file, and can be restored from its backup.
5. `test:workspace-contracts`, `mcp:smoke` and `build` pass, and the packaged app is checked.

## Risks

| Risk | What we do |
| --- | --- |
| Storage changes lose real work | Verified backup, single switch-over, crash tests, the shared folder marked Beta |
| Ted and Edgar become the bottleneck | Calendar, People and Projects can move to another agent once task 11 is done |
| Screens are built on the old storage calls and redone | Task 4 before any screen that adds data |
| Token figures are read as cost | Label as estimates; state how many sessions reported usage |
| Existing agent-session work is still in review | Finish "ACP lifecycle: separate reusable sessions from task execution turns" before task 24 |

## Open decisions

| # | Decision | Recommendation |
| --- | --- | --- |
| U-1 | Dashboard and Notifications have no screens | Leave out of the sidebar until designed |
| U-2 | Main action colour, orange or blue | Orange, as in the current designs, if contrast passes |
| U-3 | Dark mode in this milestone | **Decided 2026-12-24:** an Appearance choice in Settings, light by default. It has no Figma design yet |
| U-4 | Moving between computers | Sorin set the direction: one person switching computers. The live database stays local and finished copies go in the folder (S-1 in the storage note). Sorin accepts this with task 3 |
| U-5 | Schedule | **Decided 2026-12-24:** 4 January to 26 March 2027, both tracks in parallel. Not based on measured pace |

## Omvra records

Milestone: `milestone-604abeda-814a-4a80-9e17-ee06d9338981`, created and checked 2026-12-24. Nothing here has been started.

| # | Dates (2027) | Task ID |
| --- | --- | --- |
| 1 | 4 Jan – 12 Jan | `task-3d449103-7042-4160-b9c0-9b135fb15f44` |
| 2 | 4 Jan – 8 Jan | `task-4718073b-0d19-4a7a-8aea-4b0a54a3d120` |
| 3 | 11 Jan – 15 Jan | `task-10b28f4c-f5b2-4c68-8886-9eeee117fd54` |
| 4 | 4 Jan – 15 Jan | `task-8f67c2e3-17b8-4179-b6eb-120be7260c5b` |
| 5 | 18 Jan – 29 Jan | `task-46ad0bf0-5d7c-4a1b-bae8-69c34bcec9b9` |
| 6 | 1 Feb – 5 Feb | `task-4d95f3ff-38f7-4ea5-a17a-8117ddf3ef8d` |
| 7 | 8 Feb – 19 Feb | `task-b57c34a7-b523-416b-842c-41ec34823fe9` |
| 8 | 22 Feb – 3 Mar | `task-3b6cc956-d8b5-4ae7-be01-1acf5860de79` |
| 9 | 4 Mar – 12 Mar | `task-29e83074-29d0-4730-ac1c-18d4bfa9bd6e` |
| 10 | 13 Jan – 20 Jan | `task-4d67421c-1485-417e-baa9-47be4756c266` |
| 11 | 21 Jan – 27 Jan | `task-0c73caf5-9fa9-4064-9ce7-1b2bedfe6ae1` |
| 12 | 28 Jan – 5 Feb | `task-89e817d5-900b-49b1-96f6-fc6c200ef5fb` |
| 13 | 28 Jan – 8 Feb | `task-b3e3d65c-eae7-462c-989f-de75624677eb` |
| 14 | 18 Jan – 27 Jan | `task-608119ff-e39c-47f9-a67f-62bd460a9542` |
| 15 | 8 Feb – 17 Feb | `task-6fcaa74f-01b4-4443-b70b-5ab36e826255` |
| 16 | 1 Feb – 9 Feb | `task-57226c04-2e4b-4fac-bf20-a276ec7dec87` |
| 17 | 18 Jan – 22 Jan | `1796890735898` |
| 18 | 25 Jan – 29 Jan | `task-d8208e1b-3986-4c00-9cbd-9c93f22197a4` |
| 19 | 10 Feb – 19 Feb | `task-edf5a3ec-2e84-4c95-b247-46ebdfb983d3` |
| 20 | 22 Feb – 26 Feb | `task-8c460135-0009-49b4-83c2-9d2ff0038864` |
| 21 | 21 Jan – 29 Jan | `1796214334168` |
| 22 | 1 Feb – 9 Feb | `1796214345524` |
| 23 | 4 Jan – 13 Jan | `task-68c00518-c10c-491d-889f-c80c296ed421` |
| 24 | 22 Feb – 5 Mar | `task-dd9fc31a-220a-4180-af2a-be7f398f4dce` |
| 25 | 18 Jan – 22 Jan | `task-29a14a0f-f3cd-41a7-850b-41cfc8065132` |
| 26 | 21 Jan – 3 Feb | `task-40a390b1-1f22-4f1f-ae2e-cabb7f7fdef7` |
| 27 | 22 Feb – 2 Mar | `task-95fcfa92-31b5-491c-8b52-2250b6998b47` |
| 28 | 8 Mar – 12 Mar | `task-f234cb09-a5d6-4975-b65f-06285ed7a857` |
| 29 | 15 Mar – 26 Mar | `task-bb8c898b-c36f-49dc-b91d-fc8a850ed8bb` |
