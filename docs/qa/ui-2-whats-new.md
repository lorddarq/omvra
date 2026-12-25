# What's new since 1.0

Evidence for `task-79d7d1b1-b6a8-4a27-98f6-13170511e8ef`, checked on 25 December 2026.

[Recording](ui-2-whats-new/walkthrough.mp4), and one still per scene with reduced motion in the same folder.

| Check | Result |
| --- | --- |
| Someone who has used Omvra before sees it once | Pass, in the built app: shown, closed, not shown at the next start |
| A new person gets the tour first, then this | Pass. Get started opens the first task instead, and this comes at the next start |
| It can be opened again | Pass: Settings, Help, What's new, Show |
| Keyboard | Pass: arrows, Tab stays inside, Escape closes, focus goes back to Settings |
| Screen reader | Dialog name, step number and a sentence per picture are in place. Not tried with VoiceOver |
| Reduced motion | Pass: each picture is a finished still |
| Small window, 700 × 480 | Pass: the buttons stay in view |
| Dark | Pass. The window stays light, like the tour |
| Sample data | Kept in its own store in `whatsNew/sampleWorkspace.ts`, never saved |

There is no check on the version number. The window shows once to anyone with an earlier tour record. For the next release, change `WHATS_NEW_RELEASE`.

Not tested: the installed app, and updating from 1.x.

## Changed for 2.2.0

It opens after the tour, covers only the major changes since 1.0, and shows Notifications in place of agent profiles. `WHATS_NEW_RELEASE` is now `2.2`, so everyone sees it once more. The recording and stills show the first version.
