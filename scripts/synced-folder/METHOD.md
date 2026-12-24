# Method: synced folder tests

Written before the runs, 2026-12-24.

**Question:** can Omvra put finished copies of a workspace in a synced folder and tell the person truthfully when it is safe to switch computers?
**Decision it feeds:** the storage contract (task 3), accepted by Arc and Sorin.

Files are random bytes (made up, cannot be compressed), 1.2 MB, in a new folder that contains nothing else. Each test runs ten times. Times start when the finished file appears under its final name.

| Test | Steps | Yes or no |
| --- | --- | --- |
| A. New file | Write under a temporary name outside the folder, move in, poll until macOS says uploaded | Reports "not uploaded", then "uploaded" |
| B. Not downloaded, then read | Drop the local copy, look at it with Node, then read it and compare the checksum | Node can tell before reading; content matches |
| C. Replace a file | Move a new version over an uploaded one | State goes back to "not uploaded" first |
| D. Ten at once | Move ten files in together | All uploaded, none missing |
| E. From Electron | Run the status reader from Electron's main process, signed the way the packaged app is | Same answer as from the terminal |

A file counts as uploaded only when macOS reports it. That shows the file reached iCloud, not that the second Mac has it. Second Mac, sleep, lid and offline tests need Sorin.
