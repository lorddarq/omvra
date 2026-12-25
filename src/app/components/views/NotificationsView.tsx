import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { formatMinutes } from '../../domain/allocationReport';
import { formatSince } from '../../domain/agents';
import {
  ALL_PROJECTS, countNeedsYou, describeEnding, describeSince, filterNotifications, groupNotifications, isFilteringNotifications, NO_NOTIFICATION_FILTERS, notificationProjects, splitTaskNotes, statusForStage,
  type NotificationFilters, type NotificationPeriod,
} from '../../domain/notifications';
import type { ProjectMilestone, StatusColumn, Task, TaskStatus, TimelineSwimlane } from '../../types';
import { getMilestoneForTask } from '../../utils/roadmap';
import { extractTaskCardContent } from '../../utils/taskNotes';
import { AgentAvatar } from '../AgentAvatar';
import { useAgentSessionSupervisor, useSessionPeek, type SessionDockItem } from '../AgentSessionSupervisor';
import { EmptyStateCard } from '../EmptyStateCard';
import { EMPTY_STATES, nothingNeedsYou, notificationsNoMatch } from '../emptyStates';
import { FilterSelect } from '../FilterSelect';
import { MarkdownContent } from '../MarkdownContent';
import { useNotifications, type AppNotification } from '../NotificationsProvider';
import type { RuntimePermissionField, RuntimePermissionRequest } from '../RuntimePermissionCard';
import { buildPermissionResponse } from '../runtimePermissionResponse';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { NativeCheckbox } from '../ui/native-checkbox';
import { SearchInput } from '../ui/search-input';
import { SelectItem } from '../ui/select';
import { Textarea } from '../ui/textarea';
import { moveInList } from '../ViewList';

const MAX_CHECKS = 8;
const MAX_ASKED = 320;
const HEADINGS: Partial<Record<AppNotification['kind'], string>> = { review: 'Ready for review' };
const BADGES = { info: 'info', warning: 'warning', danger: 'destructive', positive: 'positive' } as const;
const PERIODS: Array<[NotificationPeriod, string]> = [['any', 'Any date'], ['today', 'Today'], ['week', 'Last 7 days'], ['month', 'Last 30 days'], ['older', 'Older']];
// What someone was typing outlives a look at another view, but not the app.
const drafts = new Map<string, string>();

function useDraft(key: string): [string, (text: string) => void] {
  const [text, setText] = useState(() => drafts.get(key) ?? '');
  const update = (next: string) => { if (next) drafts.set(key, next); else drafts.delete(key); setText(next); };
  return [text, update];
}

interface NotificationsViewProps {
  projects: TimelineSwimlane[];
  milestones: ProjectMilestone[];
  statusColumns: StatusColumn[];
  onOpenTask: (task: Task) => void;
  onMoveTask: (taskId: string, status: TaskStatus) => void;
  onAddComment: (taskId: string, content: string) => void;
}

