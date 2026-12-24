# UI 2.0 shared controls: Figma, code and evidence

Task `task-4d67421c-1485-417e-baa9-47be4756c266`, checked 2026-12-24 with made-up data.
Both sheets draw the real styles in default, hover, pressed, focus, invalid, read-only and disabled.

- [Sheet 1: buttons, fields, toggles, menu items, badges and notices](ui-2-shared-controls/control-states.png)
- [Sheet 2: tabs, icon buttons, dates, tables, menus and toasts](ui-2-shared-controls/control-states-2.png)

| Figma component | Code | States |
| --- | --- | --- |
| [defaultButton](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1642-1420) | `Button` `primary` | Sheet 1 |
| [confirmButton](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1666-6629) | `Button` `confirm` | Sheet 1 |
| [deleteButton](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1756-50824) | `Button` `destructive`, `destructive-subtle` | Sheet 1 |
| [secondaryButton](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1753-46145) | `Button` `secondary` | Sheet 1 |
| [tertiaryButton](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1702-981) | `Button` `tertiary` / `outline` | Sheet 1 |
| [ghostButton](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1753-47504) | `Button` `ghost` | Sheet 1 |
| [link](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1699-8646) | `Button` `link` | Sheet 1 |
| [addTaskButton](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1663-513) | `Button` `create` | Sheet 1 |
| [iconButton, overflowButton, copyButton](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1847-37392) | `Button` `size="icon"` | Sheet 2 |
| [defaultInput](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1703-1060) | `Input` | Sheet 1 |
| [inputSearch](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1669-815) | `SearchInput` | Sheet 1 |
| [searchClearButton](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1669-712) | `Button` `size="icon-sm"` | Sheet 2 |
| [textArea](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1757-2150) | `Textarea` | Sheet 1 |
| [select](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1661-435) | `SelectTrigger`, `NativeSelect` | Sheet 1 |
| [dropdown, dropdownItem](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1762-2642) | `DropdownMenu`, `Popover`, `ContextMenu`, `SelectContent` | Sheet 1 and 2 |
| [toggle](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1810-5336) | `Switch` | Sheet 1 |
| [checkbox](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1643-1451) | `Checkbox`, `NativeCheckbox` | Sheet 1 |
| [radio, radioControl](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1687-8085) | `RadioGroupItem` | Sheet 1 and 2 |
| [toast, toastAction](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1763-2804) | `Toaster` (action button not pictured) | Sheet 2 |
| [tableHeader, tableCell](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1769-4375) | `Table` | Sheet 2 |
| [monthNavigationButton, stepperTimeline](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1664-692) | `.omvra-date-nav` in `TimelineToolbar` and `RoadmapToolbar` | Sheet 2 |
| [statusPill](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1917-32390) | `Badge` with a tone | Sheet 1 |
| [tab](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1986-57715) | `Tabs` | Sheet 2 |
| [fieldHeader, fieldHint](https://www.figma.com/design/xK22WyMtqAJLx21eZr3QqS/Omvra?node-id=1727-1744) | `Label`, `.omvra-hint` | Sheet 2 |

Left to the tasks that build their screens: `listItem` and `group` (task 11), `emptyState` (task 12), `colorSelector` and the full dialogs (task 26).

## How it was checked

```bash
npm run build
npx electron scripts/design-language/capture-app.cjs /tmp/omvra-screens
node scripts/design-language/compare-captures.cjs <earlier-folder> /tmp/omvra-screens
```

The first script opens the app with a temporary workspace, photographs every main view, dialog and settings page, and draws the two sheets. The second lists controls that disappeared, sideways scrolling and hard-to-read text; it fails if a control is lost.

| Check | Result |
| --- | --- |
| Controls lost, compared with the screens before this work | None |
| Text below the project's contrast level | 364 pieces before, 36 after, 3 of them on the added state sheet |
| Fonts requested from the internet | None |
| Geist and Geist Mono from inside an unsigned packaged Mac app, network blocked | Both load |
| Kanban search | "task 3" leaves one card |
| Buttons, fields, toggles and checkboxes that still animate with reduced motion on | None |

## Contrast

Contrast is judged with APCA, as Sorin decided: Lc 75 for reading text, 60 for labels and buttons, 30 for disabled text, icons and focus outlines. **This is not a WCAG AA pass.** White on the orange button is 3.15:1 and the focus outline is 1.86:1 under WCAG 2.

Still below the project's own levels:

| Where | Level | Why it stays |
| --- | --- | --- |
| Disabled orange, green and red buttons | Lc 22–29 | Figma draws them at 45% opacity |
| Orange links on the grey board header, such as Edit | Lc 57 | The header changes in task 12 |
| Soft Delete button | Lc 54 | Colours come from the approved design |
| Black titles on coloured timeline bars | Lc 57 | Users pick the bar colour; task 12 |

## Dark mode

Nothing in the app switches dark mode on, and Figma has no dark design. The `.dark` token values are placeholders and most text fails contrast there. Dark mode needs a design before anyone turns it on.
