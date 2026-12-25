# Wording in 2.0

Evidence for `task-f234cb09-a5d6-4975-b65f-06285ed7a857`. The reader is a designer, project manager, marketer or CEO.

## Words we use

| Use | Not |
| --- | --- |
| Task, project, milestone | Card, roadmap |
| Kanban, column | Board (for a column), swimlane |
| Person, agent | Human, agentic, subagent, persona |
| Lead | Overseer, orchestrator |
| Workflow, step | Goal, node |
| Approval, question for a person, try again, result, supporting file | Approval gate, human input, retry, deliverable, artifact |
| Agent app: an AI app that Omvra starts | Runtime, provider, ACP connection |
| Connected app: an AI app that connects to Omvra | MCP client |
| Session | Supervision, runtime session |
| Finished for now | Batch finished |
| Read only, Read and update tasks, Full access | Read Only, Task Write, Admin |
| Load now, load coming up | Execution load, pipeline load |
| Agent history | Agent activity cache |
| Early versions | Release candidates |

"Behaviour" and "Operational instructions" stay, because agent files use them as headings. MCP and ACP are named only where someone must look for them in another app.

## Before and after

| Where | Before | After |
| --- | --- | --- |
| Task | Dependency "Design review" is not complete. | This task waits for “Design review”, which isn’t done yet. |
| Task | The selected runtime requires provider-managed sign-in. | You need to sign in to the agent app first. |
| Task | Action needed before work starts | Something is needed before work can start |
| Workflows | Start with a Goal | Start with a workflow |
| Templates | Recover a production incident | Fix a live problem |
| Status bar | MCP: Restart needed | Connected apps: Need a restart |
| Notification | Agent needs input | An agent has a question |
| Tour | Connect your AI app over MCP | Connect the AI app you use |

[The longer list](ui-2-wording/all-changes.md). Screenshots of the views, settings and tour are in the same folder.

## Facts that were wrong in Help

- Attached files are copied into the workspace. Help said they stay linked to the original.
- A change of access applies right away. Help said it needs a restart.
- Several answers named settings pages that no longer exist.

Help now explains how to use Omvra on two computers. It names only iCloud Drive, says it is in beta, and advises working on one computer at a time, because the storage tests (`ui-2-storage-safety.md`) found two faults when both are used at once.

## Left as it was

- The instructions inside workflow templates. Agents read them, and new wording could change what agents do.
- The data folder settings, which another task is changing. They still say "Goal schedules".
- Text that connected apps and agents receive.
