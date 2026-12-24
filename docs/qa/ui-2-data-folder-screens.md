# UI 2.0: data folder screens

Plan task 8. Made-up data only, taken from the running app on 2026-12-24.

![Every state, light and dark, with the status bar below each](ui-2-data-folder-screens/states.png)

![App on the left, Figma on the right; then keyboard choice, moved folder, first run and the joined second computer](ui-2-data-folder-screens/beside-figma.png)

## Checked

- Not linked, saving, saved, uploaded, uploading, downloading, folder missing, newer format, full, read-only, newer work ready and texts to choose. Light and dark.
- "Safe to switch" appears only with the system's confirmation: 36 combinations in `src/app/utils/dataFolder.test.ts`, and in every state on screen.
- Two real app windows with separate data and one real folder: the first linked it, the second opened it from first run, saw what would be replaced, confirmed and showed the first one's tasks.
- Nothing is linked before the person confirms. Escape cancels. Arrow keys choose a version.
- By keyboard only, light and dark: open Settings, compare and choose a text, choose a folder, cancel, unlink. When a dialog removes the button that opened it, focus returns to the folder card (`DialogSurface.tsx`).

## Differences from Figma

- Buttons hug their label instead of filling the row.
- The two texts stand side by side, as the task asks. They stack in a narrow window. They show no time, because a text change has no time of its own.
- The text not chosen becomes a comment on the task. Other records keep it in the workspace for 90 days.
- For a newer format, Figma says editing is off. In fact changes stay on this computer until Omvra is updated, so the text says that.
- "Signed out of iCloud" has a frame but no state: Omvra cannot tell it apart from a folder that is missing or not answering.
- Extra: newer work waiting, a moved folder, and which computer runs Goal schedules.

## Not checked

Real iCloud, two real Macs, a packaged and signed build, a real screen reader.
