# How synced folders behave

Milestone: UI 2.0 Redesign & Portable Workspace, plan task 2. Date: 2026-12-24. Not finished: the tests that need a second Mac, a laptop lid, sleep or no network still have to be run (steps below).

## Answer

**Can Omvra read the iCloud upload state? Yes.** A small Swift program read it from Electron's main process, also when signed with the hardened runtime. Electron and Node cannot read it on their own.

**Is iCloud Drive fast enough? On this Mac, yes.** A new 1.2 MB file was uploaded in 4.6 s (median of 10), 5.4 s at the slowest. How long a second Mac takes to receive it is not measured.

**The trap:** when a file is *replaced*, macOS kept calling it "uploaded" for up to 0.3 s after the new version was in place. Omvra would tell someone it is safe to switch when it is not. This did not happen in any of the 10 runs with a new file name.

## Recommendation

1. **Never overwrite a file in the synced folder.** Write each copy under a new name. This avoids the false "uploaded" and leaves nothing for two computers to edit at once.
2. **Ship the status reader as a signed helper** inside the app. Say "Uploaded, safe to switch" only when it reports every file of the newest copy as uploaded.
3. **Say "uploaded", not "on your other computer".** The state covers iCloud only.
4. **Check before reading.** A file that is not on this computer downloads during the read and blocks it (0.5 s here; it could be long on a slow network). Read off the main thread, with a time limit and a "Downloading" state.
5. **Verify every copy by checksum** and treat unknown file names as conflict copies: report them, never open or delete them silently.
6. **Promise iCloud Drive on macOS only.** Offer any other folder as "saved to folder", with no upload claim, until each service is tested. Proposed answer to decision S-2; Sorin decides.

## Results

Measured = seen on this Mac. Documented = the maker's page says so. Assumed = our reading, untested.

| iCloud case | Result | Basis |
| --- | --- | --- |
| Upload, new 1.2 MB file | Median 4.6 s, fastest 4.6 s, slowest 5.4 s, 10 of 10 | Measured |
| Upload, replaced file | Median 4.0 s, slowest 5.6 s, 10 of 10. False "uploaded" for the first 0.06–0.31 s in all 10 | Measured |
| Upload, 10 files at once | All 10 uploaded, seen together at 9.5 s. One batch only | Measured |
| Upload and download states | Waiting, uploading, uploaded, not downloaded, current: all readable | Measured |
| Error code while uploading | Code 4355 appeared during uploads that then succeeded. Do not show it as a failure by itself | Measured |
| File not on this computer, seen from Node | Still listed, full size shown, but `stat().blocks` is 0. 10 of 10 | Measured |
| Reading such a file | Node waits while it downloads. Median 0.54 s, slowest 0.70 s, content identical 10 of 10. The local copy had just been dropped on this same Mac, so this is not second-Mac timing | Measured |
| Upload timing promise | None. Apple says "as soon as possible" [1] | Documented |
| Optimise Mac Storage | Older documents move to iCloud when space is needed. No age or size rule given; "Keep Downloaded" prevents it [2] | Documented |
| Same new name on two computers | Second file gets a number: `abc 2.txt`. No duplicate if the contents match [3] | Documented |
| Same file edited on two computers | One version wins and the others are kept as versions until removed [3] | Documented |
| Offline | Upload waits; reading a file that is not downloaded fails or hangs | Assumed |
| Lid closed right after saving | Upload pauses until the Mac wakes | Assumed |
| Sleep during upload | Upload resumes after waking | Assumed |

### Other services

None was running here, so nothing below is measured.

| Service | Conflict copy | Files not on the computer |
| --- | --- | --- |
| Dropbox | Adds the editor's name, "conflicted copy" and the date [4] | In `~/Library/CloudStorage`; may become online-only when disk is low [5] |
| OneDrive | Adds the device name, such as `Report-JOHNS-SURFACE.txt` [6] | Windows marks them with file attributes [7] |
| Syncthing | `name.sync-conflict-<date>-<time>-<device>.ext`; also synced to other devices [8] | Not applicable: it copies whole files, through a hidden temporary file moved into place [8] |
| iCloud for Windows | Not found | A file must be downloaded before opening; folder is `iCloud Drive` in the user's folder [9] [10] |

