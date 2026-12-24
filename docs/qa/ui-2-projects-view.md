# Projects view and PDF report

Task 15 of the UI 2.0 plan (gaps P1, P2, P3, P5). Checked on 24 December 2026 in the built app on a temporary workspace of made-up data, in light and dark, at 1440×900 and in a narrow window. Figma has no dark design; dark uses the colour tokens.

## Screens

[Directory](ui-2-projects-view/1-directory.png), [project](ui-2-projects-view/2-project.png), [allocation](ui-2-projects-view/3-allocation.png), [how it is estimated](ui-2-projects-view/4-estimate.png), [report](ui-2-projects-view/5-report.png), [200 tasks](ui-2-projects-view/200-tasks.png), [no tasks](ui-2-projects-view/empty.png), [long names](ui-2-projects-view/long-names.png), [overdue](ui-2-projects-view/overdue.png), [token use unavailable](ui-2-projects-view/history-unavailable.png), [narrow](ui-2-projects-view/narrow.png), [dark](ui-2-projects-view/dark.png).

Sample reports: [normal](ui-2-projects-view/sample-report.pdf), [long names and many milestones](ui-2-projects-view/sample-report-long.pdf), [totals only](ui-2-projects-view/sample-report-totals-only.pdf).

## How it works

- The page and the PDF use one report object (`src/app/domain/projects.ts`), so they cannot differ. The figures come from task 14, see [project-figures.md](../architecture/project-figures.md).
- "Totals only" leaves out every name, for sharing outside the team.

## Different from the design

- The preview has no page count. Omvra only knows it once the PDF is made.

## Checks

`src/app/domain/projects.test.ts`.
