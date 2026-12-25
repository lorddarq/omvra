# Wording changes, before and after

Made from the replacement lists used for the review. Texts with values filled in while the app runs are left out. A few texts were changed again later; the app is right where they differ.

| File | Before | After |
| --- | --- | --- |
| AgentInstructionFields.tsx | Tone and collaboration style | The tone it uses with you |
| AgentInstructionFields.tsx | How the agent communicates progress | How and when it tells you about progress |
| AgentInstructionFields.tsx | Decision heuristics and preferences | How it makes decisions |
| AgentInstructionFields.tsx | What to avoid behaviorally | What it should avoid |
| AgentInstructionFields.tsx | Keep this persona-level and reusable across tasks. | Write what is true for every task, not just one. |
| AgentInstructionFields.tsx | Preferred workflow or sequence of checks | The steps it follows, in order |
| AgentInstructionFields.tsx | Tools, files, or surfaces to inspect first | The files or tools it looks at first |
| AgentInstructionFields.tsx | Validation and handoff expectations | What it checks before it hands work back |
| AgentInstructionFields.tsx | Reusable output or reporting format | How its results should look |
| AgentInstructionFields.tsx | Keep this procedural and task-execution oriented. | Write steps the agent can follow. |
| AgentInstructionFields.tsx | Describe how this agent should generally behave across assigned tasks... | For example: Be brief. Ask before you change the plan. |
| AgentInstructionFields.tsx | Describe reusable operational guidance such as workflow, checks, tools, or handoff expectations... | For example: Read the brief first. Check every link before you hand work back. |
| AgentInstructionFields.tsx | User-authored workspace context only. These fields do not override system, developer, tool, security, or task instructions. | The agent reads these with every task. If a task says something different, the task comes first. |
| AgentPreferenceFields.tsx | Provider | Agent app |
| AgentPreferenceFields.tsx | Connection default | The app’s usual model |
| AgentPreferenceFields.tsx | If a project runs on another provider, its default model is used and Omvra warns you before starting. | If a project uses another agent app, that app’s usual model is used and Omvra tells you before starting. |
| AgentPreferenceFields.tsx | Found in the operational instructions. | Named in the operational instructions. |
| AgentPreferenceFields.tsx | : 'the provider | : 'the agent app |
| AgentSessionSupervisor.tsx | Agent history could not be saved. Cancel and pending input remain available; new work is paused. | Omvra couldn’t save the agent’s history, so no new work can start. You can still stop the agent or answer it. |
| AgentSetupWizard.tsx | Another ACP agent | Another agent app |
| AgentSetupWizard.tsx | Set up another ACP agent | Set up another agent app |
| AgentSetupWizard.tsx | OpenCode, or any app that supports ACP | OpenCode, or any app that supports ACP (Agent Client Protocol) |
| AgentSetupWizard.tsx | Omvra can start any app that supports ACP. | Omvra can start any app that supports ACP (Agent Client Protocol). The app’s own help says if it does. |
| AgentSetupWizard.tsx | Arguments | Extra start options |
| AgentSetupWizard.tsx | Approval prompts | When the agent asks you |
| AgentSetupWizard.tsx | Ask for untrusted actions | Ask for anything not known to be safe |
| AgentSetupWizard.tsx | Something in the setup is not accepted | Something in the setup doesn’t work |
| AgentSetupWizard.tsx | Task access is set to Read Only. | Connected apps can only read right now. |
| AgentSetupWizard.tsx | The full path to the app’s command. | The full path of the app’s command on this computer. For example, /usr/local/bin/opencode. |
| AllocationTable.tsx | Estimated contribution | Estimated share |
| AllocationTable.tsx | Estimate from task size and complexity. Tokens as reported by providers. | Estimated from task size and complexity. Tokens are what each agent app reported. |
| AppPanels.tsx | Swimlane dialog | Project dialog |
| AppPanels.tsx | Loading swimlane dialog... | Loading project… |
| AppPanels.tsx | Loading milestone details... | Loading milestone… |
| AppPanels.tsx | Loading milestone dialog... | Loading milestone… |
| GoalTemplatesPopover.tsx | Add a goal template | Add a template |
| GoalTemplatesPopover.tsx | Start from a goal template | Start from a template |
| GoalTemplatesPopover.tsx | Add a ready-to-shape workflow to the canvas. | Pick a ready-made workflow, then change it to fit. |
| KanbanToolbar.tsx | Add board | Add column |
| ColumnDialog.tsx | New Kanban Board | New column |
| ColumnDialog.tsx | Edit Column | Edit column |
| ColumnDialog.tsx | Workload classification | Counts as work in |
| ColumnDialog.tsx | Roadmap stage | Stage on milestones |
| ColumnDialog.tsx | Milestones and workload count tasks by these two settings. | These two settings decide how tasks in this column count towards a person’s load and a milestone’s progress. |
| McpSetupWizard.tsx | Any app that supports MCP | Any app that supports MCP (Model Context Protocol) |
| McpSetupWizard.tsx | The token has expired | The access token has expired |
| McpSetupWizard.tsx | Require a token | Require an access token |
| McpSetupWizard.tsx | Bearer token | Access token (bearer) |
| McpSetupWizard.tsx | Connected agents are turned off | Connected apps are turned off |
| McpSetupWizard.tsx | Continuing also turns on connected agents. | Continuing also lets connected apps use this workspace. |
| MilestoneExecutionAction.tsx | Native ACP | Agent app (ACP) |
| MilestoneExecutionAction.tsx | Native Codex app-server | Codex |
| MilestoneExecutionAction.tsx | Native Claude stream-json | Claude Code |
| MilestoneExecutionAction.tsx | External handoff | Opens outside Omvra |
| MilestoneExecutionAction.tsx | Not resolved | Not set up |
| MilestoneExecutionAction.tsx | Runtime profiles could not be loaded. | Omvra couldn’t load your agent apps. Try again. |
| MilestoneExecutionAction.tsx | Task is already complete. | This task is already done. |
| MilestoneExecutionAction.tsx | A working folder could not be resolved. | No folder is set. Choose one on the task or its project. |
| MilestoneExecutionAction.tsx | Dependency pending: | Waiting for: |
| MilestoneExecutionAction.tsx | No assignee configured. | No one is assigned. Choose an agent on the task. |
| MilestoneExecutionAction.tsx | Runtime is unavailable. | The agent app isn’t available. Check it in Settings → Agent apps. |
| MilestoneExecutionAction.tsx | External handoff requires a separate explicit action. | This agent app opens outside Omvra. Start it from the task. |
| MilestoneExecutionAction.tsx | Milestone preflight failed. | Omvra couldn’t check this milestone. Try again. |
| MilestoneExecutionAction.tsx | Milestone preflight could not complete | Omvra couldn’t check this milestone |
| MilestoneExecutionAction.tsx | Resolving tasks, dependencies, runtimes, and active sessions… | Checking what can start… |
| MilestoneExecutionAction.tsx | accepted contribution | accepted part |
| MilestoneSections.tsx | Basic Information | Basics |
| MilestoneSections.tsx | Status Composition | Tasks by status |
| MilestoneSections.tsx | This dependency cannot be added because it would create a circular dependency chain where these tasks end up blocking each other. | This can’t be added, because the two tasks would then wait for each other. |
| MilestoneSections.tsx | Why this dependency is blocked | Why this can’t be added |
| OnboardingChecklist.tsx | Add a new task and assign it to yourself. | Give it a name. You can add dates and people later. |
| OnboardingChecklist.tsx | Create a new agent profile or a new person to assign tasks to. | Tasks can be assigned to people you work with or to AI agents. |
| OnboardingChecklist.tsx | Move a task from one board to another by dragging and dropping it. | On the Kanban board, drag a task to the next column. |
| PersonEditorCards.tsx | Human | Person |
| PersonEditorCards.tsx | Agentic (sub-agent) | Agent |
| PreferencesPanel.tsx | The public URL is reachable from other computers. Add a token before sharing it. | Other computers can reach the public address. Add an access token before you share it. |
| SettingsPanel.tsx | Preferences, agent connections, local data, updates and help. | Preferences, agents, your data, updates and help. |
| settingsPages.ts | Agent activity cache | Agent history |
| settingsPages.ts | Miscellaneous | About Omvra |
| TaskAssignmentPopover.tsx | Overseer | Lead |
| TaskAssignmentPopover.tsx | Contributors unavailable: no agentic assignee | Contributors: assign the task to an agent first |
| TaskAssignmentPopover.tsx | No agentic assignee | Assign an agent first |
| TaskAssignmentPopover.tsx | Your agents don’t accept work from other agents. Turn on delegation in an agent’s profile. | None of your agents can help other agents yet. Turn it on in an agent’s profile. |
| TaskAssignmentPopover.tsx | Eligible agent | Can help |
| TaskAssignmentPopover.tsx | Subagent | Agent |
| TaskAssignmentPopover.tsx | Human contributor | Person |
| TaskAssignmentPopover.tsx | Scope from role | Part taken from the role |
| TaskAssignmentPopover.tsx | Define this contributor's task-specific responsibility | What this agent does on this task |
| TaskAssignmentPopover.tsx | Scope is required when the contributor has no reusable role. | Say what this agent should do, because it has no role to go by. |
| TaskAssignmentPopover.tsx | This person is unavailable. Remove the pending contribution or restore the person before applying. | This agent was deleted. Remove it from the task to continue. |
| TaskAssignmentPopover.tsx | Unavailable for new delegation. Existing work is preserved. | Can’t take new work from other agents. Work it already has is kept. |
| TaskAssignmentPopover.tsx | Human contributors are not supported. Remove this contribution before applying. | Only agents can be contributors. Remove this person to continue. |
| TaskAssignmentPopover.tsx | Resolve this contribution in Collaboration before removing it | Finish or cancel this agent’s work before removing it |
| TaskAssignmentPopover.tsx | Resolve active contributor work before changing the assignee. | Finish the contributors’ work before you change the assignee. |
| TaskContextHistorySection.tsx | System generated | Written by Omvra |
| TaskContextHistorySection.tsx | Human authored | Written by a person |
| TaskContextHistorySection.tsx | Agent authored | Written by an agent |
| TaskContextHistorySection.tsx | Context History | Task history |
| TaskContextHistorySection.tsx | Add Checkpoint | Add a note |
| TaskContextHistorySection.tsx | Meaningful history is summarized here. Current task fields and acceptance gates remain authoritative. | Decisions, handovers and other important moments. The task itself always has the latest details. |
| TaskContextHistorySection.tsx | Decision or handoff summary | What was decided or handed over |
| TaskContextHistorySection.tsx | Save checkpoint | Save note |
| TaskContextHistorySection.tsx | Loading context history… | Loading history… |
| TaskContextHistorySection.tsx | Loading supporting sources… | Loading details… |
| TaskContextHistorySection.tsx | Source details are unavailable in this environment. | Open the Omvra desktop app to see the details. |
| TaskContextHistorySection.tsx | This checkpoint was saved without links to tasks, files or comments. | This note isn’t linked to any tasks, files or comments. |
| TaskDependenciesSection.tsx | Cycle | Would loop |
| TaskDetailsActionMenu.tsx | Copy Task Info | Copy task info |
| TaskDetailsDialog.tsx | Context History | Task history |
| TaskDetailsDialog.tsx | Unknown swimlane | Unknown project |
| TaskDetailsDialog.tsx | Agentic' : 'Human | Agent' : 'Person |
| TaskDetailsDialog.tsx | No roadmap milestone | No milestone |
| TaskDetailsDialog.tsx | Basic Information | Basics |
| TaskDetailsDialog.tsx | Basic Info | Basics |
| TaskDetailsDialog.tsx | Task Size | Size |
| TaskDetailsDialog.tsx | Load Points | Load points |
| TaskDetailsDialog.tsx | Load Contribution | Share of capacity |
| TaskDetailsDialog.tsx | Primary Project | Main project |
| TaskDetailsDialog.tsx | Review task details and markdown description. | Everything about this task. |
| TaskDetailsDialog.tsx | Review the Dependencies section below and resolve the blocking reason. | See Dependencies below for what this task is waiting for. |
| TaskSummarySection.tsx | Review the blocking reason and resolve it before starting work. | Something is in the way. Sort it out before starting work. |
| TaskSummarySection.tsx | Task Size | Size |
| TaskSummarySection.tsx | Load Points | Load points |
| TaskSummarySection.tsx | Load Contribution | Share of capacity |
| TaskDialog.tsx | Context History | Task history |
| TaskDialog.tsx | Basic Information | Basics |
| TaskDialog.tsx | Basic Info | Basics |
| TaskDialog.tsx | Edit Task | Edit task |
| TaskDialog.tsx | Create Task | New task |
| TaskDialog.tsx | Edit the task details below. | Change anything you need, then update. |
| TaskDialog.tsx | Enter the task details below. | Only the name is needed. You can add the rest later. |
| TaskDialog.tsx | Timeline Project | Project on the Timeline |
| TaskDialog.tsx | Search Project: | Find a project: |
| TaskDialog.tsx | No timeline project | Not on the Timeline |
| TaskDialog.tsx | No roadmap milestone | No milestone |
| TaskDialog.tsx | Execution | For agents |
| TaskDialog.tsx | Repository folder override | Folder for this task |
| TaskDialog.tsx | Use the timeline project default | Use the project’s folder |
| TaskDialog.tsx | Used before the selected timeline project’s default working folder. | Agents work in this folder instead of the project’s own. |
| TaskDialog.tsx | Notes & Details | Notes and details |
| TaskDialog.tsx | Write notes in markdown... | Write anything that helps. Markdown works too. |
| TaskDialog.tsx | Start Date: | Start date |
| TaskDialog.tsx | End Date: | End date |
| TaskDialog.tsx | End date cannot be earlier than start date. | The end date is before the start date. |
| TaskDialog.tsx | Derived from “ | From “ |
| TaskDialog.tsx | Roadmap: | Milestones: |
| TaskDialog.tsx | Workload: | Load: |
| ImportAgentsDialog.tsx | or a JSON file from Export profiles | or the file you got from Export profiles |
| MilestoneDetailsDialog.tsx | Roadmap milestone | Milestone |
| MilestoneDetailsDialog.tsx | Review milestone details, linked tasks, and dependency context. | Dates, progress and tasks of this milestone. |
| MilestoneDetailsDialog.tsx | Clipboard is unavailable | Omvra couldn’t copy this. Try again. |
| MilestoneDetailsDialog.tsx | Date Range | Dates |
| MilestoneDetailsDialog.tsx | Late Tasks | Late tasks |
| TaskDetailsDialog.tsx | Clipboard is unavailable | Omvra couldn’t copy this. Try again. |
| SwimlaneDialog.tsx | Edit Project | Edit project |
| SwimlaneDialog.tsx | New Project | New project |
| SwimlaneDialog.tsx | Repository folder | Project folder |
| SwimlaneDialog.tsx | /absolute/path/to/project | /Users/you/Projects/website |
| SwimlaneDialog.tsx | Agents work in this folder unless a task names another one. | Agents work on the files in this folder, unless a task names another one. Leave it empty if no agent works here. |
| emptyStates.ts | Add people to plan work by assignee, then switch back here to schedule and review capacity. | Add the people you work with, then come back to see who does what and when. |
| emptyStates.ts | Click and drag inside a project row to create the first task on the timeline and assign it to that project. | Drag across a project’s row to add its first task. |
| emptyStates.ts | No roadmap milestones | No milestones yet |
| emptyStates.ts | Create a milestone to group task work around a project delivery point, then track composition and date risk here. | A milestone is a date your project works towards, like a launch. Create one to see which tasks lead up to it and what might be late. |
| emptyStates.ts | Adjust the roadmap filters or turn on completed work in Settings → Tasks to bring milestones back into view. | Change the filters, or show completed work in Settings → Tasks, to see more milestones. |
| emptyStates.ts | Reset Filters | Reset filters |
| emptyStates.ts | Link tasks to this milestone to show delivery progress and dependency context. | Link tasks to this milestone to see its progress and what waits for what. |
| emptyStates.ts | Link tasks to show delivery progress and dependencies. | Link tasks to see progress and what waits for what. |
| emptyStates.ts | Describe what this milestone delivers so tasks and agents share the same goal. | Say what this milestone delivers, so everyone works towards the same result. |
| emptyStates.ts | Add notes, scope or acceptance details so the task is easier to review and hand off. | Say what needs to happen and how you’ll know it’s done. |
| emptyStates.ts | Source material and supporting files will show up here. | Files you add to this task show up here. |
| emptyStates.ts | Add source material, exports and other supporting files to this task. | Add briefs, designs or anything else this task needs. |
| emptyStates.ts | Leave context, review notes or handoff details to keep the conversation with the work. | Leave a question, feedback or an update for the next person. |
| emptyStates.ts | Add a task from the same milestone when this one has to wait for it. | Does this task have to wait for another one? Add it here. |
| emptyStates.ts | No meaningful history yet | No history yet |
| emptyStates.ts | Comments, time logs, attachments and schedule changes don’t create checkpoints. | Decisions and handovers show up here. Comments, logged time, files and date changes don’t. |
| emptyStates.ts | Context history unavailable | History isn’t available here |
| emptyStates.ts | Open this workspace in the Omvra desktop app to see task context. | Open this workspace in the Omvra desktop app to see it. |
| emptyStates.ts | Add an agent to describe how it works and give it tasks, or import a profile from a Markdown file. | An agent is an AI helper you can give tasks to. Add one and describe how it should work, or import a profile you already have. |
| emptyStates.ts | There is no one this overseer can coordinate yet. Add a person or an agent first. | There is no other agent to help with this task yet. Add one first. |
| RoadmapToolbar.tsx | Show active work | Show active or archived work |
| UpdateAvailablePopup.tsx | Unable to download update | The update didn’t download |
| UpdateAvailablePopup.tsx | The download could not be completed. | Check your internet connection. |
| UpdateAvailablePopup.tsx | Would you like to retry? | Then try again. |
| UpdateAvailablePopup.tsx | Your current channel is the | You get updates from the |
| AboutSettings.tsx | Open contact email | Write an email |
| GeneralSettings.tsx | General preferences | General |
| GeneralSettings.tsx | Workspace-wide appearance and behavior preferences | How Omvra looks and behaves. |
| GeneralSettings.tsx | Condensed UI | Compact view |
| GeneralSettings.tsx | Use icon-only navigation and shorter filter controls across the workspace. | Show only icons in the sidebar and use smaller filters. |
| GeneralSettings.tsx | Use Omvra’s persistent scrollbar in Timeline and Milestones. Disable to use Chromium’s standard scrollbar. | Keep a scrollbar in view in Timeline and Milestones. Turn it off to use the standard one. |
| GeneralSettings.tsx | Performance logging | Record speed problems |
| GeneralSettings.tsx | Write private timing-only diagnostics to a local file for this and future app runs. | Saves how long things take to a file on this computer. It holds timings only, not your work. Useful when you report a problem. |
| GeneralSettings.tsx | Markdown appearance | Text formatting |
| GeneralSettings.tsx | Control how markdown content renders in task descriptions. These settings persist with your workspace backup. | How formatted text (Markdown) looks in task descriptions. Your backup includes these settings. |
| HelpSettings.tsx | Useful resources for learning and troubleshooting Omvra. | Learn the basics and find answers. |
| HelpSettings.tsx | No FAQs are available yet. | No answers here yet. |
| HelpSettings.tsx | No tutorials are available yet. | No guides here yet. |
| TasksSettings.tsx | Configure workload and roadmap behavior for your tasks. | Choose what your views show and what each column means. |
| TasksSettings.tsx | Completed work on Timeline and Roadmap | Completed work on Timeline and Milestones |
| TasksSettings.tsx | Show tasks and milestones classified as complete. | Keep showing tasks and milestones after they are done. |
| TasksSettings.tsx | Kanban workflow categories | What each Kanban column means |
| TasksSettings.tsx | Define what each column means. Names can stay completely custom. | Omvra uses this to work out progress and load. You can name your columns anything. |
| TasksSettings.tsx | Backlog | Not started |
| TasksSettings.tsx | Excluded | Don’t count |
| TroubleshootingSettings.tsx | MCP Test Command | Test the connection |
| TroubleshootingSettings.tsx | Only reads. Made from the current host, port and token. | Run this in Terminal. It only reads, and it uses your current address, port and token. |
| TroubleshootingSettings.tsx | MCP Write Command | Test a change |
| TroubleshootingSettings.tsx | Local Tunnel Command | Make your connection reachable from the internet |
| TroubleshootingSettings.tsx | Run this in Terminal to make your local connection reachable from the internet. Set an access token first. To stop it, press Ctrl + C in that window, or run pkill -f localtunnel if it runs in the background. | Set an access token first, because anyone with the address can try to connect. Then run this in Terminal. To stop it, press Ctrl + C in that window, or run pkill -f localtunnel if it runs in the background. |
| TroubleshootingSettings.tsx | Check agent connections and troubleshoot access issues. | For when an app can’t connect. These commands are technical, so you may want help from a developer. |
| UpdatesSettings.tsx | Release candidates | Early versions |
| UpdatesSettings.tsx | Check if there is a new version available to download. | See if there is a new version of Omvra. |
| UpdatesSettings.tsx | Release channel | Which updates you get |
| UpdatesSettings.tsx | Export a backup before installing this release candidate. | Save a backup before you install this early version. |
| UpdatesSettings.tsx | Backup exported for this update. | Backup saved for this update. |
| UpdatesSettings.tsx | Packaged builds only | Not available here |
| UpdatesSettings.tsx | Updater failed to load | Updates aren’t working |
| UpdatesSettings.tsx | Updater unavailable | Updates aren’t available |
| UpdatesSettings.tsx | Update issue | Something went wrong |
| UpdatesSettings.tsx | Auto-update checks run only in packaged Omvra builds. | Updates work only in the installed Omvra app. |
| UpdatesSettings.tsx | This packaged Omvra build could not load electron-updater: | Omvra couldn’t start its updater. Download the latest version from the Omvra website instead. Details: |
| UpdatesSettings.tsx | This packaged Omvra build could not load electron-updater. | Omvra couldn’t start its updater. Download the latest version from the Omvra website instead. |
| UpdatesSettings.tsx | Auto-update checks are unavailable in this build. | This version of Omvra can’t check for updates. |
| UpdatesSettings.tsx | Checking GitHub Releases for a newer Omvra build. | Looking for a newer version of Omvra. |
| UpdatesSettings.tsx | A release candidate is available. Export a backup before installing it. | An early version is available. Save a backup before you install it. |
| UpdatesSettings.tsx | A newer stable build is available to download. | A new version is ready to download. |
| UpdatesSettings.tsx | Downloading the update package in the background. | Downloading in the background. You can keep working. |
| UpdatesSettings.tsx | The release candidate is ready. Export a backup, then restart to install. | The early version is ready. Save a backup, then restart to install it. |
| UpdatesSettings.tsx | This Omvra build is up to date for the selected channel. | You have the latest version. |
| UpdatesSettings.tsx | The downloaded macOS build failed code-signature validation. Rebuild and republish the signed release artifact before retrying this update. | macOS couldn’t confirm that this download is genuine, so Omvra didn’t install it. Please report this from Settings → About. |
| UpdatesSettings.tsx | The downloaded update could not be installed. You can retry the install after the release artifact or installer issue is fixed. | The update couldn’t be installed. Try again, or report it from Settings → About if it keeps happening. |
| UpdatesSettings.tsx | The update check hit an error. You can retry from here. | Omvra couldn’t check for updates. Check your internet connection and try again. |
| UpdatesSettings.tsx | Choose stable releases or release candidates, then check for updates when needed. | Choose which updates you get, then check for a new version. |
| ActivitySettings.tsx | Review recent agent requests when troubleshooting behavior. | See what connected apps recently did in your workspace. |
| ActivitySettings.tsx | Recent requests from connected agents, recorded locally. Use this when an agent action does not behave as expected. | What connected apps asked Omvra to do. Kept on this computer. Look here when something changed that you didn’t expect. |
| ActivitySettings.tsx | No agent activity yet | Nothing here yet |
| ActivitySettings.tsx | Connect an agent, or refresh once activity starts. | Connect an app and its requests show up here. |
| ActivitySettings.tsx | Listener | Service |
| ActivitySettings.tsx | Authentication | Access token |
| ActivitySettings.tsx | Bound URL | Address |
| ActivitySettings.tsx | Listener settings applied. | Your settings are in use. |
| ActivitySettings.tsx | No benchmark summary yet | No summary yet |
| ActivitySettings.tsx | Success, failure, and timing metrics appear here. | How many requests worked, and how fast, shows up here. |
| ActivitySettings.tsx | Benchmark summary | Summary |
| ActivitySettings.tsx | Provenance groups | By app |
| ActivitySettings.tsx | Median | Typical time |
| ActivitySettings.tsx | Timing is unavailable for this sample. Older entries may have been recorded without it. | These requests were saved without timing. |
| ActivitySettings.tsx | Transport | Connection type |
| ActivitySettings.tsx | Audit ID | Reference |
| ActivitySettings.tsx | sampled redacted event | recent request |
| ActivitySettings.tsx | grouped locally. | . Private details are left out. |
| TaskAssignmentPopover.tsx | availableForAgentDelegation | availableForSubagentDelegation |
| UpdateAvailablePopup.tsx | Before each update you are asked to save a backup, so no data is lost. | Save a backup before each update, so you can always go back. |
| attention.ts | label: 'Blocked work | label: 'Blocked |
| attention.ts | This work cannot continue until its blocking reason is resolved. | Something is in the way, so this work can’t continue. |
| attention.ts | Review dependencies or the blocking reason before starting work. | Check what the task is waiting for, then start again. |
| attention.ts | label: 'Pending review | label: 'Ready for review |
| attention.ts | Work is waiting for a person to inspect the outcome. | The work is waiting for someone to check it. |
| attention.ts | Open the task or handoff details and review the outcome. | Open the task and check the result. |
| attention.ts | label: 'Active execution | label: 'Working |
| attention.ts | An agent is currently working on this item. | An agent is working on this now. |
| attention.ts | Open the session to monitor progress or provide guidance. | Open the session to follow along or send a message. |
| attention.ts | label: 'Failed execution | label: 'Failed |
| attention.ts | The last execution failed and needs attention before it can continue. | The agent stopped because something went wrong. |
| attention.ts | Review the runtime details, then retry or reset the execution. | Open the session to see why, then start again. |
| attention.ts | label: 'Human input required | label: 'Needs your answer |
| attention.ts | The agent is waiting for a person before it can continue. | The agent has a question and is waiting for you. |
| attention.ts | Open the session and answer the pending request. | Open the session and answer. |
| attention.ts | label: 'Permission required | label: 'Needs your permission |
| attention.ts | Open the session and review the permission request. | Open the session and choose Allow or Deny. |
| attention.ts | The planned date has passed while work remains unfinished. | The end date has passed and the work isn’t done. |
| attention.ts | Review the schedule and remaining work, then update the plan. | Finish it, or choose a new date. |
| attention.ts | The required context is prepared and no blocker is recorded. | Everything the agent needs is in place. |
| attention.ts | This work has reached its terminal state. | This work is done. |
| attention.ts | No action is pending; reopen or reset only if more work is needed. | Nothing to do. Reopen it only if more work is needed. |
| attention.ts | label: 'Last batch completed | label: 'Agent finished a step |
| attention.ts | The latest work batch finished, but that does not by itself mean the task is complete. | The agent finished this round of work. The task may not be done yet. |
| attention.ts | Review the outcome, then continue the task or mark it complete. | Check the result, then let the agent continue or mark the task done. |
| attention.ts | label: 'Outcome needs review | label: 'Check the result |
| attention.ts | The agent delivered an outcome, but the task status was not updated. | The agent handed something in but didn’t move the task. |
| attention.ts | Inspect the outcome and move the task to review or complete it when verified. | Check the result, then move the task yourself. |
| attention.ts | label: 'Interrupted work | label: 'Interrupted |
| attention.ts | The previous work session stopped before the task reached a terminal outcome. | The session stopped before the work was finished. |
| attention.ts | Resume the task or start a new session from the saved context. | Resume it, or start a new session. The task’s details are kept. |
| attention.ts | label: 'Run stopped | label: 'Stopped |
| attention.ts | The agent run was stopped before it finished. The task status is unchanged. | The agent was stopped before it finished. The task stays where it was. |
| attention.ts | Continue or restart the task when more work is needed. | Continue or restart when you’re ready. |
| attention.ts | No agent session is connected to this task right now. | No agent is working on this task right now. |
| attention.ts | Open the session and continue the task if more work is needed. | Open the session to continue if more work is needed. |
| attention.ts | Omvra is connecting the assigned agent and preparing the work session. | Omvra is starting the agent. |
| attention.ts | Keep supervision open while the runtime connects. | This can take a moment. |
| attention.ts | The agent is stopping the current run. | The agent is stopping. |
| attention.ts | Wait for the stop to finish before starting another run. | Wait until it has stopped before you start again. |
| agentRuntimeActivity.ts | Work session created | Session started |
| agentRuntimeActivity.ts | The agent opened a session for this task. | The agent is ready to work on this task. |
| agentRuntimeActivity.ts | Task instructions accepted | Agent read the task |
| agentRuntimeActivity.ts | Agent run failed | Agent ran into a problem |
| agentRuntimeActivity.ts | Agent work was interrupted | Agent was interrupted |
| agentRuntimeActivity.ts | Agent finished the latest run | Agent finished this round |
| agentRuntimeActivity.ts | Task reasoning finished | Finished thinking |
| agentRuntimeActivity.ts | Authentication is required before this connection can start. | You need to sign in before this connection can start. |
| agentRuntimeActivity.ts | This configured connection did not start. | This connection didn’t start. |
| agentRuntimeActivity.ts | Server names were not captured for these earlier events. | The names of these connections weren’t saved. |
| agentRuntimeActivity.ts | Provider usage updated | Token use updated |
| agentRuntimeActivity.ts | Agent warning reported | The agent gave a warning |
| agentRuntimeActivity.ts | The agent did not expose warning details to this view. | It didn’t say why. |
| agentRuntimeActivity.ts | Agent encountered an error | The agent had an error |
| agentRuntimeActivity.ts | The agent reported an error. | It didn’t say more. |
| agentRuntimeActivity.ts | Provider limits updated | Usage limits updated |
| agentRuntimeActivity.ts | Work session status changed | Session changed |
| agentRuntimeActivity.ts | Agent cleared the active goal | Agent finished its current aim |
| agentRuntimeActivity.ts | Continuing with the next work batch | Continuing with the next part |
| agentRuntimeActivity.ts | Automatic continuation paused | Paused before continuing on its own |
| agentRuntimeActivity.ts | Agent needs input | The agent has a question |
| agentRuntimeActivity.ts | Agent run: | Agent: |
| agentRuntimeActivity.ts | Agent run updated | Agent update |
| agentRuntimeActivity.ts | Work session: | Session: |
| agentRuntimeActivity.ts | Work session updated | Session update |
| agentRuntimeActivity.ts | Agent activity observed | Agent activity |
| agentRuntimeActivity.ts | Task work complete | Work finished |
| agentRuntimeActivity.ts | The agent completed the task execution. | The agent finished the task. |
| agentRuntimeActivity.ts | label: 'Outcome needs review | label: 'Check the result |
| agentRuntimeActivity.ts | The agent delivered an outcome, but the task status was not updated. Review and move the task forward. | The agent handed something in but didn’t move the task. Check it, then move the task yourself. |
| agentRuntimeActivity.ts | label: 'Last batch completed | label: 'Agent finished a step |
| agentRuntimeActivity.ts | The agent completed its latest work batch. Continue the task if more work is needed. | The agent finished this round of work. Continue if more is needed. |
| agentRuntimeActivity.ts | Previous runtime unavailable | The last session is gone |
| agentRuntimeActivity.ts | This provider session is no longer connected to Omvra. Start a new session; the current task context is preserved. | Omvra lost contact with it. Start a new session. The task’s details are kept. |
| agentRuntimeActivity.ts | The agent cannot continue until you respond. | It can’t continue until you answer. |
| agentRuntimeActivity.ts | The previous runtime may belong to another app process. Resume if available, or start a new session; task context is preserved. | Resume it if you can, or start a new session. The task’s details are kept. |
| agentRuntimeActivity.ts | The agent is actively working on the task. | It’s working on the task now. |
| agentRuntimeActivity.ts | The agent is stopping the current run. | It’s finishing its current action. |
| agentRuntimeActivity.ts | Omvra is starting this task turn. | Omvra is starting the agent. |
| agentRuntimeActivity.ts | label: 'Latest run failed | label: 'Something went wrong |
| agentRuntimeActivity.ts | The provider session remains available, but the latest task turn failed. | The last try failed, but the session is still open. You can try again. |
| agentRuntimeActivity.ts | label: 'Latest run interrupted | label: 'Interrupted |
| agentRuntimeActivity.ts | The provider session may be reusable after recovery. | You may be able to resume this session. |
| agentRuntimeActivity.ts | Omvra is connecting to the assigned agent. | Omvra is connecting to the agent. |
| agentRuntimeActivity.ts | This supervision is showing a closed session. The task may still need more work. | This session is closed. The task may still need work. |
| agentRuntimeActivity.ts | label: 'Batch finished | label: 'Agent finished a step |
| agentRuntimeActivity.ts | The latest work batch ended. The task is not complete unless its task status or handoff says so. | This round of work ended. The task may not be done yet. |
| agentRuntimeActivity.ts | Session connected, no run active | The agent is ready |
| agentRuntimeActivity.ts | The agent is connected but is not currently doing work. Continue work to start another batch. | It’s connected but not working. Choose Continue to start. |
| agentRuntimeActivity.ts | label: 'Input request unavailable | label: 'The question is gone |
| agentRuntimeActivity.ts | The session says it needs input, but Omvra has no answerable request. | The agent was waiting for an answer, but Omvra no longer has its question. |
| agentRuntimeActivity.ts | Open the session to reconnect or replace the stale session. | Open the session and restart it. |
| taskExecutionPresentation.ts | Unauthorized | Sign-in needed |
| taskExecutionPresentation.ts | Conflict | Busy |
| taskExecutionPresentation.ts | Waiting for approval | Waiting for your permission |
| taskExecutionPresentation.ts | Waiting for input | Waiting for your answer |
| taskExecutionPresentation.ts | MCP unavailable | Can’t reach Omvra |
| taskExecutionPresentation.ts | Outcome needs review | Check the result |
| taskExecutionPresentation.ts | Batch finished | Finished a step |
| taskExecutionPresentation.ts | Pending review | Ready for review |
| sessionView.ts | Batch finished | Step finished |
| sessionView.ts | Your task context is kept | Your task is kept |
| sessionView.ts | Restart uses the saved task context | Restart keeps the task’s details |
| sessionView.ts | The last run failed. | Something went wrong. |
| sessionView.ts | The run was interrupted | The work was interrupted |
| agentRuntimeWorkspace.ts | Configure a repository folder on the task or project before starting work. | Choose a folder for the agent on the task or its project first. |
| agentRuntimeWorkspace.ts | Task override | Set on the task |
| agentRuntimeWorkspace.ts | Project default | From the project |
| agentRuntimeWorkspace.ts | Global location | Shared folder from Settings |
| agentRuntimeWorkspace.ts | Scratch workspace | Temporary folder |
| agentRuntimeWorkspace.ts | Resolving | Checking |
| TaskExecutionAction.tsx | Native ACP | Agent app (ACP) |
| TaskExecutionAction.tsx | Native Codex app-server | Codex |
| TaskExecutionAction.tsx | Native Claude stream-json | Claude Code |
| TaskExecutionAction.tsx | External handoff | Opens outside Omvra |
| TaskExecutionAction.tsx | Not resolved | Not set up |
| TaskExecutionAction.tsx | Resolving' : 'Not configured | Checking' : 'Not set |
| TaskExecutionAction.tsx | This task is already complete. Reopen it or move it back to In progress before starting new work. | This task is already done. Move it back to In progress before starting new work. |
| TaskExecutionAction.tsx | Agent connections could not be loaded. | Omvra couldn’t load your agent apps. Try again. |
| TaskExecutionAction.tsx | The selected agent connection is unavailable. | The chosen agent app isn’t available. Check it in Settings → Agent apps. |
| TaskExecutionAction.tsx | Checks before starting failed. | Omvra couldn’t check if this task can start. Try again. |
| TaskExecutionAction.tsx | The selected connection opens work externally and cannot be supervised in Omvra. | This agent app opens outside Omvra, so you can’t follow the work here. |
| TaskExecutionAction.tsx | The connection’s default model | The app’s usual model |
| TaskExecutionAction.tsx | Agent output copied | Message copied |
| TaskExecutionAction.tsx | Could not copy agent output | Omvra couldn’t copy the message. Try again. |
| TaskExecutionAction.tsx | Follow the agent’s task progress, blockers, and outcome. Guidance is optional. | Follow the agent’s work here. You can send it a message at any time. |
| TaskExecutionAction.tsx | Omvra is checking the assigned agent, working folder, model, and task instructions. | Checking the agent, the folder, the model and the task. |
| TaskExecutionAction.tsx | Move the task back to In progress if more agent work is needed. | Move the task back to In progress if there is more to do. |
| TaskExecutionAction.tsx | Resolve the item below before Omvra can start the assigned work. | Fix the item below, then start. |
| TaskExecutionAction.tsx | Omvra has checked the task context and will open supervision when work begins. | Everything is ready. You can follow the work here once it starts. |
| TaskExecutionAction.tsx | Session list unavailable. | Omvra couldn’t load the sessions. |
| TaskExecutionAction.tsx | The task session cache could not be reset. | Omvra couldn’t clear the old session. Try again. |
| TaskExecutionAction.tsx | Opened the blocking task turn | Another task is still running |
| TaskExecutionAction.tsx | Omvra switched supervision to the exact task turn that is using execution capacity. | Only one agent can work at a time, so Omvra opened the task that is running now. |
| TaskExecutionAction.tsx | The cache is clear; return to the task and choose Start task to refresh its contribution state. | The old session is cleared. Go back to the task and choose Start task. |
| TaskExecutionAction.tsx | The task cache was cleared, but Omvra could not prepare a fresh attempt. Return to the task and choose Start task. | The old session is cleared, but a new one didn’t start. Go back to the task and choose Start task. |
| TaskExecutionAction.tsx | The active runtime session is now shown in this supervision window. | Its session is shown here. |
| TaskExecutionAction.tsx | The work session could not be started. | The agent couldn’t start. Try again. |
| TaskExecutionAction.tsx | The session could not be closed. | The session didn’t close. Try again. |
| TaskExecutionAction.tsx | The requested action failed. | That didn’t work. Try again. |
| TaskExecutionAction.tsx | Your response could not be submitted. | Your answer didn’t reach the agent. Try again. |
| TaskExecutionAction.tsx | Response sent. Agent history still needs reconciliation. | Your answer was sent, but Omvra couldn’t save it in the history. |
| TaskExecutionAction.tsx | Work could not be resumed. | The agent couldn’t pick up where it left off. Try again, or restart. |
| TaskExecutionAction.tsx | Work could not be continued. | The agent couldn’t continue. Try again, or restart. |
| TaskExecutionAction.tsx | The external handoff could not be opened. | The agent app didn’t open. Check that it is installed. |
| TaskExecutionAction.tsx | Preparing your work session… | Getting the agent ready… |
| TaskExecutionAction.tsx | The provider still requires sign-in. | You still need to sign in to the agent app. |
| TaskExecutionAction.tsx | Could not check provider sign-in. | Omvra couldn’t check the sign-in. Try again. |
| TaskExecutionAction.tsx | Open externally | Open in the app |
| TaskExecutionAction.tsx | Start a new session from the saved task context | Start a new session. The task’s details are kept. |
| TaskExecutionAction.tsx | Task already complete | This task is already done |
| TaskExecutionAction.tsx | Action needed before work starts | Something is needed before work can start |
| TaskExecutionAction.tsx | Sign in using your provider’s CLI or app on this computer, then select Check connection. Omvra will use that sign-in. | Open the agent app on this computer and sign in there. Then choose Check connection. |
| TaskExecutionAction.tsx | The agent needs it to connect and continue this task. | The agent can’t work on this task until you sign in. |
| TaskExecutionAction.tsx | Input request unavailable | The agent’s question is gone |
| TaskExecutionAction.tsx | Check the repository folder on this task or its project, and confirm that the folder exists. | Check the folder set on this task or its project, and make sure it still exists. |
| TaskExecutionAction.tsx | Choose an available agent runtime before restarting. | Choose an agent app first, then restart. |
| TaskExecutionAction.tsx | Restart clears this task’s session cache and starts a fresh work session. | Restart starts a new session. The task’s details are kept. |
| TaskExecutionAction.tsx | Omvra no longer has an answerable request for this session. The unanswered turn cannot continue. | The agent was waiting for an answer, but its question is no longer here, so it can’t continue. |
| TaskExecutionAction.tsx | Task access is read-only | The agent can read this task but not update it |
| TaskExecutionAction.tsx | The agent can inspect this task but cannot change its description or status. Choose Task Write under Settings → Connected apps to allow that. It applies right away. | To let it change the description and status, choose “Read and update tasks” in Settings → Connected apps. It applies right away. |
| TaskExecutionAction.tsx | Resolving…' : 'Not configured | Checking…' : 'Not set |
| TaskFooterActions.tsx | Move to In Review | Move to review |
| RuntimePermissionCard.tsx | Permission requested | Needs your permission |
| AppStatusBar.tsx | Next action: | Next step: |
| AppStatusBar.tsx | No attention action is pending. | Nothing needs you. |
| AppStatusBar.tsx | Agent tasks status: | Agent tasks: |
| AppStatusBar.tsx | Session status unavailable | Status unknown |
| AppStatusBar.tsx | Another session is active | Another agent is working |
| AppStatusBar.tsx | New work paused | New work is paused |
| AppStatusBar.tsx | · Open to monitor | · Open to follow |
| AppStatusBar.tsx | · Review request | · Open to answer |
| AppStatusBar.tsx | · Review needed | · Open to check |
| AppStatusBar.tsx | · Resume available | · You can resume |
| AppStatusBar.tsx | · Continue available | · You can continue |
| RoadmapView.tsx | Next action: | Next step: |
| statusBar.ts | MCP offline | Connected apps off |
| statusBar.ts | MCP restart needed | Connected apps need a restart |
| statusBar.ts | is writing to MCP | is updating tasks |
| statusBar.ts | recently worked through MCP | recently updated tasks |
| statusBar.ts | has no trustworthy status signal | hasn’t reported lately |
| mcpStatus.ts | Token refused | Access token refused |
| mcpStatus.ts | No valid answer | Got an answer Omvra doesn’t understand |
| mcpStatus.ts | Local ready | Works on this computer |
| mcpStatus.ts | Remote ready | Works from other computers |
| mcpStatus.ts | Listener running | Running |
| mcpStatus.ts | Listener error | Not working |
| mcpStatus.ts | Listener starting | Starting |
| mcpStatus.ts | Token set, expiry unknown | Set, end time unknown |
| mcpStatus.ts | Token expired | Expired |
| mcpStatus.ts | Token active, expires in about | Works for about |
| mcpStatus.ts | min | more min |
| McpSettings.tsx | Allow connected agents | Let apps connect |
| McpSettings.tsx | When off, external agent tools cannot access this workspace. Turning ACP off does not turn off this connection. | When off, no connected app can see or change this workspace. Agents you start from Omvra are set up in Agent apps. |
| McpSettings.tsx | Connect the agent app you already use. | Connect the AI app you already use. |
| McpSettings.tsx | A new host or port is used right away. Apps you connected before will need the new address. | Where apps find Omvra on this computer. You rarely need to change this. If you do, connect your apps again. |
| McpSettings.tsx | Token life (minutes) | Token works for (minutes) |
| McpSettings.tsx | Read Only | Read only |
| McpSettings.tsx | Task Write | Read and update tasks |
| McpSettings.tsx | Admin | Full access |
| McpSettings.tsx | Token life counts from when the token was last set. Access applies to every connected app, right away. | The time counts from when the token was made. Access applies to every connected app, right away. |
| McpSettings.tsx | Use this URL when configuring external agents or tunnels. | For apps that ask for an address, or when other computers need to reach this one. |
| McpSettings.tsx | Use this when your client supports command-based connections. It needs no address or token, and also works while Omvra is closed. | For apps that ask for a command. It needs no address or token, and also works while Omvra is closed. |
| McpSettings.tsx | Checks the connection, available capabilities, workspace parity, and recent response performance. | See if apps can reach Omvra and how fast it answers. |
| McpSettings.tsx | or turn off connected agents. | or turn off Let apps connect. |
| McpSettings.tsx | Issue found | Problem found |
| McpSettings.tsx | Authentication | Access token |
| McpSettings.tsx | Latency | Answer time |
| McpSettings.tsx | Tools | Actions |
| McpSettings.tsx | Resources | Reading data |
| McpSettings.tsx | Not exposed | Not available |
| McpSettings.tsx | Workspace match | Same data as the app |
| McpSettings.tsx | Median calls | Usual requests per action |
| McpSettings.tsx | Connection settings applied. | Your settings are in use. |
| mcpConnections.ts | Read Only | Read only |
| mcpConnections.ts | Task Write | Read and update tasks |
| mcpConnections.ts | name: 'Admin | name: 'Full access |
| mcpConnections.ts | update tasks and roadmap items. | update tasks and milestones. |
| mcpConnections.ts | see tasks, projects and goals | see tasks, projects and workflows |
| mcpConnections.ts | The broadest access. Only for apps you fully trust. | Apps can change almost anything. Only for apps you fully trust. |
| mcpConnections.ts | Refused | Turned away |
| AcpSettings.tsx | Unable to load runtime profiles. | Omvra couldn’t load your agent apps. |
| AcpSettings.tsx | Agent runtime profiles can be saved in the Omvra desktop app. | Open the Omvra desktop app to save this. |
| AcpSettings.tsx | Unable to save runtime profile. | Omvra couldn’t save this agent app. Try again. |
| AcpSettings.tsx | Runtime profile saved. | Agent app saved. |
| AcpSettings.tsx | Runtime defaults can be saved in the Omvra desktop app. | Open the Omvra desktop app to save this. |
| AcpSettings.tsx | Unable to save runtime defaults. | Omvra couldn’t save this. Try again. |
| AcpSettings.tsx | Runtime default saved. | Saved. |
| AcpSettings.tsx | Unable to save the global working location. | Omvra couldn’t save the folder. Try again. |
| AcpSettings.tsx | Global working location saved. | Folder saved. |
| AcpSettings.tsx | Global working location cleared. Tasks now need a folder of their own or on their project. | Folder removed. Tasks now need a folder of their own or on their project. |
| AcpSettings.tsx | ACP runtime access can be changed in the Omvra desktop app. | Open the Omvra desktop app to change this. |
| AcpSettings.tsx | Unable to change ACP runtime access. | Omvra couldn’t change this. Try again. |
| AcpSettings.tsx | ACP disabled; MCP access remains available. | Omvra no longer starts agents. Connected apps still work. |
| AcpSettings.tsx | Connection testing requires the Omvra desktop app. | Open the Omvra desktop app to test this. |
| AcpSettings.tsx | Connection ready: | Ready: |
| AcpSettings.tsx | agent runtime | agent app |
| AcpSettings.tsx | External handoff requires the Omvra desktop app. | Open the Omvra desktop app to do this. |
| AcpSettings.tsx | External handoff opened. Omvra recorded intent only; task state was not changed. | The app was opened. The task itself hasn’t changed. |
| AcpSettings.tsx | Agent runtime execution is available in the Omvra desktop app. | Open the Omvra desktop app to start agents. |
| AcpSettings.tsx | Allow runtime connections | Let Omvra start agents |
| AcpSettings.tsx | When off, Omvra cannot start or hand off work to configured runtimes. Connected agent access and ordinary task and Goal behavior remain available. | When off, you can’t start agents from a task. Everything else keeps working, including connected apps. |
| AcpSettings.tsx | Connected agents' : undefined | Your agent apps' : undefined |
| AcpSettings.tsx | Looking for connected agents… | Looking for your agent apps… |
| AcpSettings.tsx | Connect another agent' : 'Connect an agent | Add another agent app' : 'Add an agent app |
| AcpSettings.tsx | No agent connected | No agent app yet |
| AcpSettings.tsx | Connect one to start tasks from Omvra. | Add one to start tasks from Omvra. |
| AcpSettings.tsx | Fallback for tasks in any project that have no task or project folder. Leave empty to require a folder on the task or its project. | Agents work here when a task and its project have no folder of their own. Leave it empty to always ask for one. |
| AcpSettings.tsx | /absolute/path/to/shared-workspace | /Users/you/Documents/Agent work |
| AcpSettings.tsx | Use global default | Use the usual one |
| AcpSettings.tsx | Resolved runtime: | Omvra will use: |
| AcpSettings.tsx | Missing | none chosen |
| AcpSettings.tsx | Use configured default | Use the one set above |
| AcpSettings.tsx | Choose a default runtime before testing or handing off. | Choose your usual agent app first. |
| AcpSettings.tsx | /absolute/path/to/project | /Users/you/Projects/website |
| AcpSettings.tsx | Hand work to an agent that runs outside Omvra. | Open a task in an agent app that runs outside Omvra. |
| AcpSettings.tsx | Open externally | Open in the app |
| AcpSettings.tsx | Omvra forgets this connection and any project that uses it goes back to the default. | Omvra forgets this app, and projects that use it go back to the usual one. |
| AcpSettings.tsx | Select the installed Codex executable. Omvra launches its native app-server protocol automatically; no ACP adapter is required. | Where the Codex app’s command is on this computer. Omvra handles the rest. |
| AcpSettings.tsx | Select the installed Claude executable. Omvra uses Claude’s native stream-json protocol; no ACP adapter is required. | Where the Claude Code command is on this computer. Omvra handles the rest. |
| AcpSettings.tsx | Works with any native ACP executable. Add required launch arguments one per line. For OpenCode, use acp. | Works with any app that supports ACP (Agent Client Protocol). If it needs extra start options, add them below. For OpenCode, add acp. |
| AcpSettings.tsx | Runtime profiles contain configuration only, never credentials. | Omvra never stores your sign-in here. You sign in to the app itself. |
| AcpSettings.tsx | Codex app-server over stdio | Codex |
| AcpSettings.tsx | Claude stream-json over stdio | Claude Code |
| AcpSettings.tsx | ACP agent over stdio | Another app (ACP) |
| AcpSettings.tsx | External handoff | An app that opens outside Omvra |
| AcpSettings.tsx | /absolute/path/to/agent | /usr/local/bin/claude |
| AcpSettings.tsx | Approved URL scheme (optional) | App link name (optional) |
| AcpSettings.tsx | Controls Codex’s own approval prompts for sessions started with this profile. Omvra lifecycle approval gates remain separate. | How often Codex asks before it does something. Approvals in Omvra workflows still apply. |
| AcpSettings.tsx | Ask for untrusted actions | Ask for anything not known to be safe |
| AcpSettings.tsx | Codex will not ask before permitted actions. Sandbox, filesystem, network, and Omvra MCP access restrictions still apply. | Codex won’t ask you before it acts. Its own limits on files and internet use, and the access you set in Omvra, still apply. |
| AcpSettings.tsx | Uses Claude’s native --permission-mode flag. Omvra lifecycle approval gates remain separate. | This is Claude Code’s own permission setting. Approvals in Omvra workflows still apply. |
| AcpSettings.tsx | Accept edits | Edit files without asking |
| AcpSettings.tsx | Default | Ask when needed |
| AcpSettings.tsx | Auto | Let Claude decide when to ask |
| AcpSettings.tsx | Don’t ask (deny unapproved tools) | Never ask, and refuse anything not allowed |
| AcpSettings.tsx | Bypass permissions | Allow everything |
| AcpSettings.tsx | Bypass permissions disables Claude’s safety checks. Use only in an isolated workspace. | Claude won’t ask you about anything, even risky actions. Use this only on a computer or folder you can afford to lose. |
| AcpSettings.tsx | This runtime does not advertise model selection. | This app doesn’t let Omvra choose a model. |
| AcpSettings.tsx | Choose one of the models advertised by this runtime. | Choose one of the models this app offers. |
| AcpSettings.tsx | Check the connection to load advertised models. Claude uses its native --model option when configured. | Check the connection to see which models this app offers. |
| AcpSettings.tsx | A missing model blocks the session instead of silently switching models. | If the model isn’t available, the agent won’t start. Omvra never switches models without telling you. |
| AcpSettings.tsx | Use runtime default | Use the app’s usual model |
| AcpSettings.tsx | Fixed arguments (one per line) | Extra start options (one per line) |
| AcpSettings.tsx | Enter fixed arguments… | Only if the app needs them |
| AcpSettings.tsx | Save profile | Save |
| AcpSettings.tsx | Make this profile available when starting work. | Offer this app when you start work. |
| AcpSettings.tsx | Session options | How it works |
| GoalsArtifactEditor.tsx | Supporting artifacts | Supporting files |
| GoalsArtifactEditor.tsx | Execution artifacts | Linked work and files |
| GoalsArtifactEditor.tsx | These files and references support execution; they never satisfy delivery acceptance. | Files and links the agents can use. They don’t count as the result. |
| GoalsArtifactEditor.tsx | Links stay attached to this node; task and milestone records remain canonical. | These are links. The tasks and milestones themselves don’t change. |
| GoalsArtifactEditor.tsx | Select a workspace source | Choose something from your workspace |
| GoalsArtifactEditor.tsx | Links the existing attachment without copying its contents into the Goal. | This links the file. It doesn’t copy it. |
| GoalsArtifactEditor.tsx | Artifact type | Type |
| GoalsArtifactEditor.tsx | User-defined | Something else |
| GoalsArtifactEditor.tsx | Search workspace sources | Search your files |
| GoalsArtifactEditor.tsx | Workspace source | File from your workspace |
| GoalsArtifactEditor.tsx | Choose an existing source | Choose a file |
| GoalsArtifactEditor.tsx | No matching sources | No matches |
| GoalsArtifactEditor.tsx | No matching workspace attachments | No files match |
| GoalsArtifactEditor.tsx | Or declare an external/user-defined source | Or add something from outside Omvra |
| GoalsArtifactEditor.tsx | Artifact label | Name |
| GoalsArtifactEditor.tsx | Locator or URL (optional) | Link or location (optional) |
| GoalsArtifactEditor.tsx | Add supporting artifact | Add supporting file |
| GoalsArtifactEditor.tsx | No execution artifacts linked yet. | Nothing linked yet. |
| GoalsArtifactEditor.tsx | Stale or missing | Missing |
| GoalsArtifactEditor.tsx | Dependency satisfied | Ready |
| GoalsArtifactEditor.tsx | Evidence verified | Proof checked |
| GoalsArtifactEditor.tsx | Unlink execution artifact | Unlink |
| GoalsArtifactEditor.tsx | evidence refs | pieces of proof |
| GoalsArtifactEditor.tsx | The source is stale or missing; relink it before the gated operation can continue. | Omvra can’t find this any more. Link it again to continue. |
| GoalsArtifactEditor.tsx | This dependency must resolve before Goal start or dispatch. | This must be finished before the workflow can start. |
| GoalsArtifactEditor.tsx | Evidence must be verified before handoff or completion. | The proof must be checked before this can be handed over or finished. |
| GoalsCanvasControls.tsx | Release space to edit | Let go of Space to edit |
| GoalsCanvasControls.tsx | Pan mode · drag to move | Drag to move around |
| GoalsCanvasControls.tsx | Pan canvas | Move around |
| GoalsCanvasEmptyState.tsx | Start with a Goal | Start with a workflow |
| GoalsCanvasEmptyState.tsx | Create a Goal to shape its subgoals, agents, instructions, and approval gates on the canvas. | A workflow is a plan your agents follow step by step. Say what you want to achieve, then add the steps and where you want to approve. |
| GoalsCanvasEmptyState.tsx | New goal | New workflow |
| GoalsCanvasNodes.tsx | Ready for workflow use | Ready to use |
| GoalsCanvasNodes.tsx | Ready to execute | Ready to start |
| GoalsCanvasNodes.tsx | In progress — editing locked | In progress. You can’t edit it now. |
| GoalsCanvasNodes.tsx | Editing locked | Can’t be edited now |
| GoalsCanvasNodes.tsx | handle | side |
| GoalsCanvasSurface.tsx | Goal canvas. Hold space and drag to pan. | Workflow canvas. Hold Space and drag to move around. |
| GoalsConnectorInspector.tsx | Missing node | Missing step |
| GoalsConnectorInspector.tsx | Rewiring unavailable | Can’t be changed now |
| GoalsConnectorInspector.tsx | Rewire connector | Connect to something else |
| GoalsConnectorInspector.tsx | Ports | Sides |
| GoalsConnectorLayer.tsx | Retry return | Way back |
| GoalsConnectorLayer.tsx | Connector | Line |
| GoalsDialogs.tsx | Delete this Goal? | Delete this workflow? |
| GoalsDialogs.tsx | This removes the Goal and everything on its canvas. The history of its past runs is kept. | This removes the workflow and all its steps. The history of its past runs is kept. |
| GoalsDialogs.tsx | Delete Goal | Delete workflow |
| GoalsDialogs.tsx | Reset this Goal execution? | Reset this run? |
| GoalsDialogs.tsx | The Goal goes back to not started. The current attempt is kept in its history. | The workflow goes back to not started. This run stays in its history. |
| GoalsDialogs.tsx | Reset execution | Reset run |
| GoalsDialogs.tsx | Create a Goal | New workflow |
| GoalsDialogs.tsx | Start with the outcome. You can shape the workflow on the canvas afterward. | Start with the result you want. You add the steps next. |
| GoalsDialogs.tsx | Goal title | Name |
| GoalsDialogs.tsx | Outcome and context | What you want to achieve |
| GoalsDialogs.tsx | What should be true when this Goal is complete? | What should be true when this is done? |
| GoalsDialogs.tsx | Choose an audit history location | Choose where to keep records |
| GoalsDialogs.tsx | Records of Goal clean-ups are kept there for good. | Omvra keeps a record there each time it tidies up a finished workflow. |
| GoalsDialogs.tsx | Create Goal | Create workflow |
| GoalsInspector.tsx | Copy goal details | Copy workflow details |
| GoalsInspector.tsx | This node is already in progress. Its structure and execution contract are locked. | This step is in progress, so it can’t be changed. |
| GoalsInspector.tsx | This node is committed to execution and cannot be edited here. | This step is part of the current run, so it can’t be edited now. |
| GoalsInspector.tsx | Delete element | Delete step |
| GoalsInspectorIdentity.tsx | Generated at spawn | Chosen when it starts |
| GoalsInspectorIdentity.tsx | The overseer will generate a name when this agent is spawned. | The lead agent chooses a name when it starts this agent. |
| GoalsInspectorIdentity.tsx | Required task-focused name. | Give it a name that says what it does. |
| GoalsInspectorIdentity.tsx | Assign a canonical agent before this node can be started or dispatched. | Choose an agent before this step can start. |
| GoalsInspectorIdentity.tsx | Goal color | Workflow color |
| GoalsInspectorIdentity.tsx | Overseer agent | Lead agent |
| GoalsInspectorIdentity.tsx | This agent derives subgoal status toward the goal. | This agent runs the workflow and keeps track of its steps. |
| GoalsInspectorSections.tsx | Task instructions | Instructions |
| GoalsInspectorSections.tsx | Describe the concrete work, scope, and expected result for this agent node. | Say what to do, what to leave alone and what the result should be. |
| GoalsInspectorSections.tsx | These instructions are sent with the delegation contract. They are separate from the node label and canonical agent profile. | The agent gets these on top of its own profile. |
| GoalsInspectorSections.tsx | Instruct the working agent to run this as a subagent | Let the lead agent start a helper for this |
| GoalsInspectorSections.tsx | Omvra does not spawn it. The working agent must create and manage the subagent through its own runtime. | The lead agent starts and looks after the helper in its own app. Omvra doesn’t start it. |
| GoalsInspectorSections.tsx | Agent mode | Which agent |
| GoalsInspectorSections.tsx | Existing canonical agent | One of your agents |
| GoalsInspectorSections.tsx | Ephemeral temporary agent | A temporary agent |
| GoalsInspectorSections.tsx | Canonical agent | Agent |
| GoalsInspectorSections.tsx | Canonical profile is applied at dispatch: | When it starts, it gets: |
| GoalsInspectorSections.tsx | persona' : 'no persona | its behaviour' : 'no behaviour |
| GoalsInspectorSections.tsx | operational guidance' : 'no operational guidance | its operational instructions' : 'no operational instructions |
| GoalsInspectorSections.tsx | Assign a canonical agent before this node can be started or dispatched. | Choose an agent before this step can start. |
| GoalsInspectorSections.tsx | Recruit temporarily if unavailable | Use a temporary agent if this one isn’t available |
| GoalsInspectorSections.tsx | Generate name at spawn | Let the lead agent choose the name |
| GoalsInspectorSections.tsx | Use this when the role is more important than a fixed name. | Handy when the job matters more than the name. |
| GoalsInspectorSections.tsx | Requested capability / type | What kind of agent |
| GoalsInspectorSections.tsx | Ephemeral agents receive only the requested capability and these task instructions; existing agents additionally receive their canonical profile. | A temporary agent knows only its job and these instructions. Your own agents also bring their profile. |
| GoalsInspectorSections.tsx | Human input | Question for a person |
| GoalsInspectorSections.tsx | Prompt for the user | Question |
| GoalsInspectorSections.tsx | What should the overseer ask the user? | What should the agent ask? |
| GoalsInspectorSections.tsx | The overseer will pause this workflow and persist the user's response before resuming. | The workflow waits here for an answer, then continues. |
| GoalsInspectorSections.tsx | Retry control | Try again |
| GoalsInspectorSections.tsx | Maximum attempts | How many times |
| GoalsInspectorSections.tsx | Counts retries for the current execution. The return target is configured with a regular connector. | Draw a line from here to the step it should go back to. |
| GoalsInspectorSections.tsx | When attempts are exhausted | If it still doesn’t work |
| GoalsInspectorSections.tsx | Require human review | Ask a person |
| GoalsInspectorSections.tsx | Fail the Goal | Stop the workflow |
| GoalsInspectorSections.tsx | Retry target: | Goes back to: |
| GoalsInspectorSections.tsx | Connect this node to an earlier step. | Connect this to an earlier step. |
| GoalsInspectorSections.tsx | Contract requirements | What this needs |
| GoalsInspectorSections.tsx | Typed references are resolved before setup. Contents and secrets are never copied into this inspector. | Omvra checks these before the workflow starts. File contents and passwords are never shown here. |
| GoalsInspectorSections.tsx | Input · | Needs · |
| GoalsInspectorSections.tsx | Capability · | Ability · |
| GoalsInspectorSections.tsx | Project bindings | Projects |
| GoalsInspectorSections.tsx | Projectless Goal · no synthetic project assigned. | This workflow isn’t linked to a project. |
| GoalsInspectorSections.tsx | No connected nodes yet. | Nothing connected yet. |
| GoalsInspectorSections.tsx | Missing node | Missing step |
| GoalsInspectorSections.tsx | Positive branch | If yes |
| GoalsInspectorSections.tsx | Negative branch | If no |
| GoalsInspectorSections.tsx | What happens when the condition is positive? | What happens when the answer is yes? |
| GoalsInspectorSections.tsx | What happens when the condition is negative? | What happens when the answer is no? |
| GoalsInspectorSections.tsx | Each branch has its own name and outcome. Connect the positive and negative ports to different next steps. | Give each answer a name, then connect each to its own next step. |
| GoalsInspectorSections.tsx | Runs create independent lifecycle attempts in the captured timezone. | Run this workflow on a date, or again and again. |
| GoalsInspectorSections.tsx | Run type | How often |
| GoalsInspectorSections.tsx | One-time | Once |
| GoalsInspectorSections.tsx | Recurring | Repeats |
| GoalsInspectorSections.tsx | Frequency | Repeats every |
| GoalsInspectorSections.tsx | Weekly | Week |
| GoalsInspectorSections.tsx | Monthly | Month |
| GoalsInspectorSections.tsx | Temporal mode | Which data to use on a retry |
| GoalsInspectorSections.tsx | Anchored data window | The same data as the first try |
| GoalsInspectorSections.tsx | Latest data on retry | The latest data |
| GoalsInspectorSections.tsx | Latest occurrence: | Last run: |
| GoalsInspectorSections.tsx | No schedule configured. Add one to distinguish one-time and recurring execution. | No schedule. You start this workflow yourself. |
| GoalsMetadata.tsx | Subgoal | Part of the goal |
| GoalsMetadata.tsx | Connector | Line |
| GoalsMetadata.tsx | Approval gate | Approval |
| GoalsMetadata.tsx | Supporting artifact | Supporting file |
| GoalsMetadata.tsx | Add execution input or context | Add a file or link the agents need |
| GoalsMetadata.tsx | Deliverable | Result |
| GoalsMetadata.tsx | Define an expected output | Say what should come out |
| GoalsMetadata.tsx | Human input | Question for a person |
| GoalsMetadata.tsx | Retry | Try again |
| goalElements.ts | New subgoal | New part of the goal |
| goalElements.ts | Approval gate | Approval |
| goalElements.ts | Ask the user | Ask a person |
| goalElements.ts | Retry an earlier step | Try an earlier step again |
| goalElements.ts | New deliverable | New result |
| goalElements.ts | Supporting artifact | Supporting file |
| goalElements.ts | Define the condition to evaluate | Write the question that decides what happens next |
| goalElements.ts | Define who must approve and what evidence is required | Say who approves and what they need to see |
| goalElements.ts | Pause for overseer-mediated user input | Wait for an answer from a person |
| goalElements.ts | Return to an earlier completed workflow step | Go back to an earlier step |
| goalElements.ts | Define the expected outcome and delivery handoff | Say what should come out and who gets it |
| goalElements.ts | Declare an execution input or supporting file | A file or link the agents need |
| goalElements.ts | Describe the outcome and handoff | Describe the result |
| goalElements.ts | What input is needed to continue? | What do you need to know to continue? |
| GoalsPolicyEditor.tsx | Policy | Limits and approval |
| GoalsPolicyEditor.tsx | Typed controls become part of the execution contract. | Agents must stay within these. |
| GoalsPolicyEditor.tsx | Runtime: | Status: |
| GoalsPolicyEditor.tsx | Conflict: | A change wasn’t saved: |
| GoalsPolicyEditor.tsx | . The rejected change remains inspectable and canonical state was preserved. | . The workflow is as it was before. |
| GoalsPolicyEditor.tsx | Reconciliation required before execution can continue. | Omvra needs to check what already happened before this can continue. |
| GoalsPolicyEditor.tsx | Approval required before this execution can proceed. | Someone needs to approve this before it can continue. |
| GoalsPolicyEditor.tsx | Execution is blocked. Review the runtime policy, dependencies, and agent availability. | This is blocked. Check the limits, what it waits for, and whether its agent is available. |
| GoalsPolicyEditor.tsx | Agent unavailable: dispatch remains blocked until the configured capability is available or an approved fallback is selected. | An agent isn’t available. Choose another one, or wait until it is. |
| GoalsPolicyEditor.tsx | Active execution has a pending policy impact. | This change affects a run in progress. |
| GoalsPolicyEditor.tsx | Confirmation is required before the widened policy can apply. | You need to confirm it before the looser limits apply. |
| GoalsPolicyEditor.tsx | Pause and review the affected execution before continuing. | Pause the run and check it before you continue. |
| GoalsPolicyEditor.tsx | Effective policy | Limits in use |
| GoalsPolicyEditor.tsx | Unbounded | No limit |
| GoalsPolicyEditor.tsx | Explicit override | Set here |
| GoalsPolicyEditor.tsx | Inherited | From Settings |
| GoalsPolicyEditor.tsx | Acceptance: | Approved by: |
| GoalsPolicyEditor.tsx | Goal budget overrides | Limits for this workflow |
| GoalsPolicyEditor.tsx | Use workspace default | Use the one from Settings |
| GoalsPolicyEditor.tsx | Hard cap | Stop at the limit |
| GoalsPolicyEditor.tsx | Goal pool | Share across the workflow |
| GoalsPolicyEditor.tsx | Approval required | Ask before going over |
| GoalsPolicyEditor.tsx | Missing or cleared values inherit the workspace policy. | Leave this empty to use the limit from Settings. |
| GoalsPolicyEditor.tsx | Required approver | Who approves |
| GoalsPolicyEditor.tsx | Acceptance actor | Who accepts the result |
| GoalsPolicyEditor.tsx | Use goal default | Use the workflow’s choice |
| GoalsPolicyEditor.tsx | Human | A person |
| GoalsPolicyEditor.tsx | Agentic | An agent |
| GoalsPolicyEditor.tsx | Require evidence before approval | Ask for proof before approval |
| GoalsPolicyEditor.tsx | Retry budget | Limit on retries |
| GoalsPolicyEditor.tsx | Max retries | Most retries |
| GoalsPolicyEditor.tsx | Use a positive whole number. Leave unbounded selected to remove this limit. | Use a whole number. Choose No limit to remove it. |
| GoalsPresentation.tsx | Evidence required | Needs proof |
| GoalsPresentation.tsx | Approval required | Needs approval |
| GoalsPresentation.tsx | Permission denied | Not allowed |
| GoalsPresentation.tsx | Human review | Needs a person |
| GoalsPresentation.tsx | The overseer has stopped this node until its blocking reason is resolved. | The lead agent stopped here because something is in the way. |
| GoalsPresentation.tsx | Attach the required evidence before this node can hand off. | This step needs proof before it can hand over its work. |
| GoalsPresentation.tsx | Waiting for the configured approval gate. | Waiting for someone to approve. |
| GoalsPresentation.tsx | The requested action is not allowed by the current permissions. | The agent isn’t allowed to do this. |
| GoalsPresentation.tsx | A human reviewer must inspect the evidence before continuing. | A person needs to check the work before it continues. |
| GoalsPresentation.tsx | Managed by the overseer after acceptance criteria are evaluated. | The lead agent updates this after it checks the work. |
| GoalsPresentation.tsx | Resolve the blocking reason, then ask the overseer to reassess this node. | Fix what is in the way, then ask the lead agent to check again. |
| GoalsPresentation.tsx | Attach the missing evidence before requesting handoff. | Add the missing proof. |
| GoalsPresentation.tsx | Request a decision from the configured approval actor. | Ask the person or agent who approves. |
| GoalsPresentation.tsx | Ask an administrator to grant the required permission. | Give the agent access in Settings → Connected apps, if you agree. |
| GoalsPresentation.tsx | Review the evidence and record an accept or reject decision. | Check the work, then accept or reject it. |
| GoalsPresentation.tsx | Configured and available for use in the workflow. | This is set up. |
| GoalsPresentation.tsx | Temporary-agent recruitment is overseer-managed. | The lead agent starts this temporary agent. |
| GoalsPresentation.tsx | Add task-specific instructions before this node can be dispatched. | Write what this agent should do. |
| GoalsPresentation.tsx | The canonical agent is unavailable; the overseer may recruit a temporary agent. | This agent isn’t available. The lead agent may use a temporary one. |
| GoalsPresentation.tsx | Select a canonical agent before this node can be dispatched. | Choose an agent for this step. |
| GoalsPresentation.tsx | Connect this node to a workflow step before it can be used. | Connect this to a step. |
| GoalsPresentation.tsx | Define the prompt and connect this node before it can pause the workflow. | Write the question and connect this to a step. |
| GoalsPresentation.tsx | Set a retry limit and connect this node to an earlier workflow step. | Set how many times to try, and connect this to an earlier step. |
| GoalsPresentation.tsx | Define delivery instructions and connect this node to the Goal, Subgoal, or Agent that produces it. | Describe the result, and connect this to the step that makes it. |
| GoalsPresentation.tsx | Declare a supporting file, document, URL, or user-defined input and connect it to the workflow. | Add a file or link, and connect this to a step. |
| GoalsPresentation.tsx | Define both branch outcomes before this condition can be evaluated. | Say what happens for each answer. |
| GoalsPresentation.tsx | Configure the approval actor before this gate can be used. | Choose who approves. |
| GoalsPresentation.tsx | This node is not ready for use in the workflow. | This isn’t set up yet. |
| GoalsPresentation.tsx | ?? 'True | ?? 'Yes |
| GoalsPresentation.tsx | ?? 'False | ?? 'No |
| GoalsRuntimeStatus.tsx | Approval required | Needs approval |
| GoalsRuntimeStatus.tsx | Evidence required | Needs proof |
| GoalsRuntimeStatus.tsx | Permission denied | Not allowed |
| GoalsRuntimeStatus.tsx | Ready to execute | Ready to start |
| GoalsRuntimeStatus.tsx | An agent is currently executing this Goal. | An agent is working on this workflow. |
| GoalsRuntimeStatus.tsx | Execution is blocked and requires intervention before it can continue. | Something is in the way. It needs your help to continue. |
| GoalsRuntimeStatus.tsx | Execution is waiting for the configured approval decision. | Waiting for someone to approve. |
| GoalsRuntimeStatus.tsx | Execution is waiting for required evidence. | Waiting for proof that the work is done. |
| GoalsRuntimeStatus.tsx | This execution fulfilled its contract. The Goal can be run again. | This run is finished. You can run the workflow again. |
| GoalsRuntimeStatus.tsx | This execution was abandoned. The Goal can be started again. | This run was given up. You can start the workflow again. |
| GoalsRuntimeStatus.tsx | The runtime has recorded this execution state for the active Goal revision. | This is the latest status of the run. |
| GoalsRuntimeStatus.tsx | Subagent recruitment is required. The working agent must create the requested subagents through its own runtime before dependent work proceeds. | The lead agent needs to start its helpers before the next steps can begin. |
| GoalsRuntimeStatus.tsx | Subagent recruitment failed or was unavailable. The working agent must report a recovery decision before execution can continue. | The lead agent couldn’t start its helpers. It needs to say how it will continue. |
| GoalsRuntimeStatus.tsx | Requested subagents were reported active or completed by the working agent. | The lead agent’s helpers are working or done. |
| GoalsRuntimeStatus.tsx | Reset execution | Reset run |
| GoalsRuntimeStatus.tsx | Ready for workflow use | Ready to use |
| GoalsSidebar.tsx | Goals | Workflows |
| GoalsSidebar.tsx | Shape work as a loop | Plans your agents follow |
| GoalsSidebar.tsx | goals panel | workflows panel |
| GoalsSidebar.tsx | subgoals · | parts · |
| GoalsSidebar.tsx | nodes | steps |
| GoalsSidebar.tsx | New goal | New workflow |
| GoalsToolbar.tsx | Add control flow | Add a pause or a retry |
| GoalsToolbar.tsx | Pause for user input | Wait for an answer |
| GoalsToolbar.tsx | Return to an earlier step | Go back to an earlier step |
| GoalsToolbar.tsx | Add artifact | Add a file or result |
| GoalsView.tsx | Clipboard is unavailable | Omvra couldn’t copy this. Try again. |
| GoalsView.tsx | This node is locked while execution is active. Pause or reconcile the lifecycle before editing it. | This step can’t be changed while the workflow is running. Pause it first. |
| GoalsView.tsx | Artifact links could not be updated. Refresh the Goal and try again. | Omvra couldn’t update the links. Open the workflow again and retry. |
| GoalsView.tsx | This Goal is locked while execution is active. Pause or reconcile the lifecycle before editing it. | This workflow can’t be changed while it is running. Pause it first. |
| GoalsView.tsx | The execution could not be reset. Refresh the Goal and try again. | Omvra couldn’t reset this run. Open the workflow again and retry. |
| GoalsView.tsx | This node cannot be deleted during active execution. | This step can’t be deleted while the workflow is running. |
| GoalsView.tsx | Untitled goal | Untitled workflow |
| GoalsView.tsx | Define the outcome | Say what you want to achieve |
| GoalsView.tsx | This connection participates in active execution and cannot be changed. | This line can’t be changed while the workflow is running. |
| GoalsView.tsx | A connector needs two different nodes. | Connect two different steps. |
| GoalsView.tsx | Both connector endpoints must be valid nodes. | Choose a step at both ends of the line. |
| GoalsView.tsx | Active or committed nodes cannot be rewired. Pause, cancel, or amend the lifecycle first. | These steps are part of the current run. Pause it before you change how they connect. |
| GoalsView.tsx | A retry must target an earlier connected workflow step. | Try again must go back to an earlier step that is connected. |
| GoalsView.tsx | A retry node can target one earlier workflow step. Rewire its existing connector instead. | Try again can go back to only one step. Change the line it already has. |
| GoalsView.tsx | That connection would create a cycle. | That would make the workflow go round in circles. Use Try again to go back a step. |
| GoalsView.tsx | Node connection | Connection |
| GoalsView.tsx | Subagent recruitment required before dependent work proceeds. | The lead agent needs to start its helpers before the next steps can begin. |
| GoalsView.tsx | Reset execution | Reset run |
| GoalsView.tsx | Missing node | Missing step |
| GoalsView.tsx | Delivery contract | The result |
| GoalsView.tsx | These instructions are authoritative for this Goal revision. Notes provide context only. | Agents follow what you write here. Notes are only background. |
| GoalsView.tsx | Outcome kind | Kind of result |
| GoalsView.tsx | Delivery instructions | What it should be |
| GoalsView.tsx | Describe how this outcome should be delivered, where, and in what form. | Describe the result, where it goes and in what form. |
| GoalsView.tsx | Acceptance criteria | How you’ll know it’s good |
| GoalsView.tsx | One criterion per line | One per line |
| GoalsView.tsx | Expected artifact count | How many files |
| GoalsView.tsx | Acceptance state | Status |
| GoalsView.tsx | Delivered outputs | What was delivered |
| GoalsView.tsx | Runtime handoff records appear here after execution. Supporting artifacts are kept on separate nodes. | Results show up here after the workflow runs. |
| GoalsView.tsx | No terminal handoff recorded yet. | Nothing delivered yet. |
| GoalsView.tsx | Recorded handoff | Handed over |
| GoalsView.tsx | Produced output | Result |
| GoalsView.tsx | Handoff | Handover |
| GoalsView.tsx | Require handoff before the next step | Hand this over before the next step starts |
| GoalsView.tsx | Handoff notes | Handover notes |
| GoalsView.tsx | What must be passed to the next step? | What does the next step need to know? |
| goalClipboard.ts | Goal: | Workflow: |
| goalClipboard.ts | Overseer: | Lead agent: |
| goalClipboard.ts | Deliverables: | Results: |
| goalClipboard.ts | Nodes: | Steps: |
| goalPolicy.ts | label: 'Financial cost | label: 'Cost |
| goalPolicy.ts | label: 'Concurrent loops | label: 'Runs at the same time |
| goalPolicy.ts | label: 'Total loop attempts | label: 'Total tries |
| goalPolicy.ts | label: 'Retries / rework | label: 'Retries |
| WorkflowSettings.tsx | Financial cost | Cost |
| WorkflowSettings.tsx | Token count | Tokens |
| WorkflowSettings.tsx | Concurrent loops | Runs at the same time |
| WorkflowSettings.tsx | Total loop attempts | Total tries |
| WorkflowSettings.tsx | Retries / rework | Retries |
| WorkflowSettings.tsx | Configure how completed Goals retain their working artefacts. | Limits, approval and files for every workflow. |
| WorkflowSettings.tsx | Clean up goal artefacts | Tidy up finished workflows |
| WorkflowSettings.tsx | Remove project.md and roster.md from completed goals after durable evidence is verified. Off keeps them for inspection. | Remove the working files (project.md and roster.md) once the results are checked and saved. When off, the files stay. |
| WorkflowSettings.tsx | Audit history location | Where to keep records |
| WorkflowSettings.tsx | Retain Goal cleanup audit history indefinitely in an external folder. | Omvra keeps a record in this folder each time it tidies up a workflow. |
| WorkflowSettings.tsx | Not configured | No folder chosen |
| WorkflowSettings.tsx | Goals / Loops policy | Limits for every workflow |
| WorkflowSettings.tsx | Bounded execution defaults for every Goal. Goal and subgoal overrides may narrow these limits, but cannot weaken safety or required human review. | A workflow can set stricter limits of its own, but never looser ones. |
| WorkflowSettings.tsx | Default acceptance | Who accepts the result |
| WorkflowSettings.tsx | Human review | A person |
| WorkflowSettings.tsx | Agent evidence | An agent, with proof |
| WorkflowSettings.tsx | Human + agent evidence | Both |
| WorkflowSettings.tsx | Allocation mode | When it’s reached |
| WorkflowSettings.tsx | Hard cap | Stop at the limit |
| WorkflowSettings.tsx | Goal pool | Share across the workflow |
| WorkflowSettings.tsx | Approval required | Ask before going over |
| WorkflowSettings.tsx | Agent graph mutation | Ask before an agent changes a workflow |
| WorkflowSettings.tsx | Require confirmation before an agent changes the Goal graph. | You confirm each change an agent makes to the steps. |
| WorkflowSettings.tsx | Dynamic rollover returns unused cycle budget to the parent Goal pool. The buttons below back up, restore or reset this whole policy. | What one step doesn’t use goes back to the workflow. The buttons below back up, restore or reset all these limits. |
| GoalsPresentation.tsx | Give the agent access in Settings → Connected apps, if you agree. | If you agree, allow it in the workflow’s limits or in Settings → Connected apps. |
| DataPoliciesSettings.tsx | Sessions & turns | Sessions |
| DataPoliciesSettings.tsx | Closed sessions | How many closed sessions |
| DataPoliciesSettings.tsx | Finished turns | How many finished rounds |
| DataPoliciesSettings.tsx | title:'Runtime events | title:'Activity |
| DataPoliciesSettings.tsx | Total events | Most entries in total |
| DataPoliciesSettings.tsx | Per session | Most entries per session |
| DataPoliciesSettings.tsx | Notification limit | How many |
| DataPoliciesSettings.tsx | Summary limit | How many |
| DataPoliciesSettings.tsx | Cannot be kept longer than session history. | These can’t be kept longer than sessions. |
| DataPoliciesSettings.tsx | The policy or preview changed. Review a fresh estimate before confirming. | Something changed in the meantime. Check the new numbers, then confirm. |
| DataPoliciesSettings.tsx | Check the retention values. Summaries cannot outlive session history, and per-session events cannot exceed the workspace limit. | Check the numbers. Summaries can’t be kept longer than sessions, and one session can’t have more entries than the total. |
| DataPoliciesSettings.tsx | A data operation is already running. Wait or cancel it before trying again. | Omvra is already cleaning up. Wait until it’s done, or cancel it. |
| DataPoliciesSettings.tsx | Data operation failed | That didn’t work |
| DataPoliciesSettings.tsx | Refresh to try again. | Refresh and try again. |
| DataPoliciesSettings.tsx | Available in the desktop app. | Open the Omvra desktop app to change this. |
| DataPoliciesSettings.tsx | Data policies could not be loaded. | Omvra couldn’t load these settings. |
| DataPoliciesSettings.tsx | Loading data policies… | Loading… |
| DataPoliciesSettings.tsx | Deferred | Waiting |
| DataPoliciesSettings.tsx | Idle | Nothing running |
| DataPoliciesSettings.tsx | Automatic maintenance | Clean up by itself |
| DataPoliciesSettings.tsx | When off, ingestion limits and storage-pressure protection remain active. | Omvra removes old history while you’re not using it. When off, the limits for new history still apply. |
| DataPoliciesSettings.tsx | Each limit can be up to ten times its default. Your tasks and provider-owned history are not changed. | Each limit can go up to ten times its starting value. Your tasks, and the history in the agent apps themselves, never change. |
| DataPoliciesSettings.tsx | Automatic checks run while Omvra is idle. | Omvra cleans up by itself while you’re not using it. |
| DataPoliciesSettings.tsx | Automatic checks are off. Prune or compact when you need to. | Omvra doesn’t clean up by itself. Use the buttons below when you need to. |
| DataPoliciesSettings.tsx | Current policy | What is kept now |
| DataPoliciesSettings.tsx | Policy version | Version of these settings |
| DataPoliciesSettings.tsx | Stored records | What is stored |
| DataPoliciesSettings.tsx | Active, reusable and interrupted sessions keep recovery records. Historical event detail can still expire. | Omvra keeps sessions you can still use or resume. Their older details can still be removed. |
| DataPoliciesSettings.tsx | Free pages | Space to free up |
| DataPoliciesSettings.tsx | WAL | Waiting to be written (WAL) |
| DataPoliciesSettings.tsx | Last prune | Last clean-up |
| DataPoliciesSettings.tsx | Last compaction | Last time space was freed |
| DataPoliciesSettings.tsx | Stopping after current batch… | Stopping… |
| DataPoliciesSettings.tsx | Cancel operation | Cancel |
| DataPoliciesSettings.tsx | Compact database? | Free up space? |
| DataPoliciesSettings.tsx | Compact database | Free up space |
| DataPoliciesSettings.tsx | Prune now | Delete old history |
| DataPoliciesSettings.tsx | Policy update | New settings |
| DataPoliciesSettings.tsx | Pruning | Clean-up |
| DataPoliciesSettings.tsx | Compaction | Freeing up space |
| DataPoliciesSettings.tsx | Apply data policy? | Use these settings? |
| DataPoliciesSettings.tsx | Prune agent history? | Delete old history? |
| DataPoliciesSettings.tsx | This only gives free space back to your disk. No history is deleted. It waits until nothing is being saved. | This gives unused space back to your computer. No history is deleted. |
| DataPoliciesSettings.tsx | History older than your limits is deleted for good. Sessions that are active, reusable or need recovery are kept. | History older than your limits is deleted for good. Sessions you can still use or resume are kept. |
| DataPoliciesSettings.tsx | The real figure can differ. | The final number can differ. |
| DataPoliciesSettings.tsx | protected sessions are kept | sessions are kept |
| DataPoliciesSettings.tsx | Keep current data | Keep everything |
| AgentsView.tsx | Execution load | Load now |
| AgentsView.tsx | Pipeline load | Load coming up |
| AgentsView.tsx | Provider: | Agent app: |
| AgentsView.tsx | Available to other agents as a sub-agent | Other agents can ask it for help |
| AgentsView.tsx | Not available to other agents | Works only on its own tasks |
| AgentsView.tsx | sessions reported their use | sessions said how much they used |
| AgentsView.tsx | Available for sub-agent delegation | Can help other agents |
| AgentsView.tsx | ’s ACP tasks | ’s sessions |
| AgentsView.tsx | ACP tasks | Sessions |
| AgentsView.tsx | Goal') | workflow') |
| AgentsView.tsx | Omvra can’t tell who is working, because agent sessions could not be read. It keeps trying. | Omvra can’t see who is working right now. It keeps trying. |
| AgentsView.tsx | Agent sessions could not be read, so token use is unavailable. | Omvra couldn’t read the agent sessions, so it can’t show token use. |
| AgentsView.tsx | Agent sessions have not been read yet. | Omvra hasn’t read the agent sessions yet. |
| agents.ts | Active execution | Working |
| agents.ts | A Goal that was removed | A workflow that was removed |
| agents.ts | Goal | Workflow |
| PeopleView.tsx | Execution load | Load now |
| PeopleView.tsx | Pipeline load | Load coming up |
| PeopleView.tsx | execution load | load now |
| people.ts | execution load | load now |
| people.ts | pipeline load | load coming up |
| personPdfExport.ts | Execution Load | Load now |
| personPdfExport.ts | Pipeline Load | Load coming up |
| personPdfExport.ts | Load Points | Load points |
| personPdfExport.ts | Human | Person |
| statusColumnSemantics.ts | Open tasks | Not started |
| statusColumnSemantics.ts | No load | Not counted |
| statusColumnSemantics.ts | Excluded | Not counted |
| ProjectsView.tsx | Agent sessions could not be read, so token use is unavailable and some contributions may be missing. | Omvra couldn’t read the agent sessions, so token use and some contributions may be missing. |
| ProjectsView.tsx | Run defaults | For agents |
| allocationReport.ts | Agent sessions could not be read, so token use is unavailable. | Omvra couldn’t read the agent sessions, so it can’t show token use. |
| allocationReport.ts | Tokens add up what each agent’s provider reported, and are not a bill. | Tokens are the amount of text an agent read and wrote, as its app reported it. This is not a bill. |
| agents.ts | Tokens add up what each agent’s provider reported, and are not a bill. | Tokens are the amount of text an agent read and wrote, as its app reported it. This is not a bill. |
| TimelineView.tsx | Agentic' : 'Human | Agent' : 'Person |
| CalendarView.tsx | It needs dates, and a timeline project or an assignee, to show here. | Give it dates, and a project or an assignee, to see it here. |
| AppMainViews.tsx | Loading view... | Loading… |
| App.tsx | Loading workspace... | Opening your workspace… |
| DataSettings.tsx | milestones, Goals and preferences, including the MCP access token, so keep it private. | milestones, workflows and preferences. It also holds the access token for connected apps, so keep it private. |
| DataSettings.tsx | Auto-archive tasks | Archive finished tasks by itself |
| DataSettings.tsx | After time spent Completed | Some days after they are done |
| DataSettings.tsx | On status change to Completed | As soon as they are done |
| DataSettings.tsx | Tasks without a recorded completion date are skipped. | Tasks with no known finish date are skipped. |
| DataSettings.tsx | Tasks that were already completed are archived too. | Tasks that are already done are archived too. |
| DataSettings.tsx | Completed means a status in the Done workflow category. Active dependencies and running work prevent archiving. Unarchived tasks stay visible until they are reopened and completed again. | Done means any column you marked as Done in Settings → Tasks. A task stays if another one waits for it or an agent is working on it. A task you bring back stays until you finish it again. |
| DataSettings.tsx | Unarchive tasks and milestones with their history and relationships. | Bring back tasks and milestones, with their history and links. |
| DataSettings.tsx | Imported records stay archived. Existing records are kept when IDs match. | What you import stays in the archive. Anything you already have is kept. |
| DataSettings.tsx | Erase local storage | Erase everything on this computer |
| useAppShell.ts | This task cannot be archived while it has active dependencies. | This task can’t be archived yet, because another task depends on it or it is waiting for one. |
| useAppShell.ts | Archive exported as JSON. | Archive saved. |
| useAppShell.ts | Could not export archive. | Omvra couldn’t save the archive. Try again. |
| useAppShell.ts | Existing records were kept. | Everything you already had was kept. |
| useAppShell.ts | Could not import archive. | Omvra couldn’t read this archive. |
| useAppShell.ts | Could not import policy backup. | Omvra couldn’t read this backup of your limits. |
| useAppShell.ts | Policy restored with warnings: | Limits restored. Please check: |
| useAppShell.ts | Could not import backup. Please select a valid JSON export file. | Omvra couldn’t read this backup. Choose a file you saved with Back up data. |
| useAppShell.ts | Use Import archive JSON to merge this archive into your workspace. | This file is an archive. Use Import archive instead. |
| useAppShell.ts | Invalid backup format. Expected "tasks" and "projects" arrays. | This isn’t an Omvra backup. Choose a file you saved with Back up data. |
| useAppShell.ts | Restored workspace with warnings: | Workspace restored. Please check: |
| useAppShell.ts | Erase local storage | Erase everything on this computer |
| useAppShell.ts | This clears local workspace data stored by the app and resets your workspace. This cannot be undone. | This deletes all your tasks, projects, people and settings from this computer. It can’t be undone, so save a backup first. |
| useAppUpdateState.ts | Could not load update state. | Omvra couldn’t check for updates. Try again. |
| useAppUpdateState.ts | Could not check for updates. | Omvra couldn’t check for updates. Check your internet connection and try again. |
| useAppUpdateState.ts | Could not start the update download. | The download didn’t start. Try again. |
| useAppUpdateState.ts | Could not start the installer. | The update didn’t start installing. Try again. |
| useStorageMeter.ts | Estimated localStorage capacity | Estimated space |
| useStorageMeter.ts | Browser storage estimate | Estimate from the browser |
| useTaskContextHistory.ts | Context history could not be loaded. | Omvra couldn’t load the history. |
| useTaskContextHistory.ts | Context entry details could not be loaded. | Omvra couldn’t load the details. |
| useTaskContextHistory.ts | The checkpoint could not be saved. | Omvra couldn’t save your note. Try again. |
| archiveBackup.ts | Expected an archive JSON object. | This isn’t an Omvra archive. |
| archiveBackup.ts | Unsupported archive format or version. | This archive is from a version Omvra can’t read. |
| workspaceBackup.ts | Invalid policy backup format. | This isn’t a backup of your workflow limits. |
| workspaceBackup.ts | Goal policy: | Workflow limits: |
| workspaceBackup.ts | Could not parse backup JSON. | Omvra couldn’t read this file. It may be damaged. |
| workspaceBackup.ts | Invalid backup format. Expected a JSON object. | This isn’t an Omvra backup. |
| workspaceBackup.ts | This workspace JSON backup does not restore agent session history. Existing local history and data policies remain separate; review policy changes in | A backup doesn’t include agent history. The history on this computer stays as it is. You can change how long it’s kept in |
| agentConfiguration.ts | This file does not contain agent configurations. | There are no agent profiles in this file. |
| agentConfiguration.ts | This file is not a supported Omvra agent configuration export. | This isn’t a file of agent profiles from Omvra. |
| agentConfiguration.ts | The agent configuration export must contain an agents array. | This file has no list of agents. |
| agentImport.ts | That file could not be read as JSON. | Omvra couldn’t read this file. It may be damaged. |
| agentImport.ts | Available as a sub-agent | Can help other agents |
| agentImport.ts | Not available as a sub-agent | Works only on its own tasks |
| agentPdfExport.ts | Provider | Agent app |
| agentPdfExport.ts | Sessions that reported their use | Sessions that said how much they used |
| agentPreferences.ts | Another ACP agent | Another agent app |
| exportAgentProfiles.ts | Successfully exported | Profiles saved |
| exportAgentProfiles.ts | saved to disk. | saved. |
| exportAgentProfiles.ts | Agent configurations could not be saved. Restart the app and try again. | Omvra couldn’t save the profiles. Restart the app and try again. |
| exportAgentProfiles.ts | Agent configurations could not be saved. | Omvra couldn’t save the profiles. Try again. |
| goalArtifacts.ts | Goal · | Workflow · |
| pdfExport.ts | PDF export is available, but Omvra needs to restart once to load the new Electron export handler. | Restart Omvra once, then export again. |
| taskPdfExport.ts | No roadmap dependencies. | No dependencies. |
| taskAssignment.ts | orchestrator, plus | lead, plus |
| taskAssignment.ts | orchestrator | lead |
| dataOperationFeedback.ts | Data operation failed | That didn’t work |
| dataOperationFeedback.ts | Data operation complete | Done |
| useMcpPanelState.ts | The connection service runs in the Omvra desktop app. | Open the Omvra desktop app to connect apps. |
| useMcpPanelState.ts | Could not restart the connection service | Omvra couldn’t restart the connection service |
| useMcpPanelState.ts | Check the settings and try again. | Check the address and port, then try again. |
| DataPoliciesSettings.tsx | title: 'Runtime events | title: 'Activity |
| DataPoliciesSettings.tsx | ['Runtime events | ['Activity |
| whatsNewTour.tsx | . This feature is in beta. | . Work on one computer at a time. This feature is in beta. |
| McpSetupWizard.tsx | The change could not be saved. | Omvra couldn’t save the change. Try again. |
| AgentSetupWizard.tsx | Omvra could not look for agent apps | Omvra couldn’t look for agent apps |
| AgentSetupWizard.tsx | The connection could not be saved | Omvra couldn’t save the connection |
| MilestoneExecutionAction.tsx | Open supervision for | Open session for |
| TaskExecutionAction.tsx | A working directory could not be resolved. | No folder is set for the agent to work in. Choose one on the task or its project. |
| archiveBackup.ts | Archive contains invalid tasks or milestones; nothing was imported. | This archive is damaged. Nothing was imported. |
| workspaceBackup.ts | Backup contains an invalid Goal snapshot. | This backup has a damaged workflow, so it can’t be restored. |
| workspaceBackup.ts | Backup contains a Goal without a valid id. | This backup has a workflow without an ID, so it can’t be restored. |
| workspaceBackup.ts | Backup contains a duplicate Goal id: | This backup has the same workflow twice, so it can’t be restored: |
| workspaceBackup.ts | Backup contains a duplicate Goal or element id: | This backup has the same step twice, so it can’t be restored: |
| workspaceBackup.ts | had invalid collaboration data; it was omitted. | had damaged contributor details, which were left out. |
| AcpSettings.tsx | The connection could not be removed. | Omvra couldn’t remove this app. Try again. |
| AcpSettings.tsx | Handoff state: | Result: |
| saveMarkdownFile.ts | The file could not be saved. | Omvra couldn’t save the file. Try again. |
| agentRuntimeActivity.ts | Permission requested | Needs your permission |
| useMcpPanelState.ts | Omvra could not | Omvra couldn’t |
| useStorageMeter.ts | The workspace size could not be read. | Omvra couldn’t read the size of your workspace. |
| agent-execution-preflight-service.cjs | Archived work cannot start a runtime session. | This task is archived. Bring it back before you start work. |
| agent-execution-preflight-service.cjs | Task context is unavailable. | Omvra couldn’t read this task. Try again. |
| agent-execution-preflight-service.cjs | Assigned persona context is unavailable; standard operation will be used. | The agent’s profile isn’t available, so it will work without its own instructions. |
| agent-execution-preflight-service.cjs | This work uses a folder that was chosen on another computer. Edit the project or task and choose the folder on this one. | This folder was chosen on another computer. Edit the project or task and choose the folder on this one. |
| agent-execution-preflight-service.cjs | A dependency task no longer exists. Remove it from this task's dependencies. | This task waits for a task that no longer exists. Remove it from the dependencies. |
| agent-execution-preflight-service.cjs | An execution attempt is already active for this contribution. | An agent is already working on this. |
| agent-execution-preflight-service.cjs | The selected runtime is unavailable. | The chosen agent app isn’t available. Check it in Settings → Agent apps. |
| agent-execution-preflight-service.cjs | The selected profile supports external handoff, not a managed runtime session. | This agent app opens outside Omvra, so Omvra can’t start it here. |
| agent-execution-preflight-service.cjs | Test the selected runtime connection before starting work. | Check the agent app in Settings → Agent apps before you start. |
| agent-execution-preflight-service.cjs | The selected runtime is not currently available. | The agent app isn’t available right now. Check it in Settings → Agent apps. |
| agent-execution-preflight-service.cjs | The selected runtime requires provider-managed sign-in. | You need to sign in to the agent app first. |
| agent-execution-preflight-service.cjs | The applicable execution budget does not permit this start. | The limits in Settings → Workflows don’t allow this start. |
| agent-execution-preflight-service.cjs | The execution permission policy does not permit this start. | The permission settings don’t allow this start. |
| agent-execution-preflight-service.cjs | Explicit confirmation is required before creating an execution attempt. | Confirm first that you want to start. |
| agent-execution-preflight-service.cjs | Task changed after execution preparation. | The task changed in the meantime. Try again. |
| agent-execution-preflight-service.cjs | Execution conditions changed after preparation. | Something changed in the meantime. Try again. |
| agent-execution-preflight-service.cjs | The execution attempt could not be created. | Omvra couldn’t start the work. Try again. |
| agent-model-choice.cjs | The runtime did not advertise a model list; the requested model will be verified at session configuration. | The agent app doesn’t list its models, so Omvra checks the model when work starts. |
| agent-model-choice.cjs | The connection’s default model will be used instead. | The app’s usual model will be used instead. |
| agent-runtime-profile-service.cjs | Credentials must not be stored in runtime arguments. | Don’t put passwords or keys in the start options. Sign in to the agent app itself. |
| agent-runtime-profile-service.cjs | Credentials must not be stored as a model preference. | Don’t put passwords or keys in the model name. |
| agent-runtime-profile-service.cjs | ACP runtime access is disabled. Enable it to use runtime profiles, connections, and handoffs. | Omvra isn’t allowed to start agents. Turn on “Let Omvra start agents” in Settings → Agent apps. |
| agent-runtime-profile-service.cjs | No runtime profile is configured for this execution. | No agent app is set up yet. Add one in Settings → Agent apps. |
| agent-runtime-profile-service.cjs | The selected runtime profile is missing. | The chosen agent app was removed. Choose another one in Settings → Agent apps. |
| agent-runtime-profile-service.cjs | The selected runtime profile is disabled. | The chosen agent app is turned off. Turn it on in Settings → Agent apps. |
| agent-runtime-session-service.cjs | Another runtime session is already active. Open it before starting new work. | Another agent is already working. Open its session, or wait until it’s done. |
| agent-runtime-session-runner.cjs | Another task turn is already active. Open it before starting new work. | Another agent is already working. Open its session, or wait until it’s done. |
| agent-runtime-delivery.cjs | Agent needs permission | An agent needs your permission |
| agent-runtime-delivery.cjs | Agent needs input | An agent has a question |
| agent-runtime-delivery.cjs | Agent history needs reconciliation before new work can start | Omvra needs to check the agent history before new work can start |
| agent-runtime-delivery.cjs | Agent work needs attention | An agent ran into a problem |
| agent-runtime-delivery.cjs | Agent run stopped | An agent was stopped |
| agent-runtime-delivery.cjs | Agent run finished | An agent finished for now |
| agent-runtime-delivery.cjs | Agent connection was interrupted | Omvra lost contact with an agent |
| agent-runtime-notifications.cjs | Agent needs permission | An agent needs your permission |
| agent-runtime-notifications.cjs | Agent needs input | An agent has a question |
| agent-runtime-notifications.cjs | Agent work needs attention | An agent ran into a problem |
| agent-runtime-notifications.cjs | Agent work is blocked | An agent can’t continue |
| agent-runtime-notifications.cjs | Agent run stopped | An agent was stopped |
| agent-runtime-notifications.cjs | Agent run finished | An agent finished for now |
| agent-runtime-notifications.cjs | Agent activity updated | News from an agent |
| mcp.cjs | MCP agent access is disabled. Enable mcpAgentAccessEnabled in Preferences. | Connected apps are turned off. Turn on “Let apps connect” in Settings → Connected apps. |
| agent-runtime-protocol-client.cjs | Runtime executablePath must point to an executable file, not a directory. For the ChatGPT app, select | Choose the app’s command, not a folder. For the ChatGPT app, choose |
| agent-runtime-protocol-client.cjs | Runtime exited unexpectedly ( | The agent app stopped unexpectedly ( |
| main.cjs | MCP agent access is disabled. Enable it before starting ACP work. | Connected apps are turned off, so the agent can’t reach your tasks. Turn on “Let apps connect” in Settings → Connected apps. |
| main.cjs | The Omvra MCP server failed to start. | Omvra’s connection service didn’t start. Check Settings → Connected apps. |
