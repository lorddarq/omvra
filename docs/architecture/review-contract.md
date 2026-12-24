# Review contract (outline)

Status: outline for thinking. Nothing here is decided or scheduled.

## Why

Omvra's review flow was shaped when models needed small steps, retries and frequent checks. Newer models usually get the steps right. What goes wrong now is judgment: a wrong assumption, a scope that grew, or a confident "done" with a gap in it.

So review should move from checking the work to checking the judgment, and it should ask for a person's attention only where it matters.

**Test for every existing step:** does it exist because the model was weak, or because a person is accountable? The first kind becomes optional. The second kind stays.

## What stays the same

- A session ending never accepts or completes work.
- Agent-authored records never count as human approval.
- Raw prompts, responses, transcripts and credentials are never stored.
- Contribution acceptance, task completion and Goal completion stay separate.

## Where we are today

| Area | Today | Gap |
| --- | --- | --- |
| Handoff | `tasks.complete_and_request_review` takes a completion note of up to 240 characters. The full handoff is free text in the task description. | Decisions and doubts have no fixed place, so a reviewer has to find them. |
| Evidence on contributions | Submitting needs at least one evidence reference, but any non-empty text is accepted. | Nothing checks that the reference exists or who produced it. |
| Evidence on Goals | Evidence is stored as records. Acceptance also checks a `finalEvidenceVerified` flag sent with the command. | The flag says evidence was verified, not how or by whom. |
| Risk | Goal capabilities can be `approval-required`. Tasks and contributions have no risk level. | Every review looks equally urgent. |
| Reaching review | When automatic continuation hits its batch limit, the runner moves the task to Under Review. | "Ready for review" can mean "finished" or "ran out of turns". |
| Trust | Not recorded. | An agent's tenth good result gets the same scrutiny as its first. |

## The four parts

### 1. Decisions, not steps

Each submission carries a short review summary, separate from the task description:

- **Outcome:** what changed, in a sentence or two.
- **Decisions made for you:** the choice, the reason and the alternative that was rejected.
- **Unsure about:** what the agent assumed and could not confirm.
- **Left out:** anything asked for but not done, and anything added that was not asked for.
- **Needs you:** the specific question, if there is one.

An empty "Unsure about" should be a statement the agent makes ("nothing to flag"), not a missing field.

Questions:
- Does this extend the task-context ledger, which already has `decision` and `handoff` entries, or is it a new record?
- How do we keep it short? A limit per field, or a limit on the number of decisions?

### 2. Evidence it can't just claim

Every piece of evidence says where it came from:

| Source | Meaning | Example |
| --- | --- | --- |
| Captured | Omvra observed it directly | Command and exit code, commit and diff size, screenshot |
| Checked | Omvra confirmed the reference is real | The file exists, the commit is on the branch |
| Claimed | Only the agent says so | "Tests pass" |

The reviewer always sees the source. Claimed evidence is allowed but never looks the same as captured evidence.

Evidence also records what it was taken against, such as a commit. If the work changes later, the evidence is marked out of date.

Questions:
- What can Omvra capture without storing raw output? Exit codes, counts and hashes fit the privacy rules. Full logs do not.
- Does Omvra run the checks itself, or observe the agent running them? Running them is stronger proof, but means executing project commands.
- Where do screenshots live, and for how long?

### 3. Attention based on risk

Two questions set the level: can it be undone, and how well is it proven?

| | Well proven | Weakly proven |
| --- | --- | --- |
| **Easy to undo** | Glance, or accept in a batch | Read the summary |
| **Hard to undo, or reaches other people** | Read it, then approve | Stop and wait |

- Actions that are hard to undo need approval before they happen, not at review.
- The agent can raise the risk level but not lower it.
- Batch acceptance is still a person's action, recorded for each task.

Questions:
- Who sets the starting level: the project, the type of work, or rules on files and actions?
- Which actions always stop? Candidates: publishing, messaging people, deleting, spending, changing permissions.

### 4. Trust that's earned

Autonomy grows for one agent on one type of work, never overall.

- **Signals:** accepted without changes, sent back, reopened after acceptance, and flagged a doubt that turned out to matter.
- Acceptance alone is a weak signal, because people accept things without reading them. Work reopened later should count for more.
- Honest doubts must not lower trust, or agents will learn to hide them.
- Trust can lighten a review. It never removes approval for actions that are hard to undo.
- A person can see why an agent has its level, and reset it.

Questions:
- Does trust carry over when the agent's model or instructions change? A cautious default is no.
- What counts as a "type of work"?
- Is it enough to show the history and let people decide, with no automatic level?

## The review screen

One screen should answer, in about ten seconds: **what needs me, and what's the proof?**

1. The question for you, if there is one
2. Decisions and doubts
3. Evidence, with its source
4. The full change, for anyone who wants it

Actions: accept, send back with a reason, or answer the question.

## A possible order

1. Separate "finished" from "ran out of turns" when a task reaches review.
2. Add the review summary and show it on the review screen.
3. Label evidence by source, and check that references exist.
4. Capture a first kind of evidence, such as a commit and a command's exit code.
5. Add risk levels and batch acceptance.
6. Record trust signals, show them, and only then consider acting on them.

Steps 1 and 2 are useful without the rest, and will show whether the idea holds.

## How we'd know it works

- Time from opening a review to deciding.
- Share of accepted work that is reopened later.
- Share of send-backs caused by something the summary did not mention.

The second and third matter most. Faster reviews that miss more are a failure.

## Decisions to make first

1. Does one contract cover tasks, contributions and Goals, or do we start with tasks?
2. Does Omvra run checks, or only observe them?
3. Which actions always need a person, whatever the trust level?

## Related

- [Task orchestration and multi-agent collaboration](./task-orchestration-and-multi-agent-collaboration.md)
- [Task context ledger](./task-context-ledger.md)
- [Runtime session lifecycle](./acp-runtime-session-lifecycle-contract.md)
- [Agent work storage](./agent-work-sqlite-storage.md)