export function NotificationsView({ projects, milestones, statusColumns, onOpenTask, onMoveTask, onAddComment }: NotificationsViewProps) {
  const { items, now } = useNotifications();
  const { sessionsStatus } = useAgentSessionSupervisor();
  const [selectedId, setSelectedId] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [filters, setFilters] = useState(NO_NOTIFICATION_FILTERS);
  const [showAllEarlier, setShowAllEarlier] = useState(false);
  const change = (next: Partial<NotificationFilters>) => setFilters(current => ({ ...current, ...next }));
  const clearFilters = () => setFilters(NO_NOTIFICATION_FILTERS);
  const isFiltering = isFilteringNotifications(filters);
  // Someone who looks for something gets everything that matches.
  const groups = groupNotifications(filterNotifications(items, filters, now), isFiltering || showAllEarlier);
  const needsYou = groups.find(group => group.id === 'needs-you')?.items ?? [];
  const working = groups.find(group => group.id === 'working')?.items[0];
  const selected = groups.flatMap(group => group.items).find(item => item.id === selectedId) ?? needsYou[0];
  /** On to the next one. The one just answered may take a moment to leave the list. */
  const finish = (id: string) => {
    setSelectedId(needsYou.find(item => item.id !== id)?.id ?? '');
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  return (
    <div className="people-view">
      {items.length > 0 && (
        <nav className="people-list notifications-list" aria-label="Notifications" onKeyDown={moveInList}>
          <SearchInput className="!h-9" value={filters.query} placeholder="Search notifications" aria-label="Search notifications" onChange={event => change({ query: event.target.value })} />
          <div className="people-list-scroll">
            {groups.map(group => (
              <section key={group.id} aria-labelledby={`notifications-${group.id}`}>
                <h2 id={`notifications-${group.id}`} className="people-list-heading">{group.label} <span>{group.total}</span></h2>
                <ul>
                  {group.items.map(item => (
                    <li key={item.id}>
                      <button type="button" className="people-person" aria-current={item.id === selected?.id || undefined} onClick={() => setSelectedId(item.id)}>
                        <AgentAvatar agent={item.agent ?? { name: item.agentName }} />
                        <span className="min-w-0 flex-1">
                          <span className="people-person-name" title={item.title}>{item.title}</span>
                          <span className="people-person-role notifications-meta">
                            <span>{item.kind === 'earlier' || !item.project ? item.agentName : `${item.agentName} · ${item.project}`}</span>
                            <span>{[' ', item.kind === 'earlier' ? describeEnding(item, now) : formatSince(item.at, now)].filter(Boolean).join('· ')}</span>
                          </span>
                        </span>
                        {item.tone && item.kind !== 'earlier' && <span className="people-pill" data-tone={item.tone}>{item.label}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
                {group.total > group.items.length && <Button type="button" variant="link" className="notifications-more" onClick={() => setShowAllEarlier(true)}>Show all {group.total}</Button>}
              </section>
            ))}
            {groups.length === 0 && <p className="people-no-match" role="status">No notifications match.</p>}
          </div>
        </nav>
      )}
      <div className="people-card">
        <header className="people-toolbar">
          <h1 ref={headingRef} tabIndex={-1} className="outline-none">Notifications</h1>
          {items.length > 0 && (
            <div className="notifications-filters">
              <FilterSelect value={filters.project} label="Project" onValueChange={project => change({ project })}>
                <SelectItem value={ALL_PROJECTS}>All projects</SelectItem>
                {notificationProjects(items, projects, filters.project).map(project => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}
              </FilterSelect>
              <FilterSelect value={filters.period} label="Date" onValueChange={period => change({ period: period as NotificationPeriod })}>
                {PERIODS.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
              </FilterSelect>
              {isFiltering && <Button type="button" variant="ghost" size="icon-sm" aria-label="Clear search and filters" title="Clear search and filters" onClick={clearFilters}><X className="size-4" /></Button>}
            </div>
          )}
        </header>
        {selected ? (
          <div className="people-body notifications-body">
            <div key={selected.id} className="notifications-main">
              <header className="notifications-header">
                <div className="min-w-0 flex-1">
                  <div className="notifications-title">
                    <h2 title={selected.title}>{selected.title}</h2>
                    {selected.tone && selected.kind !== 'earlier' && <Badge variant={BADGES[selected.tone]}>{selected.session?.attention?.kind === 'batch-finished' ? 'Finished for now' : HEADINGS[selected.kind] ?? selected.label}</Badge>}
                  </div>
                  <p>{[describe(selected, now), selected.project].filter(Boolean).join(' · ')}</p>
                </div>
                {selected.task && <Button type="button" variant="tertiary" onClick={() => onOpenTask(selected.task!)}>Open task</Button>}
              </header>
              {(selected.kind === 'question' || selected.kind === 'permission') && selected.session
                ? <RequestPanel item={selected} session={selected.session} onDone={() => finish(selected.id)} />
                : <WorkPanel item={selected} statusColumns={statusColumns} onMoveTask={onMoveTask} onAddComment={onAddComment} onOpenTask={onOpenTask} onDone={() => finish(selected.id)} />}
            </div>
            {selected.task && <TaskContext item={selected} task={selected.task} milestone={getMilestoneForTask(selected.task, milestones)?.title} />}
          </div>
        ) : (
          <div className="people-empty">
            {isFiltering && items.length > 0
              ? <EmptyStateCard {...notificationsNoMatch(groups.length > 0, countNeedsYou(items))} onAction={clearFilters} />
              : groups.length > 0
              ? <EmptyStateCard {...nothingNeedsYou(working && { agent: working.agentName, title: working.title })} />
              : sessionsStatus === 'loading' ? <p role="status" className="omvra-hint">Finding out what your agents are doing…</p> : <EmptyStateCard {...EMPTY_STATES.notifications} />}
          </div>
        )}
      </div>
    </div>
  );
}

function describe(item: AppNotification, now: Date): string {
  const { agentName: agent, kind, label } = item;
  const since = describeSince(item.at, now);
  if (kind === 'question' || kind === 'permission') return `${agent} stopped and is waiting for you`;
  if (kind === 'review') return `${agent} finished this${since && ` ${since}`}`;
  if (kind === 'working') return `${agent} started this${since && ` ${since}`}`;
  if (kind === 'problem') return `${agent} stopped${since && ` ${since}`}`;
  return `${agent} · ${describeEnding({ label, at: item.at }, now)}`;
}

function TaskContext({ item, task, milestone }: { item: AppNotification; task: Task; milestone?: string }) {
  const asked = extractTaskCardContent(splitTaskNotes(task.notes).asked).bodyPreview.replace(/\*\*|`/g, '');
  const details = [['Agent', item.agent?.name], ['Project', item.project], ['Milestone', milestone], ['Time spent', task.timeSpentMinutes ? formatMinutes(task.timeSpentMinutes) : undefined]].filter(([, value]) => value);
  return (
    <aside className="people-context notifications-context" aria-label="About this task">
      <section>
        <h3>What you asked for</h3>
        <p>{asked.length > MAX_ASKED ? `${asked.slice(0, MAX_ASKED).replace(/\s+\S*$/, '')}…` : asked || 'The task has no description.'}</p>
      </section>
      <dl>{details.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    </aside>
  );
}

/* What an agent did, or why it stopped. */

function WorkPanel({ item, statusColumns, onMoveTask, onAddComment, onOpenTask, onDone }: { item: AppNotification; onDone: () => void } & Pick<NotificationsViewProps, 'statusColumns' | 'onMoveTask' | 'onAddComment' | 'onOpenTask'>) {
  const { openSession, requestTask } = useAgentSessionSupervisor();
  const { task, session, agentName: agent, kind } = item;
  const [note, setNote] = useDraft(`review:${item.id}`);
  const [busy, setBusy] = useState(false);
  const { handover } = splitTaskNotes(task?.notes);
  const message = session?.binding.latestSummaryIsMessage ? session.binding.latestSummary : undefined;
  const result = message || handover;
  const checks = extractTaskCardContent(task?.notes).checklistItems;

  const accept = () => {
    if (!task) return;
    const before = task.status;
    onMoveTask(task.id, statusForStage(statusColumns, 'complete'));
    toast.success('Accepted', { description: `“${task.title}” is done.`, action: { label: 'Undo', onClick: () => onMoveTask(task.id, before) } });
    onDone();
  };

  const askForChanges = async () => {
    const text = note.trim();
    if (!task || !text || busy) return;
    setBusy(true);
    // The note stays on the task, whatever happens to the session.
    onAddComment(task.id, text);
    onMoveTask(task.id, statusForStage(statusColumns, 'in-progress'));
    setNote('');
    const open = { label: 'Open task', onClick: () => onOpenTask(task) };
    const sessions = window.electron?.agentRuntime?.sessions;
    const isLive = session?.binding.state === 'ready' && session.binding.capabilities?.some(item => item.id === 'prompt' && item.support === 'supported');
    const sent = isLive ? await sessions?.prompt?.({ bindingId: session!.binding.id, text: `I checked your work on “${task.title}” and moved the task back to In progress. Please change this:\n\n${text}` }).catch(() => undefined) : undefined;
    setBusy(false);
    if (sent?.ok) toast.success(`Sent to ${agent}`, { description: `${agent} is working on your changes.` });
    else if (sent?.error === 'ACP_EXECUTION_ALREADY_ACTIVE') toast(`Your note is saved on the task`, { description: `Another agent is working now. Start ${agent} again when it’s done.`, action: open });
    // The first session is over, so the work starts again in a new one, which gets the note too.
    else if (session) requestTask(task, { repositoryFolder: session.binding.workspacePath });
    else toast(`Your note is saved on the task`, { description: `${agent} works in another app. Tell it there to continue.`, action: open });
    onDone();
  };

  const attention = session?.attention;
  return (
    <>
      <div className="notifications-content">
        {kind === 'problem' && attention && <section><h3>What happened</h3><p>{attention.description}</p></section>}
        {(result || kind === 'review' || kind === 'earlier') && (
          <section>
            <h3>{kind === 'problem' || kind === 'working' ? `The last thing ${agent} said` : `What ${agent} did`}</h3>
            {result ? <MarkdownContent content={result} images={false} /> : <p>{agent} didn’t leave a message. Open the task to see the result.</p>}
          </section>
        )}
        {kind === 'review' && checks.length > 0 && (
          <section>
            <h3>Checklist <span>{checks.filter(check => check.checked).length} of {checks.length}</span></h3>
            <ul className="notifications-checks">
              {[...checks].sort((left, right) => Number(left.checked) - Number(right.checked)).slice(0, MAX_CHECKS).map((check, index) => (
                <li key={index} data-done={check.checked || undefined}>
                  {check.checked ? <CircleCheck aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
                  <span><span className="sr-only">{check.checked ? 'Done: ' : 'Not done: '}</span>{check.text.replace(/\*\*|`/g, '')}</span>
                </li>
              ))}
            </ul>
            {checks.length > MAX_CHECKS && <p className="notifications-quiet">{checks.length - MAX_CHECKS} more in the task.</p>}
          </section>
        )}
        {kind === 'working' && !result && <section><p>You’ll see it here if {agent} has a question or finishes.</p></section>}
      </div>
      {kind === 'review' && task && (
        <div className="notifications-answer">
          <Textarea value={note} aria-label={`What should ${agent} change?`} placeholder="What should change? Only needed if you ask for changes." onChange={event => setNote(event.target.value)} />
          <div>
            <Button type="button" variant="tertiary" disabled={!note.trim() || busy} onClick={() => void askForChanges()}>Ask for changes</Button>
            <Button type="button" variant="confirm" disabled={busy} onClick={accept}>Accept</Button>
          </div>
        </div>
      )}
      {(kind === 'problem' || kind === 'working') && task && session && (
        <div className="notifications-answer"><div>
          <Button type="button" variant={kind === 'problem' ? 'primary' : 'tertiary'} onClick={() => openSession(session.binding)}>{kind === 'problem' ? 'Open session to continue' : 'Follow the session'}</Button>
        </div></div>
      )}
    </>
  );
}

