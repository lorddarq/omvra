# Omvra design-language consolidation follow-up

Follow-up task `task-4d67421c-1485-417e-baa9-47be4756c266`, created from parent task `1782744396593`. See the authoritative [design contract](../../design.md) and [overlap audit](../design-language-overlap-audit.md).

## Scope

Complete the remaining inventory-driven migration of duplicate-intent controls and surfaces. This task must not change task, board, timeline, persistence, runtime, or agent behavior.

## Todos

- [x] Migrate same-intent local buttons to `ui/button.tsx`; preserve explicitly differentiated execution/timeline actions with a documented reason.
- [x] Migrate repeated settings and goals field classes to `Input`, `SelectTrigger`, and `Label` contracts.
- [x] Consolidate generic badges/notices onto `Badge` and `Alert` while retaining status/project/milestone-health resolvers.
- [x] Migrate same-intent cards/panel sections and footer rows to token-backed primitives.
- [x] Remove or deprecate superseded local styles with a consumer migration path.
- [x] Verify keyboard focus, disabled/loading/error states, contrast, narrow widths, reduced motion, and dark/future-theme behavior.
- [x] Run focused tests and production build; attach evidence and update the overlap audit.

## Completion boundary

Every finding in the audit must be marked migrated, preserved with a reason, or explicitly deferred with an owner. Do not mark complete based on documentation alone.

## Result

Done 2026-12-24. See the [audit](../design-language-overlap-audit.md) for what moved and what stayed, and the [controls evidence](../qa/ui-2-shared-controls.md) for screenshots, contrast and the two open limits: this is APCA, not WCAG AA, and dark mode has no design.