## Reading the upload state from Electron

Working sample: [sync-status.swift](../../scripts/synced-folder/sync-status.swift). From Electron 43.9.2 one call took 0.34 s, including starting the program.

- **Tested:** compiled for Apple silicon, signed with `codesign --options runtime` and the app's inherited entitlements. It read the state from Electron's main process. No extra permission was asked for.
- **Not tested:** a real Developer ID signature, notarisation, and the packaged app. That signature was a local one.
- **Needed for release:** Apple asks for a Developer ID signature, a secure timestamp and the hardened runtime on the executables you distribute [11]. The helper must go through the app's normal signing step, and be built for Intel too if Omvra ships there.

## Method

Plan written before the runs: [METHOD.md](../../scripts/synced-folder/METHOD.md). Machine: Mac mini (M1), macOS 27.3, Node 26.13.1, wired network at about 900 Mbps down and 600 Mbps up, on mains power. Files were 1.2 MB of random bytes in a new iCloud folder, since removed.

The first replace test stopped at the first "uploaded" and gave a meaningless 19 ms. That is how the false state was found. The test was repeated to record every change for 8 s; the table uses the second version. Raw results: [first set](../../scripts/synced-folder/results-2026-12-24.json), [replace](../../scripts/synced-folder/results-2026-12-24-replace.txt).

## Limits

One Mac, one fast wired network, one session, ten runs per test (the ten-at-once test ran once). It says nothing about slow Wi-Fi, a full iCloud account or a busy iCloud. "Uploaded" is macOS's own report; no second device confirmed it.

## Still to test, by Sorin

Use made-up files, not the real workspace. A = the Mac you save on, B = the second Mac. Same Apple Account, iCloud Drive on.

**1. Arrival on B (10 times).** On B, open the `Omvra sync test` folder in iCloud Drive in Finder. On A run the line below and note the time it prints. Note when the file shows on B, then when it opens.

```bash
F="$HOME/Library/Mobile Documents/com~apple~CloudDocs/Omvra sync test"; mkdir -p "$F"; head -c 1200000 /dev/urandom > "$F/copy-$(date +%s).bin"; date
```

**2. Lid closed.** Needs a laptop as A. Run the line, close the lid within 2 s, wait 5 minutes. Is the file on B? Open the lid and note when it arrives.

**3. Sleep.** Same, using Apple menu > Sleep.

**4. Offline.** Turn Wi-Fi off on A, run the line, wait 1 minute, turn it on. Note when the file reaches B. Then on B choose Remove Download for a file, turn Wi-Fi off and open it. Note the message and the wait.

**5. Conflict.** Turn Wi-Fi off on both. Create `same.txt` with different text on each. Turn Wi-Fi on. Note every file name and which text each holds.

## Sources

All opened 2026-12-24.

1. Apple, [iCloud File Management](https://developer.apple.com/library/content/documentation/FileManagement/Conceptual/FileSystemProgrammingGuide/iCloud/iCloud.html)
2. Apple, [Work with files in iCloud Drive](https://support.apple.com/guide/mac-help/mchl1a02d711/mac)
3. Apple, [TN2336](https://developer.apple.com/library/content/technotes/tn2336/_index.html) (2016)
4. Dropbox, [Conflicted copies](https://help.dropbox.com/organize/conflicted-copy)
5. Dropbox, [Dropbox on File Provider](https://help.dropbox.com/installs/macos-faqs)
6. Microsoft, [Troubleshoot sync issues](https://learn.microsoft.com/en-us/sharepoint/troubleshoot/sync/troubleshoot-sync-issues)
7. Microsoft, [File attribute constants](https://learn.microsoft.com/en-us/windows/win32/fileio/file-attribute-constants) (does not name OneDrive)
8. Syncthing, [Understanding synchronization](https://docs.syncthing.net/users/syncing)
9. Apple, [Keep files downloaded, iCloud for Windows](https://support.apple.com/guide/icloud-windows/keep-files-downloaded-icw8531ad6b7/icloud)
10. Apple, [Set up iCloud Drive on Windows](https://support.apple.com/guide/icloud-windows/set-up-icloud-drive-icw0144825a5/icloud)
11. Apple, [Notarizing macOS software](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution.md)
