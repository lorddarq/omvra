# Agent profile files

An agent’s profile can be saved as one Markdown file and imported again. Saving and importing gives the same profile. The code is in `src/app/utils/agentMarkdown.ts` (reading and writing) and `src/app/utils/agentImport.ts` (what an import would change).

```markdown
# Edgar
Role: Senior Full-stack Engineer
Provider: Claude
Model: claude-opus-5-6
Skills: react-best-practices, react-data-fetching
Sub-agent: yes

## Behaviour
How this agent approaches its work.

## Operational instructions
How it runs a task, step by step.
```

| Part | Meaning | When it is missing |
| --- | --- | --- |
| `# Name` | The agent’s name | The file name is used |
| `Role:` | What it does | A new agent waits in the review until it has one |
| `Provider:` | `Codex`, `Claude` or `Another ACP agent` | Kept on an update, “not set” on a new agent |
| `Model:` | The model’s name at the provider | The same |
| `Skills:` | Separated by commas. A comma inside a name is written `\,`. `none` empties the list | The same |
| `Sub-agent:` | `yes` or `no`: may other agents hand it work | Kept on an update, `no` on a new agent |
| `## Behaviour` | Markdown | Kept on an update |
| `## Operational instructions` | Markdown | Kept on an update |

- Text without these headings goes to Behaviour. The review can move it.
- A line inside a text that looks like one of the two headings is saved with a backslash in front.
- Front matter from other apps is read for the fields above. Everything else in it, such as tools or permissions, is listed as not used.

## Safety

- A file is content only. Omvra never runs it, never loads pictures from it and never takes access, tools or credentials from it. What an agent may do comes from its runtime profile and MCP access.
- The text does become part of what the agent is told when its work next starts or continues, so the review shows all of it before anything is saved.
- Files over 256 KB, empty files, files that are not text and more than 50 files at once are refused with a reason.

## Review

Each file is new, an update of the agent with the same name, unchanged, or skipped with a reason. A second file for the same agent is skipped as a duplicate. An update changes the profile only: tasks, history and assignments stay.
