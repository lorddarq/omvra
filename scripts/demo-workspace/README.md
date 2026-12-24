# Recording the tutorials with demo data

This opens Omvra on a made-up workspace for the scripts in `videoscripts/`. It uses its own folder and its own port, so it can run beside your real Omvra and never opens your real workspace.

## Start a clip

```bash
npm run build
```

```bash
npx electron scripts/demo-workspace/launch.cjs --clip=getting-started-with-omvra
```

The clip name is the script’s file name without `.md`. Each start makes the demo again, so every take begins the same way. Dates follow today.

| Option | What it does |
| --- | --- |
| `--shot=1` | Opens the finished result, for clips whose first shot shows it |
| `--keep` | Carries on with the last demo, for example after a restart |
| `--scene=full` | Chooses a scene yourself |
| `--list` | Shows all clips and scenes |
| `--dark` | Dark mode |
| `--size=1440x900` | Window size |
| `--folder=<path>`, `--port=<number>` | Another place or port |
| `--pictures=<path>` | Saves a picture of each view and quits |

The demo lives in `/Users/Shared/Omvra Demo`, so paths on screen do not show your user name. A new start removes only the folders the demo made there. It refuses a folder with other files in it.

## Steps for a recording agent

1. Read the clip’s script in `videoscripts/` from start to finish. Its **Recording status** says what is unfinished. Do not record a clip or shot marked Wait. The demo prints the status when it starts.
2. Start the clip. If the table below names an opening scene, record shot 1 with `--shot=1`, quit, and start again without it.
3. Follow each **Shot** line. Hold each result on screen for as long as its voice file lasts.
4. Quit the demo before the next take. Do not click in another Omvra window.
5. If a label or step does not match the script, stop and report it. Do not work around it.

## What each clip needs

| Clip | Opening scene | Notes |
| --- | --- | --- |
| Getting started | Finished result | Then an empty workspace on the welcome screen |
| First task | Finished result | Then no people yet. Create Collect homepage feedback and Alex Morgan on camera |
| Kanban, projects and milestones | – | Record the product film ends after Launch day |
| Task details | – | Attach `Sample files/Homepage sketch.txt`. Last year’s plan is missing on purpose |
| Timeline planning | Finished result | Then Prepare launch checklist has no project or dates |
| Moving and resizing; projects and visibility; Calendar | – | Today is the busy day |
| Missing from the Timeline | – | Use Write the first ten help articles. It has no dates |
| Project health | – | Product launch needs attention |
| Balancing work | – | Priya Shah has too much and Sam Rivera has room. Delete Jordan Lee |
| Agent profiles | Finished result | Then no Build assistant. Import `Sample files/Content assistant.md` |
| Connecting over ACP | – | **Needs a real agent app**, installed and signed in |
| Assigning work | – | Build assistant already leads Add empty-state guidance. Unassign it first to show shot 3 |
| Supervising | – | The Demo agent runs it, see below |
| Review | – | Rebuild the navigation menu waits for review. Shot 2 **needs a real app** connected over MCP |
| Workflows | – | Shot 6 **needs a real app** connected over MCP |
| Using MCP | – | **Needs a real app.** Connecting it adds an entry to that app’s own settings; remove it afterwards |
| Securing MCP | – | Codex is listed with an old port, so it needs attention |
| Backup and onboarding | – | Save the backup in the demo folder |
| Restore and updates | – | Restore `Sample files/Demo backup.json`. For shot 5 see below |

To show the update card, add this in front of the command. Do not choose the install button.

```bash
OMVRA_DEBUG_UPDATE_STATUS=downloaded OMVRA_DEBUG_UPDATE_VERSION=2.0.0 OMVRA_DEBUG_UPDATE_PROGRESS=100 npx electron scripts/demo-workspace/launch.cjs --clip=restoring-your-workspace-and-managing-updates
```

## The Demo agent

Start work on Add empty-state guidance. The Demo agent reports progress, asks to edit one file, and after Allow really changes `Website refresh/projects.html`. It contacts no AI service. Continue runs a second, shorter turn.

- `DEMO_AGENT_PACE=2` in front of the command makes it half as fast.
- It cannot take guidance while it works. Send the instruction after the batch ends, or record that shot with a real agent.
- It is called Demo agent on screen. Do not present it as Claude or Codex.
- Omvra warns that the preferred model is not available, because the profile prefers Claude. The profile script explains this warning.
- Past sessions show the time the demo was made, not the older time in the data.

## Voiceover

```bash
node scripts/demo-workspace/voiceover.cjs
```

This writes one text file for each line to `videoscripts/voiceover/<clip>/<clip>-<shot>.txt`, and a list of all lines to `voiceover.json`. Save each voice beside its text with the same name and `.mp3`. Nothing is sent to ElevenLabs.

Run it again after you change a script. It names the lines that changed, so you only make those voices again. Lines that wait for unfinished work are left out, so you do not pay for voices that may change. Add `--all` to include them.

The other views are built but not accepted. Make their final voices after the redesign is accepted.

When a plan task is finished, check the script against the app and change its Recording status line.

Before you make all of them, test how the voice says Omvra, ACP, MCP and Kanban.