/* A question or a permission. The agent waits until it is answered. */

const valueOf = (field: RuntimePermissionField, values: Record<string, unknown>) => values[field.name] ?? field.defaultValue ?? (field.type === 'boolean' ? false : '');
const isNumeric = (field: RuntimePermissionField) => field.type === 'number' || field.type === 'integer';
const isMissing = (field: RuntimePermissionField, values: Record<string, unknown>) => {
  const value = valueOf(field, values);
  if (isNumeric(field)) return value === '' ? field.required : !Number.isFinite(Number(value));
  return field.required && field.type !== 'boolean' && String(value).trim() === '';
};

function RequestPanel({ item, session, onDone }: { item: AppNotification; session: SessionDockItem; onDone: () => void }) {
  const { binding, pendingRequest } = session;
  const [requests, setRequests] = useState<RuntimePermissionRequest[] | null>(null);
  const read = useCallback(async () => {
    const found = await window.electron?.agentRuntime?.sessions?.requests?.(binding.id).catch(() => []);
    return (found ?? []) as RuntimePermissionRequest[];
  }, [binding.id]);
  useEffect(() => {
    let isCurrent = true;
    void read().then(found => { if (isCurrent) setRequests(found); });
    return () => { isCurrent = false; };
  }, [pendingRequest?.requestId, read]);
  const request = requests?.[0];
  if (!request) return <div className="notifications-content"><p role="status">{requests ? `${item.agentName} has your answer.` : 'Getting the question…'}</p></div>;
  return (
    <RequestForm
      key={String(request.requestId)}
      item={item}
      session={session}
      request={request}
      waiting={requests.length}
      onAnswered={async () => { const left = (await read()).filter(other => other.requestId !== request.requestId); setRequests(left); if (left.length === 0) onDone(); }}
    />
  );
}

