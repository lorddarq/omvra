import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, ChevronRight, Play, Plug } from 'lucide-react';
import { TaskCard } from '../TaskCard';
import { AgentInstructionFields } from '../AgentInstructionFields';
import { RuntimePermissionCard, type RuntimePermissionRequest } from '../RuntimePermissionCard';
import { ExecutionNotice } from '../ExecutionNotice';
import { AgentIcon } from '../icons/AgentIcon';
import { UserIcon } from '../icons/UserIcon';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Switch } from '../ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { taskEditSelectClassName } from '../taskFormStyles';
import { CopyField } from '../settings/CopyField';
import { swimlanes } from '../../constants/swimlanes';
import { getAttentionState } from '../../utils/attention';
import { getStatusVisual } from '../../utils/statusVisual';
import { getReadableOutlineColorFor } from '../../utils/contrast';
import { appear, lerp, prog, StoryCursor, StoryPulse, StoryTrace, typed, useStoryClock } from './story';
import './onboarding-scenes.css';

/* One task and one agent profile carry through every scene. */
const TASK = {
  title: 'Prepare launch brief',
  notes: 'Outline positioning, pricing and the open launch risks.',
  project: 'Product launch',
  priority: 'moderate' as const,
};
const AGENT = { name: 'Launch Planner', role: 'Product planner' };
const STATUS = Object.fromEntries(swimlanes.map(lane => [lane.id, lane]));
const noop = () => {};

export interface SceneProps { playKey: number; freezeAt?: number | null }

/** Kanban column with the live column classes (DroppableColumn without drag and drop). */
export function Column({ status, count, children, style, className = '' }: { status: keyof typeof STATUS; count: number; children?: ReactNode; style?: CSSProperties; className?: string }) {
  const lane = STATUS[status];
  return (
    <div className={`kanban-column-shell omvra-scene-column ${className}`} style={{ '--kanban-column-accent': lane.color, ...style } as CSSProperties}>
      <div className="kanban-column-header-ui">
        <div className="kanban-column-accent" aria-hidden="true" />
        <div className="min-w-0 flex-1 pl-1.5">
          <div className="kanban-column-title-row">
            <span className="kanban-column-title-text">{lane.title}</span>
            <span className="kanban-column-count-pill">{count}</span>
          </div>
        </div>
        <span className="omvra-button omvra-button--link">Edit</span>
      </div>
      <div className="kanban-column-task-list omvra-scene-task-list">
        <div className="omvra-button omvra-button--create w-full"><span>Add Task</span></div>
        {children}
      </div>
    </div>
  );
}

const ghost = (title: string) => ({ title, notes: 'Short notes for context.', project: TASK.project, priority: 'normal' as const });

