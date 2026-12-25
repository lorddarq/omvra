# UI 2.0 design tokens and approved frames

**Status:** ready for Sorin to review, 2026-12-24. Applied to the code by task 10 on the same day.
Figma is the source: [tokens](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1988-20927), [added tokens](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-71786), [frames to build from](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-71957).

## Decisions

- **Main action is orange, `#e37200`, with a white label.** Dark text on this orange measures only Lc 44. The button's light sheen now stays above the label, so the label always sits on plain orange (Lc 63).
- **Contrast is judged with APCA,** as Sorin asked, not WCAG 2 ratios. The minimum levels used here are Lc 75 for reading text, 60 for labels and button text, and 30 for disabled text, icons, outlines and focus rings. They are project levels chosen for this design; APCA's own font tables ask for more at 14 px and below.
- **Some pairs do not meet WCAG 2 AA,** including white on orange (3.15), quiet grey text and the focus ring. This matters if Omvra ever has to state WCAG 2 AA conformance. The ratios are listed below.
- **Quiet grey text** moved from `#95959d` to `#7a7a83`. Icons keep the lighter grey.
- **Inbox is hidden** in the sidebar until it has a screen. Order: Timeline, Calendar, Kanban, Milestones, Projects, People, Agents, Workflows, Settings.
- **Buttons hug their label.** Only buttons in small popups fill the width.

## Tokens

"In code" is what `src/styles/design-tokens.css` held before task 10. The file now holds the Value column. Text and status dots use different greens and reds, so dots get their own `indicator` names.