function RequestForm({ item: { agentName: agent, id }, session: { binding }, request, waiting, onAnswered }: { item: AppNotification; session: SessionDockItem; request: RuntimePermissionRequest; waiting: number; onAnswered: () => Promise<void> }) {
  const isQuestion = request.fields.length > 0;
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [note, setNote] = useDraft(`deny:${id}`);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const rows = useSessionPeek(binding.id)?.rows ?? [];
  const action = isQuestion ? undefined : rows.findLast(row => row.kind === 'action' && row.state === 'running');
  const canSteer = Boolean(binding.capabilities?.some(item => item.id === 'steer' && item.support === 'supported'));
  const missing = request.fields.some(field => isMissing(field, values));

  const respond = async (answer: 'accept' | 'decline', optionId?: string) => {
    // Both clicks of a fast double click see the same render, so the state alone lets a second answer through.
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const sessions = window.electron?.agentRuntime?.sessions;
      const content = Object.fromEntries(request.fields.map(field => { const value = valueOf(field, values); return [field.name, isNumeric(field) && value !== '' ? Number(value) : value]; }));
      const result = await sessions?.respond?.({ bindingId: binding.id, requestId: request.requestId, result: buildPermissionResponse(request, answer, content, optionId) });
      if (!result?.ok) throw new Error(result?.message || 'Your answer didn’t reach the agent. Try again.');
      if (result.storageFailure) toast.warning('Your answer was sent, but Omvra couldn’t save it in the history.');
      if (answer === 'decline' && note.trim()) {
        const told = await sessions?.steer?.({ bindingId: binding.id, text: note.trim() }).catch(() => undefined);
        if (told?.ok) setNote('');
        else toast.warning(`${agent} knows you said no, but didn’t get your note`, { description: 'Send it from the session.' });
      }
      await onAnswered();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Your answer didn’t reach the agent. Try again.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  // The agent names its own choices. The safest way to say yes stands out.
  const order = (kind: string) => (kind.startsWith('reject') ? 0 : kind === 'allow_once' ? 2 : 1);
  const options = [...(request.options ?? [])].sort((left, right) => order(left.kind) - order(right.kind));
  const primary = options.findLast(option => option.kind.startsWith('allow'));
  const buttons: ReactNode = options.length > 0
    ? options.map(option => <Button key={option.optionId} type="button" variant={option === primary ? 'primary' : 'tertiary'} disabled={busy || (option.kind.startsWith('allow') && missing)} onClick={() => void respond(option.kind.startsWith('allow') ? 'accept' : 'decline', option.optionId)}>{option.name}</Button>)
    : <>
        <Button type="button" variant="tertiary" disabled={busy} onClick={() => void respond('decline')}>{isQuestion ? 'Don’t answer' : 'Deny'}</Button>
        <Button type="button" variant="primary" disabled={busy || missing} onClick={() => void respond('accept')}>{isQuestion ? 'Send answer' : 'Allow once'}</Button>
      </>;

  return (
    <>
      <div className="notifications-content">
        <section>
          <h3>{isQuestion ? request.message : `${agent} needs your permission`}{waiting > 1 && <span> 1 of {waiting}</span>}</h3>
          {!isQuestion && <p>{request.message}</p>}
        </section>
        {action?.kind === 'action' && (
          <div className="notifications-command">
            <code>{action.verb} {action.target}</code>
            {binding.workspacePath && <p>In the folder {binding.workspacePath}</p>}
          </div>
        )}
        {request.fields.map(field => <QuestionField key={field.name} field={field} isOnly={request.fields.length === 1} value={valueOf(field, values)} onChange={value => setValues(current => ({ ...current, [field.name]: value }))} />)}
        {error && <p role="alert" className="omvra-notice omvra-notice--sm omvra-tone-danger">{error}</p>}
      </div>
      <div className="notifications-answer">
        {!isQuestion && canSteer && <Textarea value={note} aria-label={`What should ${agent} do instead?`} placeholder={`If you deny it, you can tell ${agent} what to do instead.`} onChange={event => setNote(event.target.value)} />}
        <div>{buttons}</div>
      </div>
    </>
  );
}

function QuestionField({ field, isOnly, value, onChange }: { field: RuntimePermissionField; isOnly: boolean; value: unknown; onChange: (value: unknown) => void }) {
  const title = `${field.title}${field.required || isOnly ? '' : ' (optional)'}`;
  if (field.options?.length) return (
    <fieldset className="notifications-choices">
      <legend>{title}{field.description && <span>{field.description}</span>}</legend>
      {field.options.map(option => (
        <label key={String(option)} data-checked={value === option || undefined}>
          <input type="radio" className="omvra-radio" name={field.name} checked={value === option} onChange={() => onChange(option)} />
          {option === true ? 'Yes' : option === false ? 'No' : String(option)}
        </label>
      ))}
    </fieldset>
  );
  if (field.type === 'boolean') return <label className="notifications-check"><NativeCheckbox checked={Boolean(value)} onChange={event => onChange(event.target.checked)} /><span>{field.title}{field.description && <span>{field.description}</span>}</span></label>;
  return (
    <label className="notifications-field">
      <span>{title}{field.description && <span>{field.description}</span>}</span>
      {isNumeric(field) ? <Input type="number" value={String(value)} onChange={event => onChange(event.target.value)} /> : <Textarea value={String(value)} placeholder="Write your answer" onChange={event => onChange(event.target.value)} />}
    </label>
  );
}