/** Measures elements inside a stage, relative to the stage. */
function useOffsets(ref: React.RefObject<HTMLDivElement | null>, selectors: string[], deps: unknown[]) {
  const [rects, setRects] = useState<Record<string, DOMRect | null>>({});
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const measure = () => {
      const base = root.getBoundingClientRect();
      const scale = base.width / root.offsetWidth || 1;
      const next: Record<string, DOMRect | null> = {};
      for (const selector of selectors) {
        const el = root.querySelector(selector);
        if (!el) { next[selector] = null; continue; }
        const r = el.getBoundingClientRect();
        next[selector] = new DOMRect((r.left - base.left) / scale, (r.top - base.top) / scale, r.width / scale, r.height / scale);
      }
      setRects(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return rects;
}

/** Orthogonal trace with small radii from (x1,y1) to (x2,y2) through channel x. */
export function route(x1: number, y1: number, x2: number, y2: number, channel = (x1 + x2) / 2) {
  const r = Math.min(6, Math.abs(y2 - y1) / 2);
  if (r < 1) return `M${x1} ${y1}H${x2}`;
  const dir = y2 > y1 ? 1 : -1;
  return `M${x1} ${y1}H${channel - r}Q${channel} ${y1} ${channel} ${y1 + r * dir}V${y2 - r * dir}Q${channel} ${y2} ${channel + r} ${y2}H${x2}`;
}

/* ───────────── 0 · Welcome: one task crosses the board (two columns in view, camera follows) ───────────── */

const COL_W = 280;
const COL_STEP = 296;

export function WelcomeBoardScene({ playKey, freezeAt }: SceneProps) {
  const t = useStoryClock(playKey, 5400, freezeAt);
  // Open → In Progress → Under Review → Done, one column per move.
  const col = prog(t, 700, 1400) + prog(t, 2700, 3400) + prog(t, 3900, 4600);
  // Camera keeps the card and the next column in view.
  const cam = -COL_STEP * (prog(t, 2800, 3600) + prog(t, 4000, 4800));
  const working = t >= 1400 && t < 2700;
  const ghosts = [['Collect beta feedback'], ['Draft pricing FAQ'], ['Update press kit'], ['Record demo video', 'Book launch date']];
  const statuses = ['open', 'in-progress', 'under-review', 'done'] as const;
  const slot = 211;
  return (
    <div className="omvra-scene-stage omvra-scene-board" aria-hidden="true">
      <div className="omvra-scene-board-track" style={{ transform: `translateX(${cam}px)` }}>
        {statuses.map((status, i) => {
          const distance = Math.abs(col - i);
          const occupied = Math.max(0, 1 - distance);
          // Columns step back as the card leaves them, so the one that holds it leads.
          const opacity = distance < 1 ? 1 - 0.28 * distance : Math.max(0.5, 0.94 - 0.22 * distance);
          return (
            <Column key={status} status={status} count={ghosts[i].length + (occupied > 0.5 ? 1 : 0)} style={{ left: i * COL_STEP, width: COL_W, opacity }}>
              <div style={{ transform: `translateY(${occupied * slot}px)` }} className="flex flex-col gap-2 opacity-60">
                {ghosts[i].map(title => <TaskCard key={title} {...ghost(title)} />)}
              </div>
            </Column>
          );
        })}
        <div className={`omvra-scene-moving-card ${working ? 'is-working' : ''}`} style={{ transform: `translateX(${col * COL_STEP}px)`, width: COL_W - 20 }}>
          <TaskCard {...TASK} orchestratorName={AGENT.name} />
        </div>
      </div>
    </div>
  );
}


const DAY = 37;
/** Timeline task bar with the live DraggableTimelineTask classes and status colours. */
function TimelineBar({ status, title, priority, left, width, top, reveal = 1, quiet = false }: { status: string; title: string; priority: keyof typeof PRIORITY_DOT; left: number; width: number; top: number; reveal?: number; quiet?: boolean }) {
  const visual = getStatusVisual(swimlanes, status);
  return (
    <div className={`timeline-task-bar absolute flex h-8 items-center gap-2 rounded-md px-3 text-xs font-medium ${visual.textClassName} ${quiet ? 'opacity-45' : ''}`}
      style={{ left: 14 + left, top, width: width - 6, ...visual.backgroundStyle, clipPath: `inset(0 ${(1 - reveal) * 100}% 0 0 round 6px)` }}>
      <span className={`timeline-task-priority h-3 w-3 shrink-0 rounded-xl ${PRIORITY_DOT[priority]}`} style={{ boxShadow: `0 0 0 2px ${getReadableOutlineColorFor(visual.color)}` }} />
      <span className="flex-1 truncate text-left">{title}</span>
    </div>
  );
}
const PRIORITY_DOT = { urgent: 'bg-red-500/90', moderate: 'bg-orange-500/90', normal: 'bg-blue-500/90', low: 'bg-green-500/90' } as const;

/* ───────────── 1 · Make a task: one dialog becomes a card and a timeline bar ───────────── */

export function MakeTaskScene({ playKey, freezeAt }: SceneProps) {
  const t = useStoryClock(playKey, 4800, freezeAt);
  const dialogOut = prog(t, 2600, 2900);
  const context = lerp(0.35, 1, prog(t, 2700, 3200));
  const card = prog(t, 2900, 3300, 'out');
  const bar = prog(t, 3100, 3700);
  const days = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
  return (
    <div className="omvra-scene-stage" aria-hidden="true">
      <div className="absolute inset-0" style={{ opacity: context }}>
        <Column status="open" count={card > 0.5 ? 2 : 1} style={{ left: 0, top: 0, width: 250, height: 330 }}>
          <div className={`omvra-scene-focus rounded-xl ${card ? '' : 'invisible'}`} style={{ opacity: card, transform: `translateY(${(1 - card) * -8}px)` }}>
            <TaskCard {...TASK} />
          </div>
          <div className="opacity-60" style={{ transform: `translateY(${(1 - card) * -188}px)` }}><TaskCard {...ghost('Collect beta feedback')} /></div>
        </Column>
        <div className="omvra-scene-surface omvra-scene-timeline absolute" style={{ left: 266, top: 0, width: 394, height: 330 }}>
          <div className="flex items-center justify-between border-b border-black/[0.06] px-4 py-3">
            <span className="text-sm font-semibold text-[#3d3d42]">January</span>
            <span className="text-xs text-[#71717a]">Timeline</span>
          </div>
          <div className="omvra-scene-days">
            {days.map(day => <span key={day} className={day === 12 ? 'is-today' : ''}>{day}</span>)}
          </div>
          <div className="omvra-scene-grid" aria-hidden="true">{days.map(day => <span key={day} />)}</div>
          {[0, 1, 2].map(row => <div key={row} className="absolute inset-x-0 border-t border-black/[0.05]" style={{ top: 92 + row * 76 }} />)}
          <TimelineBar status="in-progress" title="Draft pricing FAQ" priority="normal" left={DAY * 0} width={DAY * 4} top={114} quiet />
          <TimelineBar status="open" title={TASK.title} priority={TASK.priority} left={DAY * 2} width={DAY * 5} top={190} reveal={bar} />
          <TimelineBar status="under-review" title="Update press kit" priority="low" left={DAY * 5} width={DAY * 4} top={266} quiet />
        </div>
      </div>
      {dialogOut < 1 && (
        <div className="omvra-scene-dialog absolute" style={{ left: 170, top: 28, width: 320, opacity: 1 - dialogOut, transform: `scale(${1 - dialogOut * 0.04})` }}>
          <div className="text-base font-semibold text-[#27272a]">New task</div>
          <div className="mt-4 space-y-1"><Label>Task name</Label><Input readOnly value={typed(TASK.title, t, 300, 1300)} /></div>
          <div className="mt-3 grid grid-cols-[1.2fr_1fr] gap-2">
            <div className="space-y-1"><Label>Project</Label><div className={`${taskEditSelectClassName} flex items-center gap-2`}>{t >= 1500 ? <><span className="size-2 rounded-full bg-amber-500" />{TASK.project}</> : <span className="text-[#b5b5ba]">Select</span>}</div></div>
            <div className="space-y-1"><Label>Dates</Label><div className={`${taskEditSelectClassName} flex items-center`}>{t >= 1800 ? 'Jan 12 – 16' : <span className="text-[#b5b5ba]">Pick dates</span>}</div></div>
          </div>
          <div className="mt-6 flex justify-end gap-2"><Button variant="outline" size="sm">Cancel</Button><Button size="sm" className={t > 2380 && t < 2520 ? 'scale-[0.97]' : ''}>Create</Button></div>
        </div>
      )}
      <StoryCursor t={t} keys={[[1900, 520, 260], [2400, 452, 236, true], [2600, 452, 236]]} />
    </div>
  );
}

/* ───────────── 2 · Agent profile: the live editor, and what an agent receives ───────────── */

export function AgentProfileScene({ playKey, freezeAt }: SceneProps) {
  const t = useStoryClock(playKey, 5200, freezeAt);
  const ref = useRef<HTMLDivElement>(null);
  // The form scrolls while the last field is filled, so the top fades out under the mask.
  const SCROLL = 118;
  const SCALE = 0.8;
  const scroll = prog(t, 3500, 3950) * SCROLL;
  const [fields, setFields] = useState<Record<string, { x: number; y: number }>>({});
  useLayoutEffect(() => {
    const root = ref.current?.querySelector<HTMLElement>('.omvra-scene-form');
    if (!root) return;
    const next: Record<string, { x: number; y: number }> = {};
    for (const id of ['ob-name', 'ob-behaviour', 'ob-operational']) {
      let el = root.querySelector<HTMLElement>(`#${id}`);
      let x = 0, y = 0;
      while (el && el !== root) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent as HTMLElement | null; }
      next[id] = { x, y };
    }
    setFields(next);
  }, []);
  const formTop = 52; // panel padding + heading, unscaled
  const at = (id: string) => fields[id] && { x: 150 + (20 + fields[id].x) * SCALE, y: (formTop + fields[id].y - scroll) * SCALE };
  const lit = t >= 4700;
  const callouts: Array<[string, string]> = [['ob-name', 'who it is'], ['ob-behaviour', 'how it acts'], ['ob-operational', 'how it works']];
  const visible = (y: number) => prog(y, 4, 30, 'linear');
  return (
    <div ref={ref} className="omvra-scene-stage" aria-hidden="true">
      <svg className="omvra-scene-traces is-dashed" viewBox="0 0 660 330">
        {callouts.map(([id]) => { const p = at(id); return p && <path key={id} className={lit ? 'is-on' : ''} style={{ opacity: visible(p.y) }} d={`M128 ${p.y + 12}H${p.x - 4}`} />; })}
      </svg>
      {callouts.map(([id, text]) => { const p = at(id); return p && (
        <div key={id} className={`omvra-scene-callout ${lit ? 'is-on' : ''}`} style={{ top: p.y + 4, opacity: visible(p.y) }}>{text}</div>
      ); })}
      <div className="omvra-scene-surface absolute origin-top-left" style={{ left: 150, top: 0, width: 600, height: 412, transform: `scale(${SCALE})` }}>
        <div className="omvra-scene-scroll" style={{ '--fade-top': `${prog(scroll, 0, 40, 'linear') * 18}%` } as CSSProperties}>
          <div style={{ transform: `translateY(${-scroll}px)`, padding: '16px 20px' }}>
            <h3 className="mb-3 text-base font-medium text-[#5f6068]">Edit profile</h3>
            <div className="omvra-scene-form relative space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Name</Label><Input id="ob-name" readOnly value={typed(AGENT.name, t, 200, 900)} /></div>
                <div className="space-y-1.5"><Label>Role</Label><Input readOnly value={typed(AGENT.role, t, 1000, 1600)} /></div>
              </div>
              <AgentInstructionFields
                behaviorInputId="ob-behaviour"
                operationalInputId="ob-operational"
                behaviorInstructions={typed('Find open questions before you write anything. Ask when something is unclear.', t, 2500, 3400)}
                operationalInstructions={typed('Read the task first. List the decisions we still need, then write the brief.', t, 3900, 4700)}
                onBehaviorChange={noop}
                onOperationalChange={noop}
              />
            </div>
          </div>
        </div>
      </div>
      {at('ob-behaviour') && <StoryCursor t={t} keys={[[1700, 520, 260], [2200, at('ob-behaviour')!.x + 150, at('ob-behaviour')!.y + 40, true], [2400, at('ob-behaviour')!.x + 150, at('ob-behaviour')!.y + 40]]} />}
    </div>
  );
}

/* ───────────── 3 · Assign: the assignee links the task to the profile ───────────── */

const PEOPLE = [
  { id: 'you', name: 'You', kind: 'human' as const },
  { id: 'lp', name: AGENT.name, kind: 'agentic' as const },
  { id: 'cr', name: 'Code Reviewer', kind: 'agentic' as const },
];

export function AssignScene({ playKey, freezeAt }: SceneProps) {
  const t = useStoryClock(playKey, 4400, freezeAt);
  const open = t >= 900 && t < 1800;
  const hover = t >= 1250 && t < 1800;
  const assigned = t >= 1700;
  return (
    <div className="omvra-scene-stage" aria-hidden="true">
      <Column status="open" count={2} style={{ left: 20, top: 0, width: 260, height: 330 }}>
        <div className={`rounded-xl ${assigned ? 'omvra-scene-focus' : ''}`}><TaskCard {...TASK} orchestratorName={assigned ? AGENT.name : undefined} /></div>
        <div className="opacity-50"><TaskCard {...ghost('Draft pricing FAQ')} /></div>
      </Column>
      <div className="omvra-scene-surface absolute space-y-3" style={{ left: 310, top: 26, width: 330, padding: 18 }}>
        <div className="text-sm font-semibold text-[#27272a]">{TASK.title}</div>
        <div className="flex items-center justify-between gap-3"><span className="text-xs font-medium leading-5 text-[#71717a]">Status</span><span className="omvra-summary-pill">Open</span></div>
        <div className="space-y-1">
          <Label>Assignee</Label>
          <Select value={assigned ? 'lp' : 'unassigned'}>
            <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {PEOPLE.map(person => { const Icon = person.kind === 'agentic' ? AgentIcon : UserIcon; return <SelectItem key={person.id} value={person.id}><Icon className="size-4 text-[#8a8a91]" aria-hidden="true" />{person.name}</SelectItem>; })}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1"><Label>Contributors</Label><div className={`${taskEditSelectClassName} flex items-center gap-2 text-[#a1a1aa]`}><AgentIcon className="size-4 text-[#8a8a91]" />{assigned ? 'None' : 'Assign an agent first'}</div></div>
        {open && (
          <div className="omvra-scene-listbox" style={{ top: 132 }}>
            <div className="omvra-scene-option">Unassigned</div>
            {PEOPLE.map(person => { const Icon = person.kind === 'agentic' ? AgentIcon : UserIcon; return (
              <div key={person.id} className={`omvra-scene-option ${person.id === 'lp' && hover ? 'is-active' : ''}`}><Icon className="size-4 text-[#8a8a91]" />{person.name}{person.id === 'lp' && hover && <Check className="ml-auto size-4" />}</div>
            ); })}
          </div>
        )}
      </div>
      <StoryCursor t={t} keys={[[300, 600, 300], [800, 500, 122, true], [1250, 420, 238], [1600, 420, 238, true], [1800, 420, 238]]} />
    </div>
  );
}

/* ───────────── 4 · Connect over MCP: copy the connection into your client ───────────── */

const CLIENTS = [
  { id: 'code', name: 'Claude Code', via: 'One command' },
  { id: 'desktop', name: 'Claude Desktop', via: 'Local connection' },
  { id: 'chatgpt', name: 'ChatGPT desktop', via: 'Public URL + tunnel' },
];

export function ConnectMcpScene({ playKey, freezeAt }: SceneProps) {
  const t = useStoryClock(playKey, 4400, freezeAt);
  const ref = useRef<HTMLDivElement>(null);
  const pos = useOffsets(ref, ['#ob-mcp-local', '#ob-mcp-url', '#ob-client-desktop', '#ob-client-code', '#ob-client-chatgpt'], []);
  const local = pos['#ob-mcp-local'];
  const url = pos['#ob-mcp-url'];
  const tile = (id: string) => pos[`#ob-client-${id}`];
  const panelRight = 372;
  const path = (from: DOMRect | null | undefined, to: DOMRect | null | undefined, channel: number) => from && to ? route(panelRight, from.y + from.height / 2, to.x, to.y + to.height / 2, channel) : '';
  const toCode = path(local, tile('code'), 398);
  const connected = t >= 1650;
  return (
    <div ref={ref} className="omvra-scene-stage" aria-hidden="true">
      <svg className="omvra-scene-traces" viewBox="0 0 660 330">
        <StoryTrace t={t} d={path(local, tile('desktop'), 398)} />
        <StoryTrace t={t} d={path(url, tile('chatgpt'), 410)} />
        <StoryTrace t={t} d={toCode} onAt={1100} />
      </svg>
      <StoryPulse t={t} d={toCode} a={1100} b={1650} />
      <div className="omvra-scene-surface omvra-scene-mcp absolute space-y-5" style={{ left: 0, top: 0, width: panelRight, padding: '16px 18px' }}>
        <div className="flex items-center justify-between gap-4"><div className="omvra-label">Let apps connect</div><Switch checked onCheckedChange={noop} /></div>
        <SceneCopyField id="ob-mcp-local" label="Connect Claude Code" description="Run this once in Terminal, then start a new session." value="claude mcp add --scope user --transport http omvra http://127.0.0.1:3456/mcp" />
        <SceneCopyField id="ob-mcp-url" label="Public URL" description="For apps that ask for an address." value="http://127.0.0.1:3456/mcp" />
      </div>
      {CLIENTS.map((client, i) => {
        const active = client.id === 'code';
        return (
          <div key={client.id} id={`ob-client-${client.id}`} className={`omvra-scene-client ${active && connected ? 'is-on' : ''} ${active ? '' : 'is-quiet'}`} style={{ top: 18 + i * 104 }}>
            <span className="omvra-scene-client-icon"><Plug className="size-4" /></span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#3d3d42]">{client.name}</div>
              {active && connected
                ? <div className="text-xs font-medium text-[var(--omvra-color-action-primary)]" style={appear(t, 1650)}>Connected</div>
                : <div className="text-xs text-[#8a8a91]">{client.via}</div>}
            </div>
          </div>
        );
      })}
      <StoryCursor t={t} keys={[[200, 300, 330], [800, local ? local.x + local.width - 22 : 330, local ? local.y + local.height / 2 - 2 : 130, true], [1000, local ? local.x + local.width - 22 : 330, local ? local.y + local.height / 2 - 2 : 130]]} />
    </div>
  );
}

/* ───────────── 5 · The agent works as the profile (Claude Desktop, ChatGPT or Claude Code) ───────────── */

export type AgentClient = 'claude-desktop' | 'chatgpt' | 'claude-code';
const CLIENTS_ORDER: AgentClient[] = ['claude-desktop', 'chatgpt', 'claude-code'];
const CLIENT_LABEL: Record<AgentClient, { tab: string; app: string; via: string }> = {
  'claude-desktop': { tab: 'Claude Desktop', app: 'Claude', via: 'Local connection' },
  chatgpt: { tab: 'ChatGPT', app: 'ChatGPT', via: 'Public URL' },
  'claude-code': { tab: 'Claude Code', app: 'Claude Code — ~/launch-site', via: 'Local connection' },
};
// Row positions shared by every client so the traces land on the right lines.
const Y_CALL1 = 132;
const Y_CALL2 = 246;
const WIN = { x: 0, y: 44, w: 384, h: 286 };
const CARD_X = 424;

function ToolCall({ name, style, terminal }: { name: string; style: CSSProperties; terminal: boolean }) {
  return terminal
    ? <div className="omvra-scene-term-call" style={style}><span className="text-[var(--omvra-color-action-primary)]">●</span> Omvra · {name}</div>
    : <div className="omvra-scene-tool" style={style}><Plug className="size-3.5" /> <span>Omvra · {name}</span><ChevronRight className="ml-auto size-3.5 text-[#a1a1aa]" /></div>;
}

function ResultRows({ rows, t, at, terminal }: { rows: Array<[string, string]>; t: number; at: number; terminal: boolean }) {
  return (
    <div className={terminal ? 'omvra-scene-term-result' : 'omvra-scene-tool-result'}>
      {rows.map(([k, v], i) => <div key={k} style={appear(t, at + i * 150)}><span className="omvra-scene-k">{k}</span>{v}</div>)}
    </div>
  );
}

export function AgentWorksScene({ playKey, freezeAt, client, onClientChange }: SceneProps & { client: AgentClient; onClientChange: (client: AgentClient) => void }) {
  const t = useStoryClock(playKey, 5600, freezeAt);
  const terminal = client === 'claude-code';
  const d1 = route(WIN.x + WIN.w, Y_CALL1, CARD_X, 150, 404);
  const d2 = route(WIN.x + WIN.w, Y_CALL2, CARD_X, 226, 404);
  const moved = t >= 3700;
  return (
    <div className="omvra-scene-stage" aria-hidden="true">
      <div className="absolute left-0 top-0 flex items-center gap-3" style={{ pointerEvents: 'auto' }}>
        <div className="view-toggle omvra-scene-apps" data-active-index={CLIENTS_ORDER.indexOf(client)} style={{ gridTemplateColumns: 'repeat(3, minmax(max-content, 1fr))' }} role="tablist" aria-label="AI app">
          <span className="view-toggle-indicator" aria-hidden="true" style={{ width: 'calc((100% - 6px - 0.5rem) / 3)' }} />
          {CLIENTS_ORDER.map(value => (
            <button key={value} data-app={value} type="button" role="tab" aria-selected={client === value} className={`view-toggle-button px-3 text-xs ${client === value ? 'active' : ''}`} onClick={() => onClientChange(value)}>{CLIENT_LABEL[value].tab}</button>
          ))}
        </div>
        <span className="text-xs text-[#8a8a91]">via {CLIENT_LABEL[client].via}</span>
      </div>
      <svg className="omvra-scene-traces" viewBox="0 0 660 330">
        <StoryTrace t={t} d={d1} onAt={1000} />
        <StoryTrace t={t} d={d2} onAt={3100} />
      </svg>
      <StoryPulse t={t} d={d1} a={1000} b={1500} />
      <StoryPulse t={t} d={d1} a={1650} b={2150} reverse />
      <StoryPulse t={t} d={d2} a={3100} b={3600} />
      <div data-app={client} className={`omvra-scene-surface omvra-scene-window ${terminal ? 'is-terminal' : ''} absolute`} style={{ left: WIN.x, top: WIN.y, width: WIN.w, height: WIN.h }}>
        <div className="omvra-scene-titlebar"><span /><span /><span /><b>{CLIENT_LABEL[client].app}</b></div>
        {terminal ? (
          <div className="omvra-scene-term" style={{ top: 44 }}><span className="text-[#a1a1aa]">&gt;</span> {typed('Pick up “Prepare launch brief” in Omvra', t, 150, 800)}</div>
        ) : (
          <div className="omvra-scene-bubble" style={{ top: 40, ...appear(t, 150) }}>Pick up “Prepare launch brief” in Omvra</div>
        )}
        <ToolCall terminal={terminal} name="Read the task" style={{ top: Y_CALL1 - WIN.y - 12, ...appear(t, 900) }} />
        <div className="absolute inset-x-3" style={{ top: Y_CALL1 - WIN.y + 14 }}>
          <ResultRows terminal={terminal} t={t} at={2150} rows={[['agent', AGENT.name], ['role', AGENT.role], ['skill', 'planning']]} />
        </div>
        <ToolCall terminal={terminal} name="Move the task to In Progress" style={{ top: Y_CALL2 - WIN.y - 12, ...appear(t, 2900) }} />
        <div className={terminal ? 'omvra-scene-term-line' : 'omvra-scene-reply'} style={{ top: Y_CALL2 - WIN.y + 18, ...appear(t, 4000) }}>
          Working as Launch Planner. Listing the open decisions first.
        </div>
      </div>
      <Column status={moved ? 'in-progress' : 'open'} count={1} className="omvra-scene-column-swap" style={{ left: CARD_X, top: 44, width: 236, height: 286 }}>
        <div className={`rounded-xl ${t >= 1500 ? 'omvra-scene-focus' : ''}`}><TaskCard {...TASK} orchestratorName={AGENT.name} /></div>
      </Column>
    </div>
  );
}

/* ───────────── 6 · Or start work from Omvra: checks, then asks ───────────── */

const PERMISSION: RuntimePermissionRequest = {
  bindingId: 'preview', requestId: 1, method: 'session/request_permission', responseKind: 'acp-permission', serverName: 'claude', mode: 'default',
  message: 'Edit docs/launch-brief.md', fields: [],
  options: [{ optionId: 'reject', name: 'Deny', kind: 'reject_once' }, { optionId: 'allow', name: 'Allow', kind: 'allow_once' }],
};

export function StartWorkScene({ playKey, freezeAt }: SceneProps) {
  const t = useStoryClock(playKey, 5200, freezeAt);
  const sheet = prog(t, 1000, 1500, 'out');
  const checks: Array<[string, string, boolean]> = [['Assignee', AGENT.name, false], ['Folder', '~/launch-site', true], ['Model', 'claude-opus-5-5', true]];
  const working = t >= 2600;
  return (
    <div className="omvra-scene-stage" aria-hidden="true">
      <Column status="open" count={1} style={{ left: 0, top: 0, width: 260, height: 330 }}>
        <TaskCard {...TASK} orchestratorName={AGENT.name} />
        <Button size="sm" className={`self-start ${t > 850 && t < 1000 ? 'scale-[0.97]' : ''}`}><Play className="size-3.5" />Start work</Button>
      </Column>
      <div className="absolute rounded-xl bg-white/50" style={{ left: 0, top: 0, width: 260, height: 330, opacity: sheet }} />
      <div className="omvra-scene-surface absolute flex flex-col gap-3" style={{ left: 290, top: 0, width: 370, height: 330, padding: 16, transform: `translateX(${(1 - sheet) * 400}px)` }}>
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-black/[0.04] text-[#52525b]"><AgentIcon className="size-4" /></span>
          <div><div className="text-sm font-semibold text-[#27272a]">{AGENT.name}</div><div className="text-xs text-[#71717a]">Claude Code</div></div>
          <span className={`ml-auto text-xs font-medium ${working ? 'text-[var(--omvra-color-action-primary)]' : 'text-[#71717a]'}`}>{working ? 'Working' : 'Starting'}</span>
        </div>
        <div className="space-y-1.5 rounded-lg border border-black/[0.06] bg-[var(--omvra-color-surface-subtle)] p-3">
          {checks.map(([label, value, mono], i) => (
            <div key={label} className="flex items-center gap-2 text-xs" style={appear(t, 1600 + i * 300)}>
              <Check className="size-3.5 text-[var(--omvra-color-feedback-positive)]" />
              <span className="w-24 text-[#71717a]">{label}</span>
              <span className={`text-[#3d3d42] ${mono ? 'font-mono text-[11.5px]' : 'font-medium'}`}>{value}</span>
            </div>
          ))}
        </div>
        <div className="mt-auto" style={appear(t, 3200, 400)}>
          <RuntimePermissionCard requests={[PERMISSION]} getValue={() => ''} isMissing={() => false} onValueChange={noop} onRespond={noop} />
        </div>
      </div>
      <StoryCursor t={t} hold keys={[[200, 160, 330], [850, 70, 246, true], [1000, 70, 246], [3700, 660, 340], [4300, 626, 308]]} />
    </div>
  );
}

/* ───────────── 7 · Review: finished work waits for a person ───────────── */

export function ReviewScene({ playKey, freezeAt }: SceneProps) {
  const t = useStoryClock(playKey, 4200, freezeAt);
  const arrive = prog(t, 200, 800, 'out');
  const review = getAttentionState('review');
  return (
    <div className="omvra-scene-stage" aria-hidden="true">
      <Column status="under-review" count={arrive > 0.5 ? 2 : 1} style={{ left: 0, top: 0, width: 260, height: 330 }}>
        <div className="omvra-scene-focus rounded-xl" style={{ opacity: arrive, transform: `translateX(${(1 - arrive) * -24}px)` }}><TaskCard {...TASK} orchestratorName={AGENT.name} /></div>
        <div className="opacity-50" style={{ transform: `translateY(${(1 - arrive) * -211}px)` }}><TaskCard {...ghost('Update press kit')} /></div>
      </Column>
      <div className="omvra-scene-surface absolute space-y-3" style={{ left: 284, top: 0, width: 376, height: 330, padding: 18 }}>
        <div className="text-sm font-semibold text-[#27272a]">{TASK.title}</div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-medium leading-5 text-[#71717a]">Status</span><span className="omvra-summary-pill">{arrive > 0.5 ? 'Under Review' : 'In Progress'}</span></div>
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-medium leading-5 text-[#71717a]">Assignee</span><span className="omvra-summary-pill"><AgentIcon className="size-3.5 text-[#71717a]" />{AGENT.name}</span></div>
        </div>
        <div style={appear(t, 900)}>
          <ExecutionNotice tone="warning" title={review.label} nextStep={review.nextStep}>{review.description}</ExecutionNotice>
        </div>
        <div className="space-y-1.5" style={appear(t, 1300)}>
          <div className="text-xs font-semibold text-[#52525b]">The agent’s last message</div>
          <p className="text-[13px] leading-5 text-[#52525b]">The brief is ready. Please look at the 3 open decisions, then choose the ones you agree with.</p>
        </div>
      </div>
    </div>
  );
}

function SceneCopyField({ id, label, description, value }: { id: string; label: string; description: string; value: string }) {
  return (
    <div className="space-y-3">
      <label htmlFor={id} className="omvra-label">{label}</label>
      <p className="text-xs leading-5 text-[var(--omvra-color-text-muted)]">{description}</p>
      <CopyField id={id} label={label} value={value} />
    </div>
  );
}
