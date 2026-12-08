---
name: architecture-discussion
description: Work through a software architecture decision collaboratively, comparing options, revising them through follow-up questions, and capturing agreed decisions in project documentation and Omvra. Use when the user wants to talk through a design and produce a durable handoff.
---

# Architecture discussion

## Explore together

- Restate the decision in one sentence. Inspect the relevant code, docs, and existing Omvra context before asking about facts you can discover. Identify decision drivers and distinguish project constraints from hypotheses.
- Compare credible options and show how each would work in this system. Use architecture-option-generator when the runtime provides it. Name your current preference, the tradeoff it accepts, and the evidence or requirement that would change your mind. Ask a focused question when the answer could change the choice.
- Treat follow-ups as part of the design. Answer the specific question, test the proposal against the new constraint, and update the recommendation where it changes. Push back with a concrete failure case or cost when warranted. Investigate independently where possible. Bring forward settled constraints and open decisions without replaying the full history.
- Record a choice as agreed when the user selects or clearly endorses it. Keep working assumptions, experiments, and unresolved questions explicit. When asked to capture an ongoing discussion, write a draft with the decision status visible. An exploratory discussion alone does not authorize implementation.

## Document the outcome

- Find the canonical design document or decision record and update it in place. If none exists, use the project's docs conventions for a design note or ADR. Record the context, chosen design and rationale, credible alternatives, expected behavior, tradeoffs, open questions, and verification needed. Include diagrams, ownership, failure handling, migration, or rollout where they help someone implement or review the choice.
- Create or update separate research notes, a product spec, or an implementation plan when the decision changes those artifacts or they serve different readers. Link them and keep the rationale in one canonical place. Mark proposed behavior, agreed design, and implemented behavior accurately.

## Log in Omvra

- When the user asks for an Omvra handoff, follow omvra-mcp-task-management to locate the matching project and existing task. Update or create the decision record or follow-up tasks the user authorized. Link the canonical docs, summarize the decision, and capture unresolved questions and their next checks. Preserve existing context, owners, and status unless the agreed handoff changes them. Recheck affected records after writing.
- If the user asks for a full execution plan, use agent-ready-roadmap-shaping for the milestone, dependency order, and acceptance criteria. For a discussion log, keep the record compact. If the project cannot be resolved safely or Omvra is unavailable, complete the docs and state what remains to be logged.
- Close with the agreed direction, links to docs and Omvra records, and any open decisions that affect execution.
