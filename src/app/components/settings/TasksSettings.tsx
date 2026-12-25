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
    <SettingsPage title="Tasks" description="Choose what your views show and what each column means.">
      <SettingsCard tone="plain">
        <SettingsSwitch title="Completed work on Timeline and Milestones" description="Keep showing tasks and milestones after they are done." checked={showCompletedTimelineTasks} onChange={onShowCompletedTimelineTasksChange} />
      </SettingsCard>
      <SettingsCard title="What each Kanban column means" description="Omvra uses this to work out progress and load. You can name your columns anything.">
        {statusColumns.map(column => (
          <div key={column.id} className="settings-row">
            <span>{column.title}</span>
            <Select
              value={column.roadmapStage ?? getDefaultColumnSemantics(column.id).roadmapStage}
              onValueChange={value => onUpdateStatusColumn(column.id, { roadmapStage: value as RoadmapStage })}
            >
              <SelectTrigger aria-label={`What ${column.title} means`}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="not-started">Not started</SelectItem>
                <SelectItem value="in-progress">In progress</SelectItem>
                <SelectItem value="in-review">In review</SelectItem>
                <SelectItem value="complete">Done</SelectItem>
                <SelectItem value="excluded">Don’t count</SelectItem>
              </SelectContent>
            </Select>
          </div>
        ))}
      </SettingsCard>
    </SettingsPage>
  );
}
