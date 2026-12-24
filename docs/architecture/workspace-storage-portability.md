# Workspace storage: portability, switching computers and performance

**Status:** The local database is built and tested on made-up data (see [The local database](#the-local-database-as-built)). It is off until Sorin approves moving a real workspace. Folders and switching computers are still a proposal.
**Date:** 2026-12-24
**Product plan:** [UI 2.0 redesign gaps](../plans/UI-2.0-REDESIGN-GAP-PRD.md)
**Builds on:** [Storage architecture review](storage-architecture-review.md), [Agent-work SQLite storage](agent-work-sqlite-storage.md)

## Outcome

A person can keep their Omvra workspace in a folder they choose, including one synced by iCloud Drive, and open it from Omvra on another computer. There is no Omvra account or server. Everyday saves get faster because they write only what changed.

**Not in this work:** a phone app, sharing one workspace between several people, live co-editing, an Omvra-hosted sync service, or running an agent session from two computers.

## Where we are now

Measured on the installed app's store on 2026-12-24. Sizes only; no content was recorded.

| Fact | Evidence |
| --- | --- |
| The workspace is one JSON file of 5.18 MB. A save goes through `electron-store`, which writes the complete file. | `electron/main.cjs:87`, `electron/ipc/store.cjs` (`store/set-many`) |
| The renderer sends the complete task list whenever any task changes. | `src/app/store/workspacePersistence.ts` |
| Tasks are 2.95 MB of the file, and task descriptions are 2.16 MB of that. 333 of 650 tasks are archived but still rewritten on every save. | Key and field sizes |
| Three abandoned temporary copies, 13.2 MB together, sit next to the store. | `omvra-store.json.tmp-*`, dated August, October and December |
| If saving to the store fails, the helper catches the error and writes to browser storage instead. The person is not told. | `src/app/utils/storage.ts`, `persistJSONBatchWithElectronMirror` |
| "Storage usage" in Settings measures browser storage, not the workspace. | `src/app/hooks/useStorageMeter.ts` |
| Saving people drops any field the running version does not know. | `sanitizePeople`, `src/app/services/workspaceBackup.ts:346` |
| Attachments store absolute paths. Embedded copies go into the app's own data folder. | `TaskAttachment.path`, `electron/ipc/attachments.cjs` |
| Agent sessions and events already live in SQLite, behind one worker, with migration, retention and recovery. | `electron/services/agent-work-*.cjs` |
| The stdio MCP script opens the store by itself, outside the app's process. | `electron/scripts/mcp-stdio.cjs` |

Two consequences for multi-device use. An older Omvra on one computer could erase fields written by a newer one. And an attachment added on one Mac will not open on another.

## Constraints from the platforms

- **A live SQLite database must not sit in a synced folder.** SQLite's documentation says a database separated from its `-wal` file can lose committed transactions or become corrupted ([WAL](https://www.sqlite.org/wal.html)), and that WAL needs every process on the same computer. A sync service copies those files separately and at different times. See also [SQLite over a network](https://www.sqlite.org/useovernet.html).
- **iCloud Drive settles conflicts on its own terms.** Depending on where the file lives, it keeps a winning version and a hidden losing one, or creates a duplicate file ([TN2336](https://developer.apple.com/library/content/technotes/tn2336/_index.html)). Two computers writing one file is therefore a data-loss risk.
- **Files may not be on the disk.** Obsidian tells people to set their vault to *Keep Downloaded* for this reason ([Obsidian help](https://obsidian.md/help/sync-notes)). Omvra has to detect a file that is listed but not downloaded, and must never read it as empty.

Measured on one Mac ([research](../research/synced-folder-behaviour.md)): a new 1.2 MB file was uploaded in 4.6 s, 5.4 s at the slowest. A replaced file was wrongly reported as uploaded for up to 0.3 s, so copies must never be overwritten. Not yet measured: arrival on a second Mac, lid, sleep and offline. Dropbox, OneDrive and Syncthing are covered from documentation only.

## Recommended design

**Use case (Sorin, 2026-12-24):** one person works on computer A, then moves to computer B, links the same iCloud folder and carries on. They do not work on both at once. The data stays private to them.

The first idea was to keep the SQLite file itself in that folder and link to it. The folder and the link are right. The live database file is the flaw, for three reasons:

1. **Corruption.** SQLite keeps recent saves in a second file. iCloud copies the two at different times.
2. **Arriving too early.** iCloud decides when to upload and download. If B opens before A's last work arrives, B continues from old data and the two versions split. With one shared file, one side's work is then lost.
3. **Computer A may still be working.** One person can leave A open with an agent running. That agent keeps writing after the person has moved to B.

So the database stays local on each computer, and the folder holds **finished copies** of it.

```text
Computer A                                Folder you link (iCloud Drive, or any folder)
┌──────────────────────────────┐          Omvra Workspace/
│ Omvra                        │ finished   workspace.json      id and format version
│  └ workspace.sqlite (live)   │ ───────▶   copies/             numbered, never edited
│  └ agent-work.sqlite (local) │   copy     attachments/        files named by content
│  └ settings for this Mac     │            skills/             optional
└──────────────────────────────┘                 │
Computer B: its own live database  ◀─────────────┘  loads the newest copy
```

1. **Leaving A.** After a short quiet period, and on quit or sleep, Omvra makes a complete, checked copy, compresses it and moves it into the folder under a new name. It never edits a published copy.
2. **Arriving on B.** Omvra finds the newest copy, waits for it to download, checks it, and loads it. Each copy records which copy it was made from, so B knows whether it is simply catching up.
3. **If the two versions split anyway,** Omvra compares both with the last copy they shared. Work on different tasks, or different fields of one task, is combined. If both changed the same text, the person chooses, and the other version is kept. A delete never silently beats an edit.
4. **Honest status.** Settings and the status bar say "Saved to folder", "Uploaded, safe to switch" or "Waiting for iCloud". "Uploaded" appears only if the system confirms it. Apple exposes an [upload state](https://developer.apple.com/documentation/foundation/urlresourcekey/ubiquitousitemisuploadedkey) for iCloud files; Electron needs a small native helper to read it, which the research task must prove.
5. **Clean-up.** Keep the newest copies, the last copy shared by all known computers, and one a day for a week. This also gives the person a simple restore history.
6. **Unknown fields survive.** Every version preserves fields it does not understand. A folder with a newer format opens read-only.
7. **Local-only stays the default.** Without a linked folder, Omvra works as it does today, only faster.

### Is iCloud fast enough?

Measured on this Mac on 2026-12-24 with a temporary copy of the real workspace, deleted afterwards:

| Step | Result |
| --- | --- |
| Make a finished copy | 9 ms, 5.6 MB |
| Compress it | 106 ms, down to 1.2 MB |
| Save one typical task to SQLite | 4 ms, writing about 4 KB |
| Rewrite the full JSON file, as today | 58 ms, writing 5.18 MB |

A 1.2 MB upload is small, so size is not the concern. **Timing is:** iCloud gives no promise about when it uploads, and closing the lid straight after work can delay it. That is why status is shown and why a split must be recoverable. Actual iCloud delay has not been measured; task 2 does that between two computers.

### What syncs and what stays on each computer

| Syncs | Stays on this computer |
| --- | --- |
| Tasks, comments, time entries, archive | Access tokens, MCP host, port and token |
| Projects, milestones, columns | Agent app paths, arguments and sign-in state |
| People and agent profiles, including preferred model and skills | Project folder paths (linked again on each computer) |
| Goals, policies and accepted evidence | Agent sessions, live events and activity history |
| Attachments copied into the workspace | Window size, scroll position, collapsed rows |
| Skills folder, if the person turns it on | Performance logs, caches, MCP audit log |

A task shows that an agent worked on it and what was accepted. Session detail stays on the computer that ran it.

### Agents and revisions

- `__mcpRevision` stays the check for writes on one computer. It does not decide which computer's copy is newer; the copy's own history does.
- A newer copy is loaded only when no agent session is running and nothing is unsaved. Combined changes go through the same main-process service as MCP and the interface, and raise the revision. An agent holding an old copy is refused, as it is today.
- One active agent session is enforced per computer. Another computer sees "Edgar is working on Sorin's MacBook" as information only, and starting the same task there warns first.
- Goal schedules run on one chosen computer, so a schedule cannot fire twice.

### Privacy

The folder never contains tokens, sign-ins, raw prompts or transcripts. The files are otherwise readable by anyone who can open the folder, and by the sync provider unless the person uses its end-to-end option. Settings must say so in plain words. Encrypting the folder with a passphrase is a possible later addition; the format reserves a field for it.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Put the live SQLite file in iCloud Drive and link to it | Corruption, stale opens and lost work, as above. |
| Publish every small change as its own file and merge continuously | Built for several devices editing at once. More parts, and more to clean up, than one person switching computers needs. The folder format leaves room to add it. |
| Keep the single JSON file and move it to iCloud Drive | Two devices write one file, so one loses changes. Still rewrites everything per save. |
| One file per record, shared by all devices (closest to Obsidian) | Readable, but two devices still edit the same file, and 650 tasks with comments means many small files to track. Reconsider as an *export* format. |
| Rely on a lock file so only one computer can open the workspace | A lock arrives as late as the data does, so it cannot stop a split. Shown as a hint ("open on MacBook, 5 minutes ago"), never trusted as protection. |
| CloudKit or a hosted service | Apple-only, or needs accounts and servers. Both contradict the goal. |

## Linking a folder, as built (plan task 6)

- `electron/services/workspace-folder.cjs` checks, sets up, links and unlinks. The link is a file next to the local database, not a saved setting, so a backup never carries it and clearing or restoring data never drops it.
- Linking a folder that already holds a workspace needs the person's answer for that exact workspace id. Omvra then writes `before-link-<time>.json`, which Settings can restore, and sets `loadPending`. The next section says how the work is loaded. Until it is, nothing on this computer is replaced, and nothing from here is sent to that folder.
- Attachments are saved on this computer first, then copied to the folder. A copy is checked against the checksum in its name before it is used. Files that could not be sent are tried again at the next check.
- Unlinking first copies files that exist only in the folder.
- `electron/domain/workspace-portable.cjs` decides what a published copy may contain: only the lists in `WORKSPACE_KEYS`, with `repositoryFolder` replaced by `needsFolder`. Loading puts this computer's own folders back. An agent cannot start on work that still needs its folder.

## Carrying the workspace, as built (plan task 7)

`electron/services/workspace-sync.cjs` runs one pass at a time: take in what is new in the folder, then publish what is new here. `electron/domain/workspace-copies.cjs` decides which copy descends from which, and `electron/domain/workspace-merge.cjs` combines two versions. Both are plain functions without files or clocks.

**A copy.** `copies/v1_<time>_<copy>_<computer>_<made from>_<sha256>.omvra` is compressed JSON. The name holds its origin and checksum, so a copy that has not downloaded yet can already be placed, and half a file never passes the check. A later format must keep these six parts. Each copy also carries the history of older copies, because clean-up removes some of them.

**Publishing** starts 30 seconds after the last change, at the latest after 5 minutes of constant changes, and at once on quit and sleep (at most 8 seconds). A worker makes, compresses and checks the copy on this computer. It is then copied into the folder under a temporary name, checked again and renamed. Nothing is published when nothing changed.

**Loading** happens at start, on wake, when the window gets focus and every 30 seconds. It waits while an agent session runs, a save failed or something is half typed: a focused text field, or an open dialog with fields (`useDataFolder.ts`). No answer within a second counts as typing. Which copy is newer follows from what it was made from, never from the clock.

**Combining two versions** compares each field with the last shared copy:

| Case | Result |
| --- | --- |
| Changed on one computer | That change |
| Different fields of one record | Both |
| Deleted on one, changed on the other | The change. Its project or column comes back too |
| Tags, links and other plain lists | Every addition and every removal |
| Logged minutes | Both amounts added |
| Same date, status or other setting | The version edited last, by the record's own time |
| Same text | The later one is used, and the person is asked. Both stay in `omvra.workspaceChoices.v1` for 90 days after the answer. For a task, the text not chosen is also added as a comment |

A combined record gets a revision above both. Both computers reach the same result, so two that combine at the same moment do not split again.

**States.** `saved` means the copy is in the folder. `uploaded` needs macOS to confirm the last copy *and* its attachments, through the helper built from `native/sync-status.swift`. Without the helper, on other systems and in folders outside iCloud, Omvra never says it.

**Newer format.** A folder whose description or any copy has a higher format is read if it can be, and never written.

**Clean-up** keeps the 10 newest copies, the last copy shared by any two computers and one a day for a week. It removes only files with a valid copy name whose work is already here. Other files, such as `… 2.omvra` from a sync service, are counted and left alone.

**Decisions**

- "Clear local data" unlinks the folder first and leaves its files. Otherwise emptying one computer would be sent to the other as deletes.
- Goal records can hold file paths. A path inside the home folder is published as `omvra-home:/…` and opens in the other computer's home folder. Other absolute paths stay as they are.
- Goal schedules run on the computer that set up the folder, until the person picks another (`omvra.goalScheduleOwner.v1`). Times that passed before a switch are not repeated. If the old computer is offline when another is chosen, it keeps running them until it loads that choice.
- The folder contains each computer's name, to say where a text came from.
- Linking a moved folder that holds the same workspace carries on from there. It makes no backup, because nothing is replaced.

**Not done.** Starting a task that an agent on another computer is working on does not warn first. Two real computers and real iCloud delays belong to plan task 9.

## Rollout and rollback

Each stage ships alone and is useful without the next.

1. **Repository boundary.** All reads and writes go through one main-process service that accepts record changes. Storage stays JSON. Failed saves become visible, and abandoned temporary files are cleaned up safely.
2. **Local SQLite.** Backup, import, verify, then switch reads and writes together, reusing the agent-work migration pattern. No period of writing to both.
3. **Choose the data folder.** Move, link or unlink. Attachments get workspace-relative names.
4. **Carry the workspace between computers.** Publish, load and recover from a split. Marked Beta until the two-computer tests pass.

**Rollback:** before the first write after switching, restore the verified backup. After it, export from SQLite back to the backup format; never switch an old JSON file back on. An older app that finds the switch marker must refuse to write.

## Performance targets

Proposed; the first storage task confirms them against a measured baseline using a copy sized like today's store and one ten times larger.

| Measure | Target |
| --- | --- |
| Data written when one task changes | Under 50 KB (today: the full 5.18 MB file) |
| Main process blocked by a save | Under 16 ms at the 95th percentile |
| Open the workspace, 650 tasks | No slower than today |
| Open the workspace, 6,500 tasks | Under 2 seconds to a usable view |
| Load a newer copy from the folder | Under 2 seconds once downloaded, with no frame longer than 50 ms |
| Publish a copy | Off the main process; no visible pause |

SQLite does not by itself reduce React re-rendering. Sending changed records, not full lists, is what helps there, so it is part of stage 1.

## Proof required before release

- Kill the app during save, migration, publish and load. No accepted change is lost, and only one store is in charge afterwards.
- Work on A, switch to B, switch back, ten times. Nothing is lost and no question is asked.
- Open B before A's last copy arrives, then let it arrive. Both sets of work survive.
- Leave an agent running on A while working on B. Both sets of work survive.
- Copies arrive late, out of order, duplicated, truncated, or listed but not downloaded.
- Clocks differ by an hour. A computer returns after 60 days. A computer is removed.
- An older version opens a newer folder. Newer fields survive.
- Folder removed, full, read-only, or signed out of iCloud: the app keeps working locally and says what is wrong.
- A search of the synced folder finds no tokens, sign-ins, prompts or transcripts.
- Backup and restore round-trip, including attachments.

## Open decisions

| # | Decision | Recommendation | Who decides |
| --- | --- | --- | --- |
| S-1 | How the workspace moves between computers | **Direction set by Sorin 2026-12-24:** one person switching computers. Technical design proposed here: live database local, finished copies in the folder | Sorin accepts it with task 3, before tasks 5 to 8 start |
| S-2 | Which sync services we promise | iCloud Drive on macOS first; others "may work" until tested | Sorin, after research |
| S-3 | How long the quiet period before publishing a copy is | 30 seconds, and always on quit | Arc, after research |
| S-4 | Largest attachment copied into the workspace | Ask above 25 MB | Sorin |
| S-5 | Native helper for upload status, if research shows it is needed | Yes, if it can be signed and shipped with the app; otherwise say only "Saved to folder" | Arc |

## Measurements: saving only what changed (JSON file, before SQLite)

Recorded on 24 December 2026 with `node scripts/workspace-storage/benchmark.cjs` (Node 26.13.1, macOS arm64, made-up data).
One task title changes per save. "Blocked" is how long the main process is busy in the save handler, excluding the listeners that run after it.
Both save methods were measured in the same run. "Open" reads the file and copies the task list; it is not full app start-up.

| Workspace | File | Save method | Sent per save | Blocked, median | Blocked, p95 |
| --- | --- | --- | --- | --- | --- |
| Today, 650 tasks | 5.3 MB | Full list (before) | 2,940,299 B | 19.4 ms | 22.5 ms |
| Today, 650 tasks | 5.3 MB | Changed record (after) | 146 B | 15.3 ms | 20.8 ms |
| 10×, 6,500 tasks | 53.1 MB | Full list (before) | 29,422,198 B | 212.2 ms | 218.6 ms |
| 10×, 6,500 tasks | 53.1 MB | Changed record (after) | 147 B | 136.3 ms | 147.5 ms |

Open: 10.2 ms median today, 114.8 ms at 10×.
The first baseline, taken before any code changed, was slower and noisier for the full list: 23.9 ms (p95 34.6) today and 281.3 ms (p95 521.2) at 10×.

The whole JSON file is still read and written on every save, so bytes written to disk have not changed and most of the blocked time remains. SQLite is what removes it.

## The local database, as built

Built on 24 December 2026. Until Sorin approves, a workspace moves only when Omvra starts with `OMVRA_WORKSPACE_DATABASE=1`. Everyone else keeps the JSON file, through the same code. A workspace that has moved always opens from its database.

### Where things are

| What | Place |
| --- | --- |
| Tasks, projects, people, milestones, columns, contributions, context, Goals, MCP audit | `<data folder>/<store name>/workspace-v1.sqlite` |
| Preferences, window layout, agent app settings | `<store name>-settings.json` |
| The old file, unchanged | `<store name>/before-move-<hash>.json` |
| Agent sessions | Their own database, unchanged |

`electron/services/workspace-keys.cjs` lists every key. A test fails if the code uses one that is not listed.

### Records and fields

Each task, person or other record is one row holding its complete JSON, with its list, ID and position next to it. A save writes only the rows that changed.

| 1.0 task field | 2.0 place |
| --- | --- |
| Comments, time entries, attachments, dependencies, milestone link, revision, archive state, every other field | In the task's own row, unchanged |
| Contributions | In the task's own row. Attempts and events are rows in their own lists. |
| A field Omvra does not know | Stays in the row, unchanged |

Separate tables for comments or time entries would need a second place for unknown fields and are not needed for the speed targets.

Reads and writes happen in the main process, not in a worker. More than a hundred places read straight after writing, and a save takes under 1 ms today, so a worker would add risk without a visible gain.

### Moving and going back

1. Claim the workspace, so no other Omvra process can use it.
2. Copy the old file to the backup and check the copy.
3. Import into a new database file.
4. Read everything back and compare every record and field.
5. Write the settings file.
6. Replace the old file with a short note. This is the switch: before it the JSON file is in charge, after it the database is.

The note is not JSON, so an older Omvra stops with an error and leaves it alone. Running the move twice changes nothing. Tests stop the process with `SIGKILL` at each step; every time, one complete store is in charge.

```bash
npm run workspace:storage -- status --folder "<data folder>"
```

`move` and `undo` take the same option. Quit Omvra first. `undo` writes the current workspace back to JSON, including later changes, and sets the database aside without deleting it.

The stdio MCP script uses the same storage. If Omvra is open, it sends its request to the app instead of opening the workspace itself.

### What a backup contains

Contains: tasks, projects, people, milestones, columns, contributions, context, Goals with their history, and preferences. Preferences can include the MCP access token, as in 1.0, so keep the file private.

Does not contain: agent sessions, or attached files themselves, only their paths.

A 1.0 backup restores into the database with the same result as moving that workspace in place. Restoring clears the lists and then writes them, as in 1.0. It is not one single step, so keep the backup file until the workspace looks right.

### Measurements

`node scripts/workspace-storage/benchmark.cjs`, Node 26.13.1, macOS arm64, made-up data, one task title changed per save.

| | JSON, 650 tasks | Database, 650 tasks | JSON, 6,500 tasks | Database, 6,500 tasks |
| --- | --- | --- | --- | --- |
| Save one edit, median / p95 | 21.9 / 24.1 ms | 0.3 / 0.5 ms | 183.7 / 192.7 ms | 2.9 / 3.8 ms |
| Written to disk per edit | 5.31 MB | 16.5 KB | 53.1 MB | 16.5 KB |
| Save the whole list, median / p95 | 28.2 / 33.2 ms | 2.8 / 5.3 ms | 238 / 277 ms | 33.9 / 55.4 ms |
| Open, median / p95 | 10.8 / 12.1 ms | 8.5 / 14.4 ms | 123 / 143 ms | 97.7 / 115.5 ms |
| Move, once | – | 145 ms | – | 1,034 ms |

Every target is met. The database file is about 45% larger than the JSON file (7.7 MB instead of 5.3 MB).

### Not done

- **Loading archived tasks on demand.** They cost about 4 ms when opening today and 49 ms at ten times the size, and no longer slow down saves. Dependency checks, archive views and backups need them. Recommendation: drop it.
- **Windows and Linux** are not tested.
- Abandoned `.tmp-` copies of the old file are not removed by the move.
