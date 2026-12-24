import type { ProjectMilestone, StatusColumn, Task } from '../types.ts';
import { getMilestoneProjectIds, getTasksForMilestone } from '../domain/roadmap.ts';

const count = (total: number, one: string, many = `${one}s`) => `${total} ${total === 1 ? one : many}`;

/** What deleting a milestone removes and keeps. Must match deleteMilestoneFromWorkspace. */
export function describeMilestoneDelete(milestone: ProjectMilestone, tasks: Task[]): string {
  const linked = getTasksForMilestone(milestone, tasks);
  if (linked.length === 0) return `This removes “${milestone.title}” with its dates and goals. No tasks are linked to it.`;
  const ids = new Set(milestone.linkedTaskIds || []);
  const dependent = linked.filter(task => ids.has(task.id) && (task.dependencyIds || []).length > 0).length;
  return `This removes “${milestone.title}” with its dates and goals. Its ${count(linked.length, 'task')} ${linked.length === 1 ? 'stays' : 'stay'} on your board.${
    dependent > 0 ? ` The dependencies of ${count(dependent, 'task')} are cleared.` : ''}`;
}

/** What deleting a project removes and keeps. Must match handleDeleteSwimlane in useAppShell. */
export function describeProjectDelete(projectId: string, tasks: Task[], milestones: ProjectMilestone[]): string {
  const affectedTasks = tasks.filter(task => task.swimlaneId === projectId || (task.projectIds || []).includes(projectId)).length;
  const lost = milestones.filter(milestone => {
    const ids = getMilestoneProjectIds(milestone);
    return ids.length > 0 && ids.every(id => id === projectId);
  });
  return [
    'This removes the project and its row on the timeline.',
    affectedTasks > 0 ? `Its ${count(affectedTasks, 'task')} ${affectedTasks === 1 ? 'stays, but no longer belongs' : 'stay, but no longer belong'} to this project.` : '',
    lost.length > 0 ? `${count(lost.length, 'milestone')} that only ${lost.length === 1 ? 'belongs' : 'belong'} to this project ${lost.length === 1 ? 'is' : 'are'} deleted too: ${
      lost.slice(0, 3).map(milestone => `“${milestone.title}”`).join(', ')}${lost.length > 3 ? ` and ${lost.length - 3} more` : ''}.` : '',
  ].filter(Boolean).join(' ');
}

/** What deleting a board column does to its tasks. Must match deleteStatusColumn. */
export function describeColumnDelete(columnId: string, columns: StatusColumn[], tasks: Task[]): string {
  const moved = tasks.filter(task => task.status === columnId).length;
  if (moved === 0) return 'This removes the column. No tasks are in it.';
  const next = columns.find(column => column.id !== columnId);
  return `This removes the column. Its ${count(moved, 'task')} ${moved === 1 ? 'moves' : 'move'} to “${next?.title || 'Open'}”.`;
}
