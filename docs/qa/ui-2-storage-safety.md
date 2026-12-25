# Are storage and switching computers safe?

Plan task 9 (`task-29e83074-29d0-4730-ac1c-18d4bfa9bd6e`), gaps D1 to D5. Tested on 2026-12-25 against the proof list in the [storage contract](../architecture/workspace-storage-portability.md#proof-required-before-release).

## Answer

- **One computer: safe.** 568 random kills plus 8 kills of the packaged app lost no saved change.
- **Switching from one computer to the other: safe.** Sorin's two linked computers work, and ten switches through real iCloud Drive lost nothing.
- **Working on both computers at the same time: safe after two fixes.** Both bugs below are fixed in 2.0.0. Version 1.1.0 still has them.
- **Leaks: none found.**

**Recommendation:** release the fixes, and update both computers: one that still runs 1.1.0 can still combine wrongly. Sorin decides whether the folder feature leaves Beta.

## Bugs found and fixed

**B-1. After both computers combined at the same moment, a later change could be undone (high, fixed).** Both computers change something and combine each other's copy before seeing the other's combined copy. Two older copies are then equally good starting points, and Omvra used only one, so work from the other looked new again. Seen without any crash:

- A status set back to Open returned to Done, on both computers.
- A deleted task came back.
- The person was asked about a text only one side had changed.
- 22 logged minutes became 32.

*Fix:* Omvra combines all shared starting copies and compares with the result. Each computer keeps that result when it combines, because clean-up removes the older copies. A first version without this still lost minutes in 8 of 10 crash runs.

**B-2. The same amount logged on both computers counted once (medium, fixed).** 30 minutes on each gave 30, not 60. The first time logged on a task was also wrong with different amounts: 30 and 20 gave 30. Both are now added up. If both computers lower a total, the later correction is used.

Totals that are already wrong are not repaired: a total can also be set by hand, and the list of time entries has a limit, so the right number cannot always be known.

**Crash test after the fixes:** the same 10 runs of 40 rounds. 547 kills, 6,903 saves, 91 combinations from more than one starting copy. Nothing lost or doubled, no questions, and exact minutes on both computers in every run. Before the fixes, the minutes were wrong in all 10.

## Proof list

| # | Item | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Killed during save, move, publish and load | **Pass** | 340 random kills on the database (4,395 saves) and 228 on the JSON file (1,890 saves): nothing accepted was lost or doubled, apart from the minutes total in B-1. After the fixes: 547 more kills, minutes exact. Move: killed at each step by `workspace-database.test.cjs`. Packaged app: 8 kills right after a save |
| 2 | Ten switches, nothing lost, no question | **Pass** | Packaged app twice on one Mac, through real iCloud Drive. Two real computers: works, by Sorin's report |
| 3 | B opened before A's copy arrives | **Pass** | Automated test; late files in every crash run |
| 4 | Agent running on A while working on B | **Pass, after the fixes** | Automated tests in both orders, and 10 crash runs |
| 5 | Late, out of order, repeated, cut short, not downloaded | **Pass** | 10 crash runs with about 2,000 late, 250 cut-short and 39 repeated files; "not downloaded" by automated test only |
| 6 | Clock an hour off; back after 60 days; computer removed | **Pass, partly** | Automated tests for the clock and the clean-up rule. No 60-day run |
| 7 | Older version, newer folder | **Pass** | Automated test with a made-up newer format |
| 8 | Folder removed, full, read-only | **Pass** | Automated tests; a full disk only when linking |
| 8 | Signed out of iCloud | **Not tested** | Needs Sorin, see below |
| 9 | No tokens, sign-ins, prompts or transcripts in the folder | **Pass** | 27 markers planted in every local key, the token and project folders: none in any shared file. Text a person or agent writes in a task is shared as written |
| 10 | Backup and restore; upgrade; going back | **Pass** | Packaged app moved a 1.0 file of 650 tasks and went back with later work kept. Backup round trip by automated tests |

## Speed

Made-up data, Mac mini M1, Node 26.13.1. "Blocked" is the longest time the main process could do nothing else.

| Measure | Target | 650 tasks | 6,500 tasks |
| --- | --- | --- | --- |
| Written per edit, database | Under 50 KB | 16.5 KB, pass | 16.5 KB, pass |
| Save, p95, database | Under 16 ms | 0.5 ms, pass | 5.5 ms, pass |
| Save, p95, JSON file | Under 16 ms | 29.7 ms, **miss** | 216 ms, **miss** |
| Open, median (JSON file: 11.2 / 130 ms) | No slower; under 2 s at 10× | 8.6 ms, pass | 108 ms, pass |
| Load a copy, slowest | Under 2 s | 0.12 s, pass | 1.7 s, pass |
| Blocked while loading, slowest | 50 ms | 26 ms, pass | 493 ms, **miss** |
| Blocked while publishing, slowest | No visible pause | 5 ms, pass | 39 ms, pass |

The JSON file is still the default until Sorin approves the move to the database. "Open" is the storage part, not a complete start of the interface.

## Not tested, and not promised

- **Both computers combining at the same moment, on two real computers.** The crash test and the automated tests cover it. The packaged checks passed again with the fixes, but they switch from one computer to the other.
- **Windows, Linux, and iCloud for Windows.**
- **Dropbox, OneDrive, Google Drive, Syncthing.** The app names only iCloud Drive. In other folders it never says "uploaded" or "safe to switch".
- **Losing power.** Killing the app is not the same: the system still finishes its writes. The database asks the disk to confirm each save.
- **A release build with Apple's signature.** The packaged app was built from commit `eaa619a`, and again from `6182a39` with the fixes, with a local signature. Its upload helper worked: macOS confirmed the upload after 6.3 s.

## For Sorin, on the second computer

About five minutes, with a made-up task:

1. **Sleep:** on A, change the task's title and close the lid at once. Wait a minute, open Omvra on B. Then open A again. Expected: B gets the title at the latest after A wakes.
2. **No network:** turn off Wi-Fi on B, change the title there, turn it on again. Expected: A shows the title within about a minute.
3. **Signed out:** only if you want to know. Signing out of iCloud affects all of iCloud Drive on that computer, so it is fine to leave this untested.

## Run it again

```bash
node scripts/workspace-storage/crash-soak.cjs 40 1 database
```

```bash
node scripts/workspace-storage/leak-search.cjs
```

```bash
node scripts/workspace-storage/sync-speed.cjs
```

```bash
node scripts/workspace-storage/verify-packaged.cjs "<path to Omvra.app>"
```

The crash run also checks the minutes total, and ends with an error if it is off. The packaged check creates a folder in your iCloud Drive and removes it afterwards.
