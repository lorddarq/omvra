import type { RoadmapStage, StatusColumn } from '../../types';
import { getDefaultColumnSemantics } from '../../utils/statusColumnSemantics';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { SettingsCard, SettingsPage, SettingsSwitch } from './SettingsLayout';

interface TasksSettingsProps {
  statusColumns: StatusColumn[];
  showCompletedTimelineTasks: boolean;
  onShowCompletedTimelineTasksChange: (show: boolean) => void;
  onUpdateStatusColumn: (columnId: string, updates: Partial<Omit<StatusColumn, 'id'>>) => void;
}

export function TasksSettings({ statusColumns, showCompletedTimelineTasks, onShowCompletedTimelineTasksChange, onUpdateStatusColumn }: TasksSettingsProps) {
  return (
    <SettingsPage title="Tasks" description="Configure workload and roadmap behavior for your tasks.">
      <SettingsCard tone="plain">
        <SettingsSwitch title="Completed work on Timeline and Roadmap" description="Show tasks and milestones classified as complete." checked={showCompletedTimelineTasks} onChange={onShowCompletedTimelineTasksChange} />
      </SettingsCard>
      <SettingsCard title="Kanban workflow categories" description="Define what each column means. Names can stay completely custom.">
        {statusColumns.map(column => (
          <div key={column.id} className="settings-row">
            <span>{column.title}</span>
            <Select
              value={column.roadmapStage ?? getDefaultColumnSemantics(column.id).roadmapStage}
              onValueChange={value => onUpdateStatusColumn(column.id, { roadmapStage: value as RoadmapStage })}
            >
              <SelectTrigger aria-label={`${column.title} workflow category`}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="not-started">Backlog</SelectItem>
                <SelectItem value="in-progress">In progress</SelectItem>
                <SelectItem value="in-review">In review</SelectItem>
                <SelectItem value="complete">Done</SelectItem>
                <SelectItem value="excluded">Excluded</SelectItem>
              </SelectContent>
            </Select>
          </div>
        ))}
      </SettingsCard>
    </SettingsPage>
  );
}
