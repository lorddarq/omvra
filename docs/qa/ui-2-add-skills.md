# Adding skills to an agent

Task 20 of the UI 2.0 plan. Checked on 24 December 2026 in the built app on a workspace of made-up data, in light and dark, at 1440×900.

## Screens

[Open](ui-2-add-skills/1-open.png), [by name](ui-2-add-skills/2-by-name.png) ([design](ui-2-add-skills/design-by-name.png)), [dragging](ui-2-add-skills/3-dragging.png), [dropped](ui-2-add-skills/4-dropped.png) ([design](ui-2-add-skills/design-dropped.png)), [profile](ui-2-add-skills/5-profile.png), [dark](ui-2-add-skills/dark.png).

## How it works

- Dropped skills are saved in the first folder that is on in Settings. Without one, Omvra makes `Documents/skills` and adds it to Settings.
- Pressing Add copies the files at once. The agent's skill list is saved with the profile's own Save button.
- Files are checked again when saving. Either all of them are saved or none. A replaced skill goes to the Trash.
- Refused: files that are not Markdown, empty or unreadable text, skill files over 1 MB, folders over 20 MB or 500 files, links that lead outside the folder, names Windows cannot use, and two files with one name.
- Files are only copied. Nothing in them is run.

## Different from the design

- Links use the app's accent colour, as `design.md` says.
- The library shows 23 skills, not 24: `ux-audit` is in `src/skills/manifest.json`, but its file has never been in the repository, so it is not offered.
- Added: a note when a skill is over 16 KB. Omvra does not pass longer skills on, so only a provider that has the skill can use it.
- Added: a message at the limit of 12 skills.

## Checks

`electron/services/skill-import-service.test.cjs`, `src/app/utils/skillPicker.test.ts` and `electron/ipc/registrars.test.cjs`. In the app: typing a name and Enter, a real file drop, Replace, Add, Tab order, and Escape.

Not checked: Windows and Linux, a screen reader, and the system file window.
