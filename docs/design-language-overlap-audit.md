# Omvra design-language overlap audit

Where the app had several versions of the same control, and what happened to each. Started in task `1782744396593`, finished in `task-4d67421c-1485-417e-baa9-47be4756c266` on 2026-12-24. Pictures and measurements are in the [controls evidence](qa/ui-2-shared-controls.md).

| Kind | Migrated | Preserved, and why | Deferred, and to whom |
| --- | --- | --- | --- |
| Buttons | About 100 hand-made controls (buttons, selects, text areas and checkboxes) in toolbars, dialogs, settings, goals, permission cards, sessions, comments and attachments now use the shared ones. Update is green, Create is orange, Delete inside a dialog is pale red. | Rows, timeline and milestone bars, canvas nodes and drag handles: they are content you move or open. View toggle, settings side menu, status bar and permission dots: navigation or live status. First-use screens keep their own buttons. "Copy output" sits inside the agent output header. | View toggle: task 11 (Ted). First-use screens: task 28 (Cora). "Copy output": task 24 (Ted). |
| Inputs | Repeated field classes in settings, goals and dialogs use `Input`, `SearchInput` and `Textarea`. | The agent message box: its frame also holds the send button. Colour and file pickers: the system draws them. | Colour picker design: task 26 (Ted). |
| Selects | All use `Select`, or `NativeSelect` where the browser's own list is wanted. | None. | None. |
| Labels | Shared label and hint styles. | Labels that wrap their control keep the wrapper. | None. |
| Badges and status | `Badge` has five tones, and generic chips use it. | Status, project, person and priority colours: they carry meaning and still come from the existing resolvers. Goal state chips do the same. | None. |
| Notices | Amber, red and blue boxes in goals, settings, assignment and loading errors use one notice style. | `ExecutionNotice` keeps its next step and action, on the shared tones. | None. |
| Surfaces | 16 white panels use `.omvra-surface`; dialogs share one radius and shadow. | Side-panel shells, the session panel, the goal inspector and floating popovers: their size and position are specific. | Session panel: task 24. Dialogs: task 26. Settings: task 27 (all Ted). |
| Action bars | Goal dialogs and the session panel use `.omvra-action-bar`, as the task footer already did. | Footers with a border or a sticky position keep their layout; their buttons are shared. | None. |
| Tokens | 89 colours, plus fonts, sizes, radii, shadows and focus outlines, come from Figma. Old blue and hard-to-read greys are gone, and every focus outline uses the shared colour. | Colours people pick or that show data. | Dark values need a design first: Sorin. |

Unused button, drag-handle and label styles were removed from `components.css` and `timeline.css`. Older unused styles that have nothing to do with these controls, such as the Markdown editor's, were left alone.
