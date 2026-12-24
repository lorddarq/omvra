# Minimum persona payload

**Research proposal**

What is the smallest persona payload that preserves the desired behaviour and quality of work? Test a reusable, versionable `persona.md` role card for each role, with directory-level `AGENTS.md` guidance for choosing when to apply it. The card format and routing guidance are proposals. Loading and resolution would still follow the applicable task and runtime contracts.

## Proposed routing

When Omvra is accessible, retrieve the execution contract for the specific task. Use its explicit assignment to select the persona, then use the brief and context to decide where the role and relevant skills apply. For an unassigned task, use standard permitted repository and runtime behaviour. A task title is insufficient evidence of assignment. Note unavailable Omvra access and profile or skill resolution failures, including any permitted fallback. If Omvra reports that the task is missing, stop and resolve the task reference.

The brief defines the deliverable and acceptance criteria. The persona guides attention and trade-offs, while skills provide reusable procedures and checks within existing permissions. Apply each instruction once. Follow established instruction precedence where sources disagree and surface unresolved conflicts that affect the work.

Direct MCP use pulls the contract for a specific task. An ACP-managed workflow can rebuild context at start or continuation and may proceed across configured steps. Both should use the same role-card model. Live ACP parity remains untested. [Runtime session lifecycle contract](../architecture/acp-runtime-session-lifecycle-contract.md)

## Minimum role card

Keep the role, priorities, trade-off rules, decisions to escalate, evidence and review criteria, and contextual skill references. Give each reference a stable ID and a short use-when trigger. Mark a skill required only when the workflow warrants it and the applicable contract can enforce it. Resolve relevant references through the available catalogues or runtime. A reference records intent. Installation, availability, loading, and use each need their own evidence. Apply the existing access rules and keep procedures in the skill itself.

Illustrative `persona.md`

```markdown
# Software Architect

- Focus on system boundaries, dependencies, and decisions that affect delivery.
- Prefer the simplest design that meets the brief. Explain the cost of changing course.
- Escalate decisions that cross ownership boundaries or are expensive to reverse.
- For review, record the options considered, assumptions, and evidence behind the recommendation.
- Use `architecture-option-generator` when more than one architecture is viable.
- Use `tradeoff-analysis-writer` when the decision needs an explicit record of competing costs.
```

Illustrative directory-level `AGENTS.md` guidance

```markdown
When Omvra is accessible, fetch the task's execution contract and apply its
explicitly assigned persona once. For unassigned tasks, use standard permitted
repository behaviour. Use the brief to select relevant available skills and
record any access or resolution gaps.
```

## Read-only MCP observations

A direct read of an unassigned task returned a structured execution contract with standard behaviour and no persona or skills. A later direct read of the same task after assignment placed the full persona before the brief and returned ten skill references classified as `runtime-unverified`, with no skill text. Those references had unknown runtime availability. Both reads were read-only. The observations cover MCP only.

## Controlled experiment

1. **Vary persona text.** Run the same task repeatedly with no persona, the minimum card, and the current full profile. Hold the model, runtime, task brief, context, tools, available skills, and visible skill references constant. Score outputs blind to condition for factual correctness, missed requirements and dependencies, appropriate escalation, and human rework.
2. **Vary skill-reference routing.** Hold role text and the available skill inventory fixed. Compare runs with references hidden, shown, and shown with use-when triggers. Track which skills the agent selects, which resolve, and which it actually uses. Record unresolved references and fallbacks separately.

For both experiments, log token and loading cost, variation across runs, and selected, resolved, and used skill status. Agree on behaviour and delivery criteria and what counts as a meaningful regression before running the comparisons. Adopt the smallest card that meets those criteria without meaningful regression. Evaluate unresolved skill handling separately. Treat improvement as a hypothesis and assess it across repeated runs.
