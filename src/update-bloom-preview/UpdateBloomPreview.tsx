import { useLayoutEffect, useRef, useState } from 'react';
import { AnchoredPanel, AnchoredPanelSection } from '../app/components/AnchoredPanel';
import { TaskCard } from '../app/components/TaskCard';
import { TaskCheckboxControl } from '../app/components/TaskCheckboxControl';
import { TaskCommentsSection } from '../app/components/TaskCommentsSection';
import { TaskDescriptionSection } from '../app/components/TaskDescriptionSection';
import { TaskFooterActions } from '../app/components/TaskFooterActions';
import { TaskDependencyDetailsSection, TaskSummarySection } from '../app/components/TaskSummarySection';
import { playAgentPulse } from '../app/components/effects/agentPulse';
import { AttachmentIcon } from '../app/components/icons/AttachmentIcon';
import { BasicInfoIcon } from '../app/components/icons/BasicInfoIcon';
import { DescriptionIcon } from '../app/components/icons/DescriptionIcon';
import { MessagesIcon } from '../app/components/icons/MessagesIcon';
import { NodesIcon } from '../app/components/icons/NodesIcon';
import { Button } from '../app/components/ui/button';
import { Input } from '../app/components/ui/input';
import type { TaskComment, TaskPriority } from '../app/types';

type SurfaceId = 'dialog' | 'card' | 'form';
type UpdateId = 'status' | 'description' | 'comment' | 'several';

interface FixtureTask {
  status: string;
  priority: TaskPriority;
  notes: string;
  comments: TaskComment[];
}

const FIRST_TASK: FixtureTask = {
  status: 'In Progress',
  priority: 'moderate',
  notes: 'Let people move a workspace to another computer without losing history.\n\n- [x] Agree on the export format\n- [x] Write the export\n- [ ] Read it back on a clean machine\n- [ ] Show what could not be moved\n\nThe file must open on **macOS and Windows**. See `workspace-storage-portability.md` for the format.',
  comments: [
    { id: 'c1', author: 'Mara', content: 'Please keep attachments out of the first version.', createdAt: '2026-12-28T09:10:00.000Z' },
  ],
};

const UPDATES: Record<UpdateId, { label: string; apply: (task: FixtureTask) => FixtureTask }> = {
  status: {
    label: 'Change status',
    apply: task => ({ ...task, status: task.status === 'In Progress' ? 'Testing' : 'In Progress' }),
  },
  description: {
    label: 'Tick a to-do',
    apply: task => ({ ...task, notes: task.notes.includes('- [ ] Read') ? task.notes.replace('- [ ] Read', '- [x] Read') : task.notes.replace('- [x] Read', '- [ ] Read') }),
  },
  comment: {
    label: 'Add a comment',
    apply: task => ({ ...task, comments: [{ id: `c${task.comments.length + 1}`, author: 'Claude', content: 'The export now opens on a clean machine. Two links still point at the old folder.', createdAt: '2026-12-29T10:00:00.000Z' }, ...task.comments].slice(0, 3) }),
  },
  several: {
    label: 'Change several',
    apply: task => ({ ...task, priority: task.priority === 'urgent' ? 'moderate' : 'urgent', status: task.status === 'In Progress' ? 'Testing' : 'In Progress', notes: task.notes.includes('- [ ] Read') ? task.notes.replace('- [ ] Read', '- [x] Read') : task.notes }),
  },
};

const NAV = [{
  label: 'Task Details',
  items: [
    { id: 'task-basic', label: 'Basics', icon: BasicInfoIcon },
    { id: 'task-description', label: 'Description', icon: DescriptionIcon },
    { id: 'task-dependencies', label: 'Dependencies', icon: NodesIcon },
    { id: 'task-attachments', label: 'Attachments', icon: AttachmentIcon },
    { id: 'task-comments', label: 'Comments', icon: MessagesIcon },
  ],
}];

const PRIORITY_LABEL: Record<TaskPriority, string> = { urgent: 'Urgent', moderate: 'Moderate', normal: 'Normal', low: 'Low priority' };

const params = new URLSearchParams(window.location.search);

