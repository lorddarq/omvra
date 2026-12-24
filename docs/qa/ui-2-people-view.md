# People view and task handover

Task 16 of the UI 2.0 plan (gaps H1 to H3). Checked on 24 December 2026 in the built app on a temporary workspace of made-up data, in light and dark, at 1440×900 and 1024×640. Figma has no dark design; dark uses the colour tokens.

## Screens

[Person](ui-2-people-view/1-person.png), [edit](ui-2-people-view/2-edit.png), [add](ui-2-people-view/3-add.png), [new person](ui-2-people-view/4-new-person.png), [assign tasks](ui-2-people-view/5-assign.png), [delete](ui-2-people-view/6-delete.png). Also [dark](ui-2-people-view/dark.png), [first use](ui-2-people-view/first-use.png), [one person](ui-2-people-view/one-person.png) and [50 people with 700 tasks](ui-2-people-view/50-people.png), which opens in about 0.4 seconds.

## How the numbers work

- Execution load, pipeline load and the 12 points of capacity come from `src/app/utils/taskLoad.ts`. One function, `getLoad` in `src/app/domain/people.ts`, is used by the People view, agent settings and the PDF.
- Above 100% is over capacity. That matches the bar and the sentence next to it.
- Archived tasks still count, as they did in Settings. They are marked "Archived".

## Handover

- The people list and the tasks change in one update and are saved in one write. A test makes that write fail and finds the stored workspace unchanged; the same change is then stored whole on retry.
- If the receiver was removed in the meantime, nothing changes and the dialog says so.
- A deleted person stays on their tasks as a former contributor, so reports keep the name.

## Different from the design

- The last row of a list has no line under it, at Sorin's request.
- The board's own column names are used, and every column gets a figure.
- The delete dialog has the red tint that every delete in the app has.
- The nav keeps the padding around its buttons. Figma's selected button touches both edges.
- "No one, leave them without an owner" is a choice in the delete dialog.

## Checks

`src/app/domain/people.test.ts`, `src/app/store/workspaceExternalSync.test.ts` (one save), `src/app/hooks/app-hooks.test.ts` and `src/app/utils/personPdfExport.test.ts`.