| Figma name | Value | Code token | In code |
| --- | --- | --- | --- |
| brand/surface | `#fcfde8` | `--omvra-color-brand-surface` | New |
| brand/surface-strong | `#e1ef67` | `--omvra-color-brand-surface-strong` | New |
| brand/highlight | `#eff79f` | `--omvra-color-brand-highlight` | New |
| brand/accent | `#e37200` | `--omvra-color-brand-accent` | New |
| brand/text | `#242d06` | `--omvra-color-brand-text` | New |
| text/primary | `#373737` | `--omvra-color-text-primary` | `#1f2937` |
| text/heading | `#404045` | `--omvra-color-text-heading` | New |
| text/body | `#4a4a4f` | `--omvra-color-text-body` | New |
| text/secondary | `#71717a` | `--omvra-color-text-secondary` | Same |
| text/muted | `#7a7a83` | `--omvra-color-text-muted` | `#9ca3af` |
| text/disabled | `#a5a5ac` | `--omvra-color-text-disabled` | `#b8b8bd` |
| text/inverse | `#ffffff` | `--omvra-color-text-inverse` | Same |
| text/accent | `#bd5f00` | `--omvra-color-text-accent` | New |
| text/positive | `#16803c` | `--omvra-color-feedback-positive` | Same |
| text/warning | `#9a6700` | `--omvra-color-feedback-warning` | Same |
| text/danger | `#b42318` | `--omvra-color-feedback-danger` | Same |
| text/info | `#1459b3` | `--omvra-color-feedback-info` | Same |
| icon/strong | `#4a4a4f` | `--omvra-color-icon-strong` | New |
| icon/default | `#71717a` | `--omvra-color-icon-default` | New |
| icon/muted | `#95959d` | `--omvra-color-icon-muted` | New |
| icon/inverse | `#ffffff` | `--omvra-color-icon-inverse` | New |
| icon/accent | `#e37200` | `--omvra-color-icon-accent` | New |
| icon/positive | `#16803c` | `--omvra-color-icon-positive` | New |
| icon/warning | `#9a6700` | `--omvra-color-icon-warning` | New |
| icon/danger | `#b42318` | `--omvra-color-icon-danger` | New |
| icon/info | `#1459b3` | `--omvra-color-icon-info` | New |
| surface/default | `#ffffff` | `--omvra-color-surface-default` | Same |
| surface/canvas | `#f7f7f7` | `--omvra-color-surface-canvas` | `#f7f8fa` |
| surface/subtle | `#fafafa` | `--omvra-color-surface-subtle` | Same |
| surface/muted | `#f6f6f6` | `--omvra-color-surface-muted` | `#f3f4f6` |
| surface/alternate | `#f4f4f4` | `--omvra-color-surface-alternate` | New |
| surface/hover | `#000000` at 5% | `--omvra-color-surface-hover` | New |
| surface/accent-subtle | `#e37200` at 10% | `--omvra-color-surface-accent-subtle` | New |
| surface/inverse | `#1c1c20` | `--omvra-color-surface-inverse` | New |
| surface/scrim | `#000000` at 45% | `--omvra-color-surface-scrim` | New |
| border/subtle | `#000000` at 5% | `--omvra-color-border-subtle` | `rgba(0, 0, 0, 0.06)` |
| border/default | `#000000` at 10% | `--omvra-color-border-default` | `rgba(0, 0, 0, 0.1)` |
| border/strong | `#000000` at 15% | `--omvra-color-border-strong` | New |
| border/divider | `#e3e3e3` | `--omvra-color-border-divider` | New |
| border/accent | `#e37200` | `--omvra-color-border-accent` | New |
| border/positive | `#16803c` | `--omvra-color-border-positive` | New |
| border/warning | `#9a6700` | `--omvra-color-border-warning` | New |
| border/danger | `#b42318` | `--omvra-color-border-danger` | New |
| action/primary | `#e37200` | `--omvra-color-action-primary` | `#1a60cb` |
| action/primary-subtle | `#e37200` at 20% | `--omvra-color-action-primary-subtle` | New |
| action/confirm | `#4a850b` | `--omvra-color-action-confirm` | New |
| action/danger | `#b60000` | `--omvra-color-action-danger` | New |
| feedback/positive | `#55c043` | `--omvra-color-indicator-positive` | New |
| feedback/warning | `#9a6700` | `--omvra-color-indicator-warning` | New |
| feedback/danger | `#cd0000` | `--omvra-color-indicator-danger` | New |
| feedback/info | `#1459b3` | `--omvra-color-indicator-info` | New |
| feedback/neutral | `#71717a` | `--omvra-color-indicator-neutral` | New |
| feedback/positive-surface | `#e5f2e9` | `--omvra-color-feedback-positive-surface` | `#ecfdf3` |
| feedback/warning-surface | `#f6efdf` | `--omvra-color-feedback-warning-surface` | `#fffaeb` |
| feedback/danger-surface | `#fbe9e7` | `--omvra-color-feedback-danger-surface` | `#fef3f2` |
| feedback/info-surface | `#e6eef8` | `--omvra-color-feedback-info-surface` | `#eff6ff` |
| feedback/neutral-surface | `#f0f0f1` | `--omvra-color-feedback-neutral-surface` | New |
| task/fill | `#899f11` | `--omvra-color-task-fill` | New |
| task/fill-alternate | `#307233` | `--omvra-color-task-fill-alternate` | New |
| feedback/progress | `#4a4a4f` | `--omvra-color-indicator-progress` | New |
| border/selected | `#4a4a4f` | `--omvra-color-border-selected` | New |
| brand/border | `#b0c81a` | `--omvra-color-brand-border` | New |
| border/focus | `#e37200` at 55% | `--omvra-color-focus` | `#4a92ff` |
| surface/control | `#747b89` at 20% | `--omvra-color-surface-control` | New |
| surface/control-hover | `#acb0b9` at 20% | `--omvra-color-surface-control-hover` | New |
| surface/control-pressed | `#464a53` at 25% | `--omvra-color-surface-control-pressed` | New |
| surface/on-dark-subtle | `#ffffff` at 12% | `--omvra-color-surface-on-dark-subtle` | New |
| border/control | `#aeaeae` | `--omvra-color-border-control` | New |
| text/create | `#003ca1` | `--omvra-color-text-create` | New |
| icon/create | `#003ca1` | `--omvra-color-icon-create` | New |
| surface/create | `#518ff6` at 6% | `--omvra-color-surface-create` | New |
| surface/create-hover | `#518ff6` at 12% | `--omvra-color-surface-create-hover` | New |
| surface/create-pressed | `#518ff6` at 18% | `--omvra-color-surface-create-pressed` | New |
| border/create | `#005ffd` at 50% | `--omvra-color-border-create` | New |
| terminal/text | `#dcdce0` | `--omvra-color-terminal-text` | New |
| terminal/text-muted | `#b5b5be` | `--omvra-color-terminal-text-muted` | New |
| terminal/accent | `#efa58a` | `--omvra-color-terminal-accent` | New |
| terminal/positive | `#7fcf8a` | `--omvra-color-terminal-positive` | New |
| terminal/danger | `#f8a49c` | `--omvra-color-terminal-danger` | New |
| terminal/warning | `#e8c468` | `--omvra-color-terminal-warning` | New |
| terminal/info | `#8ab8ff` | `--omvra-color-terminal-info` | New |
| terminal/border | `#ffffff` at 12% | `--omvra-color-terminal-border` | New |
| icon/primary | `#373737` | `--omvra-color-icon-primary` | New |
| feedback/active | `#3b82f6` | `--omvra-color-indicator-active` | New |
| feedback/attention | `#f5bd3d` | `--omvra-color-indicator-attention` | New |
| column/blue | `#2f7bf6` | `--omvra-color-column-blue` | New |
| column/amber | `#f59e0b` | `--omvra-color-column-amber` | New |
| column/green | `#1f8a3b` | `--omvra-color-column-green` | New |
| column/grey | `#9ca3af` | `--omvra-color-column-grey` | New |

