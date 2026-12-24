# From idea to work

Omvra is a shared workspace where people and AI agents can save ideas, plan work, and pick it up later without rereading the chat.

```mermaid
flowchart LR
  A["Person<br/>Capture a rough idea<br/>by voice or text"]
  B["Person + Assistant<br/>Discuss the idea<br/>Keep the rationale<br/>Clarify the next decision"]
  C{"Person<br/>Ready to shape<br/>into work?"}
  D["Omvra Ideas<br/>Keep the idea and<br/>why it matters"]
  E["Person<br/>Approve the brief"]
  F["Assistant<br/>Coordinate the handoff<br/>to a local agent"]
  G["Local agent<br/>Use context and skills<br/>Draft the project note<br/>Scope the milestone"]
  H["Omvra<br/>Keep the milestone<br/>and its task order<br/>and dependencies"]
  I["Person<br/>Open the milestone<br/>See what to do next<br/>Hand a task to an agent<br/>with checklist and context"]
  A --> B
  B --> C
  C -->|Save for later| D
  C -->|Shape into work| E
  D -->|Revisit discussion| B
  E --> F
  F --> G
  G --> H
  H -->|Later| I
```

Saving an idea creates no tasks. The plan stays in Omvra until someone explicitly starts work.

## What guides the local agent

- **Task brief** defines what to deliver.
- **Personality (persona)** defines the role, perspective, and priorities to bring.
- **Skill** provides a reusable procedure with checks for doing the work.

A product planner looks for dependencies and unresolved decisions. A roadmap-shaping skill turns the brief into sequenced tasks with acceptance checks.

To test whether a persona changes outcomes, use the same model, brief, context, and skills across several runs with and without the persona. Have reviewers score correctness, missed dependencies, and human rework without knowing which version they are reviewing.

[Standalone SVG preview](from-idea-to-work.svg)