export function UpdateBloomPreview() {
  const [task, setTask] = useState(FIRST_TASK);
  const [comment, setComment] = useState('');
  const [isChecked, setIsChecked] = useState(true);
  const [isDark, setIsDark] = useState(params.get('theme') === 'dark');
  const [isReduced, setIsReduced] = useState(params.has('reduced'));
  const surfaces = useRef<Partial<Record<SurfaceId, HTMLElement | null>>>({});
  const isPending = useRef(false);

  useLayoutEffect(() => { document.documentElement.classList.toggle('dark', isDark); }, [isDark]);

  const play = (id: SurfaceId) => {
    const surface = surfaces.current[id];
    if (surface) playAgentPulse([surface], isReduced || undefined);
  };

  // The new values are in place before the wave starts, as they are in the app.
  useLayoutEffect(() => {
    if (!isPending.current) return;
    isPending.current = false;
    play('dialog');
  });

  const update = (id: UpdateId) => {
    isPending.current = true;
    setTask(UPDATES[id].apply);
  };

  const surfaceProps = (id: SurfaceId) => ({
    ref: (element: HTMLElement | null) => { surfaces.current[id] = element; },
  });

  return (
    <div className="min-h-screen bg-[light-dark(#d9d9dc,#101012)] p-6 text-[var(--omvra-color-text-body)]" style={{ colorScheme: isDark ? 'dark' : 'light' }}>
      <header className="omvra-surface mx-auto mb-6 flex w-fit max-w-full flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3 text-xs">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(UPDATES) as UpdateId[]).map(id => (
            <Button key={id} variant={id === 'several' ? 'primary' : 'outline'} size="sm" onClick={() => update(id)}>{UPDATES[id].label}</Button>
          ))}
          <Button variant="outline" size="sm" onClick={() => play('card')}>Card</Button>
          <Button variant="outline" size="sm" onClick={() => play('form')}>Form</Button>
        </div>
        <Toggle label="Dark" checked={isDark} onChange={setIsDark} />
        <Toggle label="Reduced motion" checked={isReduced} onChange={setIsReduced} />
      </header>

      <main className="mx-auto flex w-fit max-w-full flex-wrap items-start justify-center gap-8">
        <section
          {...surfaceProps('dialog')}
          aria-label="Task details"
          className="omvra-dialog relative flex h-[780px] w-[min(837px,calc(100vw-3rem))] flex-col overflow-hidden rounded-smooth-[24px] bg-card p-2 shadow-[0_2px_8px_rgba(0,0,0,0.10),0_-6px_12px_rgba(0,0,0,0.10),0_14px_28px_rgba(0,0,0,0.10)]"
        >
          <AnchoredPanel
            className="h-auto min-h-0 flex-1"
            contentClassName="space-y-8"
            title="Move a workspace to another computer"
            navGroups={NAV}
            footer={<TaskFooterActions canMoveToReview onMoveToReview={() => {}} onClose={() => {}} />}
          >
            <AnchoredPanelSection id="task-basic" title="Basics">
              <TaskSummarySection
                statusLabel={task.status} primaryTimelineProject="Workspace storage" assigneeLabel="Claude (Agent)" assigneeKind="agentic"
                timelineLabel="Dec 22 – Jan 9" taskSizeLabel="M" complexityLabel="high" priority={task.priority} priorityLabel={PRIORITY_LABEL[task.priority]}
                blocked={false} blockedLabel="No" milestoneLabel="UI 2.0"
              />
            </AnchoredPanelSection>
            <AnchoredPanelSection id="task-description" title="Description">
              <TaskDescriptionSection notes={task.notes} />
            </AnchoredPanelSection>
            <AnchoredPanelSection id="task-comments" title="Comments">
              <TaskCommentsSection comments={task.comments} newComment={comment} onNewCommentChange={setComment} onAddComment={() => setComment('')} formatDate={value => (value ? new Date(value).toLocaleDateString() : '')} canAddComment={Boolean(comment.trim())} />
            </AnchoredPanelSection>
            <AnchoredPanelSection id="task-dependencies" title="Dependencies">
              <TaskDependencyDetailsSection dependencies={[{ id: 'd1', title: 'Name every storage key', status: 'Done', statusColor: '#16a34a' }, { id: 'd2', title: 'Write the export format', status: 'In Progress', statusColor: '#2563eb' }]} />
            </AnchoredPanelSection>
          </AnchoredPanel>
        </section>

        <div className="flex w-[300px] flex-col gap-8">
          <div {...surfaceProps('card')} className="relative rounded-smooth-[8px]">
            <TaskCard title="Move a workspace to another computer" notes={task.notes} priority={task.priority} project="Workspace storage, UI 2.0" orchestratorName="Claude" contributorCount={2} />
          </div>
          <div {...surfaceProps('form')} className="omvra-menu relative flex flex-col gap-4 overflow-hidden p-4 text-xs">
            <label className="flex flex-col gap-1.5">Title<Input defaultValue="Move a workspace" /></label>
            <label className="flex items-center gap-2"><TaskCheckboxControl checked={isChecked} onCheckedChange={setIsChecked} />Tell me when it is done</label>
            <div className="flex gap-1.5">
              {['bg-blue-600', 'bg-emerald-600', 'bg-rose-600', 'bg-zinc-900'].map(color => <span key={color} className={`size-6 rounded-full ${color}`} />)}
            </div>
            <div className="flex flex-wrap gap-2"><Button size="sm" variant="primary">Save</Button><Button size="sm" variant="outline">Cancel</Button></div>
          </div>
        </div>
      </main>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="flex items-center gap-2"><TaskCheckboxControl checked={checked} onCheckedChange={onChange} />{label}</label>;
}