Menus, toasts, toggles and tables keep their own small Figma collections, which point to the same base colours. Left without a token on purpose: illustrations, app and provider logos, priority icons, window controls, and the white and black overlays that draw sheen and shadow.

## Type

| Figma style | Font | Size / line height |
| --- | --- | --- |
| Headline / Large, Medium, Small | Geist Medium | 24/28, 20/28, 18/24 |
| Subtitle / Large, Small | Geist Medium | 16/24, 15/20 |
| Body / Relaxed, Default, Small | Geist Medium | 14/24, 14/20, 13/20 |
| Body / Strong | Geist SemiBold | 14/20 |
| Description / Default, Compact, Small, Micro | Geist Medium | 12/18, 12/16, 11/16, 10/14 |
| Description / Strong | Geist SemiBold | 12/18 |
| Initials / Large, Default, Small | Geist SemiBold | 15, 11, 9 |
| TUI / Command, Default, Small | Geist Mono Regular | 14/20, 12/18, 11/16 |
| TUI / Strong | Geist Mono Medium | 12/18 |

The code has three sizes and the system font today. Task 10 adds Geist.

## Corners

Every rounded part of the app is a squircle (Sorin's decision, 2026-12-25). This goes further than Figma, which smooths controls, menus, dialogs and settings cards but gives task cards, chips, columns, the timeline and the sidebar plain round corners. Circles, pills and corners of 3px or less stay round.

| Use | CSS | Class |
| --- | --- | --- |
| Normal parts | `corner-shape: var(--omvra-corner-shape)` with `border-radius: calc(<Figma radius> * var(--omvra-corner-scale))` | `rounded-smooth-[24px]`, or `rounded-sm` to `rounded-2xl` |
| Radius over a quarter of the height | The same with `--omvra-corner-shape-tight` and `--omvra-corner-scale-tight` | `rounded-tight-[6px]` |

Never set the shape alone: a smoothed Figma corner starts at twice its radius, so the corner would look too tight.

## Contrast, measured

APCA 0.1.9 (Lc, higher is stronger). Text is measured on the darkest light surface it is used on.

| Use | Colour | On | Lc | Needed | WCAG 2 ratio | Result |
| --- | --- | --- | --- | --- | --- | --- |
| Text | text/primary | feedback/neutral-surface | 88 | 75 | 10.45 | Pass |
| Text | text/heading | feedback/neutral-surface | 85 | 75 | 9.05 | Pass |
| Text | text/body | feedback/neutral-surface | 81 | 75 | 7.74 | Pass |
| Label | text/secondary | feedback/neutral-surface | 65 | 60 | 4.24 | Pass |
| Label | text/muted | feedback/neutral-surface | 61 | 60 | 3.73 | Pass |
| Label | text/accent | feedback/neutral-surface | 61 | 60 | 3.84 | Pass |
| Label | text/positive | feedback/neutral-surface | 65 | 60 | 4.40 | Pass |
| Label | text/warning | feedback/neutral-surface | 65 | 60 | 4.27 | Pass |
| Label | text/danger | feedback/neutral-surface | 72 | 60 | 5.77 | Pass |
| Label | text/info | feedback/neutral-surface | 74 | 60 | 5.93 | Pass |
| Disabled | text/disabled | surface/default | 48 | 30 | 2.45 | Pass |
| Button label | text/inverse | action/primary | 63 | 60 | 3.15 | Pass |
| Button label | text/inverse | action/confirm | 77 | 60 | 4.52 | Pass |
| Button label | text/inverse | action/danger | 87 | 60 | 7.03 | Pass |
| Task bar label | text/inverse | task/fill | 62 | 60 | 2.99 | Pass |
| Task bar label | text/inverse | task/fill-alternate | 84 | 60 | 5.87 | Pass |
| Status label | text/positive | feedback/positive-surface | 65 | 60 | 4.35 | Pass |
| Status label | text/warning | feedback/warning-surface | 64 | 60 | 4.25 | Pass |
| Status label | text/danger | feedback/danger-surface | 70 | 60 | 5.61 | Pass |
| Status label | text/info | feedback/info-surface | 72 | 60 | 5.77 | Pass |
| Status label | text/secondary | feedback/neutral-surface | 65 | 60 | 4.24 | Pass |
| Terminal | terminal/text | surface/inverse | 84 | 60 | 12.42 | Pass |
| Terminal | terminal/text-muted | surface/inverse | 61 | 60 | 8.35 | Pass |
| Terminal | terminal/accent | surface/inverse | 62 | 60 | 8.43 | Pass |
| Terminal | terminal/positive | surface/inverse | 66 | 60 | 9.05 | Pass |
| Terminal | terminal/danger | surface/inverse | 64 | 60 | 8.72 | Pass |
| Terminal | terminal/warning | surface/inverse | 72 | 60 | 10.13 | Pass |
| Terminal | terminal/info | surface/inverse | 62 | 60 | 8.40 | Pass |
| Focus ring | border/focus | surface/default | 35 | 30 | 1.86 | Pass |
| Focus ring | border/focus | surface/canvas | 32 | 30 | 1.81 | Pass |
| Control outline | border/control | surface/default | 44 | 30 | 2.22 | Pass |
| Icon or dot | icon/default | surface/default | 74 | 30 | 4.83 | Pass |
| Icon or dot | icon/muted | surface/default | 56 | 30 | 2.97 | Pass |
| Icon or dot | icon/accent | surface/default | 58 | 30 | 3.15 | Pass |
| Icon or dot | feedback/positive | surface/default | 46 | 30 | 2.33 | Pass |
| Icon or dot | feedback/active | surface/default | 64 | 30 | 3.68 | Pass |
| Icon or dot | feedback/attention | surface/default | 31 | 30 | 1.72 | Pass |

## Data folder

[All screens](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-60727). The folder card is one component, [dataFolder](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-2759), with a variant per state.

| State in the storage note | Frame |
| --- | --- |
| Local only, the default | [01](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-60728) |
| Choose or link a folder | [02](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-61400) |
| Saved to folder | [03](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-62068) |
| Uploaded, safe to switch | [04](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-62764) |
| Waiting for iCloud, uploading | [05](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-63458) |
| Waiting for iCloud, downloading | [06](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-64152) |
| Folder missing | [07](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-64846) |
| Newer format, read-only | [08](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-65540) |
| Folder full | [09](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-66234) |
| Folder read-only | [card](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-2691) |
| Signed out of iCloud | [card](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-2725) |
| Two versions that differ | [10](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-66928) |

"Uploaded, safe to switch" may appear only when the system confirms the upload.

## Frames to build from

The app sets no smallest window size today. **1024 × 640 is proposed**; the notes describe that size.

| View | Frame | At the smallest size |
| --- | --- | --- |
| Timeline | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1504-5670) | Days scroll sideways. Filters fold into one menu. |
| Calendar, week | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1509-7808) | Below 1100 px the week scrolls sideways. |
| Calendar, month | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1966-56386) | Fewer tasks per day; the rest go to "2 more". |
| Kanban | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1547-2813) | Columns keep their width and scroll. |
| Milestones | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-71158) (new) | Milestone column narrows to 220 px. |
| Projects, directory | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1918-32367) | Hides Team, then Next milestone. |
| Projects, one project | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1919-32606) | The list folds away; a back link returns. |
| People | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1970-55733) | The list folds away; a back link returns. |
| Agents | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1920-32842) | The list folds away. |
| Task manager and terminal | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1953-43104) | Panel fills the window beside the sidebar. |
| Milestone editor | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1956-44458) | Panel fills the window beside the sidebar. |
| Settings | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1736-4436) | Panel stays 650 px wide; content scrolls. |
| Data folder | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=2005-60727) | As Settings. |
| Connect an agent (ACP) | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1973-57371) | Wizard stays centred; steps scroll. |
| Connect an app (MCP) | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1975-55060) | Wizard stays centred; steps scroll. |
| Dialogs | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1733-25811) | Actions stay visible; content scrolls. |
| Empty states | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1733-25814) | The picture hides first. |
| First use | [open](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/?node-id=1733-25815) | Checklist stays in the corner. |

Workflows is left out because the Goals canvas is outside this milestone.

## Outdated frames

Thirteen frames are faded, renamed "Outdated" and labelled with their replacement: Settings for People (2), Agent profiles (2), ACP, MCP and Backup; the Create and Edit milestone dialogs; and four duplicate Calendar and Kanban frames.

## Known limits

- Small-window behaviour is written, not drawn.
- Several view frames highlight Kanban in the sidebar whichever view is open. Highlight the open view.
- The Settings frames still show "Browser storage estimate". Task 8 should show the real workspace size.
- The detailed ACP frames (defaults, Codex, Claude, external handoff) are not marked outdated, because the wizard does not cover every option in them.
