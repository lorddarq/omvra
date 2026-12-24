# Timeline, Kanban and Milestones after the restyle

Task 12 of the UI 2.0 plan (gaps V2 and V3). Checked on 24 December 2026 in the built app on a temporary workspace of made-up data, in light and dark, at 1440×900 and 1024×640.

Each picture shows Figma, light and dark from left to right: [Timeline](ui-2-restyled-views/timeline.png), [Kanban](ui-2-restyled-views/kanban.png), [Milestones](ui-2-restyled-views/milestones.png). Figma has no dark design; dark uses the colour tokens.

## Features kept

A script used each feature in the running app and checked the result.

| View | Feature |
| --- | --- |
| Timeline | Move a bar with the mouse and with the arrow keys |
| Timeline | Resize both ends with the mouse, Alt+arrow and Shift+arrow |
| Timeline | Open a task by clicking; right-click menu with four actions |
| Timeline | Drag in a row to create a task |
| Timeline | Reorder rows, change the left column's and a month's width |
| Timeline | Drag the dates to scroll, Today, 5 or 7 days, archive filter, Projects or People |
| Timeline | Edit a project from its row |
| Kanban | Move a card to another column, reorder columns, open a card |
| Kanban | Search, priority filter, order, clear everything |
| Kanban | Rename, add and delete a column; add a task |
| Kanban | Project, assignee and archive filters |
| Milestones | Open a task, a milestone and its deadline; dependency lines |
| Milestones | Drag the dates to scroll, Today, date filter, reset |
| Milestones | Search, project, health and archive filters |

## What works differently

- The month moved from its own row into the date stepper. The arrows go one month back or forward; they used to scroll 200 pixels.
- A bar that crosses a month is one bar. It used to break at the month's edge.
- The Timeline's archive button, which cycled through three states, is a select.
- "No scheduled work" now stays in the middle of the view. It used to sit outside the visible part of the grid.
- A resized bar settles as soon as the mouse button is released, also over an empty day.
- A dependency arrow always enters its task from the left, also when the two tasks overlap.

## Empty states

`EmptyStateCard` draws every message, and `emptyStates.ts` holds the texts. A button only shows when the view gives it something to do. Driven in the app: no projects, no people, no scheduled work, no tasks, no matches, no milestones, no milestones after filtering, no linked tasks, and the messages in task and milestone details. The messages for dependencies, context history and contributors in the editors are covered by types and tests only.

## Text on task colours

`getReadableTextClassFor()` picks black or white. The bars' highlight now ends above the title, because it lowered the contrast of white text on orange. APCA Lc over the height of the title is at least 60 on all 16 preset colours.

## Scrolling with 650 tasks

120 steps of a scroll wheel, old and new build taking turns, two runs each on the same computer. Median time per frame, and total work of the page's main thread.

| Scroll | Before | After |
| --- | --- | --- |
| Timeline, sideways | 13.4 ms, 1,073–1,121 ms work | 13.3 ms, 682–887 ms work |
| Timeline, up and down | 16.2–16.5 ms, 2,038–2,096 ms work | 13.3–13.4 ms, 1,362–1,393 ms work |
| Milestones, sideways | 13.3 ms, 262–272 ms work | 13.4 ms, 319–433 ms work |
| Milestones, up and down | 13.4 ms, 178–277 ms work | 13.4 ms, 243–244 ms work |
| Kanban, up and down | 13.4 ms, 202 ms work | 13.4 ms, 189–191 ms work |

About 13.3 ms is this screen's own pace. Milestones does somewhat more work per scroll, but its frames are as fast as before. Kanban was timed once, earlier the same day, with an earlier version of the script.

The first version was slower than the old Timeline: every bar's title followed the view. Now only bars wider than `LONG_BAR_WIDTH` do that.
