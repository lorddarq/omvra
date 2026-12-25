/** How much of a chapter's progress bar is filled at a step, from 0 to 1. */
export const chapterProgress = (group: number[], index: number) => group.filter(step => step <= index).length / group.length;
