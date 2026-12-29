import { ChevronRight, Plug } from 'lucide-react';
import type { CSSProperties } from 'react';
import { AnchoredPanelSection } from '../../../src/app/components/AnchoredPanel';
import { Column } from '../../../src/app/components/onboarding/OnboardingScenes';
import { appear, StoryCursor, StoryPulse, typed, useStoryClock } from '../../../src/app/components/onboarding/story';
import { TaskCheckboxIndicator } from '../../../src/app/components/TaskCheckboxControl';
import { TaskCard } from '../../../src/app/components/TaskCard';
import { TaskCommentsSection } from '../../../src/app/components/TaskCommentsSection';
import { Badge } from '../../../src/app/components/ui/badge';
import { Button } from '../../../src/app/components/ui/button';
import { AGENT, AgentPulse, CHECKS, noop, taskWith, type SceneProps, type SceneSpec } from './parts';

/* ───────────── Review: the brief, the result and your answer, all in one task window ───────────── */

const COMMENT = 'Please check line breaks too.';
const REVIEW = { result: 700, typing: 2100, typed: 3100, add: 3600 };

function ReviewScene({ playKey, freezeAt, narrow }: SceneProps) {
  const t = useStoryClock(playKey, 4600, freezeAt);
  const added = t >= REVIEW.add;
  const width = narrow ? 340 : 470;
  const height = narrow ? 624 : 612;
  const description = (
    <div className="space-y-1.5 rounded-xl border border-[#71717a]/10 bg-card p-4 text-[0.8125rem] leading-5 text-[var(--omvra-color-text-secondary)]">
      <p className="pb-1">Keep commas inside quoted fields.</p>
      {CHECKS.map(text => <div key={text} className="flex gap-2"><TaskCheckboxIndicator checked /><span>{text}</span></div>)}
    </div>
  );
  return (
    <div className="omvra-site-stage">
      <AgentPulse t={t} at={REVIEW.result} corner="rounded-smooth-[14px]">
        <div className="omvra-scene-surface omvra-site-lift" style={{ width, height }}>
          <div className="relative z-10 flex h-[46px] items-center gap-2 border-b border-[var(--omvra-color-border-divider)] bg-white px-4">
            <p className="text-[0.9375rem] font-medium leading-5 text-[var(--omvra-color-text-body)]">Fix CSV export</p>
            <Badge variant="warning">Ready for review</Badge>
          </div>
          <div className="space-y-5 px-4 pb-4 pt-4">
            <AnchoredPanelSection id="site-description" title="Description" className="!space-y-2.5">{description}</AnchoredPanelSection>
            <AnchoredPanelSection id="site-run" title="Last agent run" className="!space-y-2.5" headerAction={<Button variant="tertiary" size="sm" type="button">Open run</Button>}>
              <div style={appear(t, REVIEW.result, 420)}>
                <p className="text-sm leading-5 text-[var(--omvra-color-text-body)]">Quoted fields keep their commas now. I added a test for it, and all 26 tests pass.</p>
                <p className="mt-2 text-xs text-[var(--omvra-color-text-secondary)]">{AGENT}’s last message. Kept on this computer.</p>
              </div>
            </AnchoredPanelSection>
            <AnchoredPanelSection id="site-comments" title="Comments" className="omvra-site-comments !space-y-2.5">
              <TaskCommentsSection comments={added ? [{ id: 'you', author: 'You', content: COMMENT, createdAt: '' }] : []} newComment={added ? '' : typed(COMMENT, t, REVIEW.typing, REVIEW.typed)} onNewCommentChange={noop} onAddComment={noop} formatDate={() => 'Just now'} canAddComment />
            </AnchoredPanelSection>
          </div>
        </div>
      </AgentPulse>
      <StoryCursor t={t} keys={[[REVIEW.typing - 500, width / 2, height - 82], [REVIEW.add - 60, width - 46, height - 128, true], [REVIEW.add + 300, width - 46, height - 128]]} />
    </div>
  );
}
export const review: SceneSpec = { Scene: ReviewScene, wide: [470, 612], narrow: [340, 624], maxScale: 1.1 };

/* ───────────── Chat: the assistant you already use reads and moves the task ───────────── */

function Tool({ name, terminal, style }: { name: string; terminal: boolean; style: CSSProperties }) {
  return terminal
    ? <div className="omvra-scene-term-call" style={style}><span className="text-[var(--omvra-color-action-primary)]">●</span> Omvra · {name}</div>
    : <div className="omvra-scene-tool" style={style}><Plug className="size-3.5" /> <span>Omvra · {name}</span><ChevronRight className="ml-auto size-3.5 text-[#a1a1aa]" /></div>;
}

const PROMPT = 'Pick up “Fix CSV export” in Omvra';
const CHAT = { read: 900, found: 1900, move: 2800, moved: 3500, reply: 3800 };

function ChatScene({ playKey, freezeAt, narrow, variant }: SceneProps) {
  const t = useStoryClock(playKey, 4800, freezeAt);
  const terminal = variant === 'Claude Code';
  const moved = t >= CHAT.moved;
  const width = narrow ? 340 : 390;
  const cardX = narrow ? 88 : 336, cardY = narrow ? 262 : 104;
  const windowHeight = narrow ? 290 : 300;
  // The call and the board touch, so the pulse runs from one into the other.
  const line = narrow ? 'M200 208H226V262' : `M226 208H${cardX}`;
  const found: Array<[string, string]> = [['brief', 'Keep commas inside quoted fields'], ['checks', '3 to do']];
  return (
    <div className="omvra-site-stage">
      <div data-app={terminal ? 'claude-code' : 'chatgpt'} className={`omvra-scene-surface omvra-scene-window omvra-site-lift absolute ${terminal ? 'is-terminal' : ''}`} style={{ left: 0, top: 0, width, height: windowHeight }}>
        <div className="omvra-scene-titlebar"><span /><span /><span /><b style={{ color: '#58585e' }}>{terminal ? 'Claude Code' : 'Codex'}</b></div>
        {terminal
          ? <div className="omvra-scene-term" style={{ top: 46 }}><span className="text-[#a1a1aa]">&gt;</span> {typed(PROMPT, t, 100, 750)}</div>
          : <div className="omvra-scene-bubble" style={{ top: 44, ...appear(t, 100) }}>{PROMPT}</div>}
        <Tool terminal={terminal} name="Read the task" style={{ top: 98, ...appear(t, CHAT.read) }} />
        <div className="absolute inset-x-3.5" style={{ top: 128 }}>
          <div className={terminal ? 'omvra-scene-term-result' : 'omvra-scene-tool-result'} style={{ opacity: t >= CHAT.found ? 1 : 0 }}>
            {found.map(([label, value], index) => <div key={label} style={appear(t, CHAT.found + index * 150)}><span className="omvra-scene-k">{label}</span>{value}</div>)}
          </div>
        </div>
        <Tool terminal={terminal} name="Move to In Progress" style={{ top: 196, ...appear(t, CHAT.move) }} />
        {!narrow && <div className={terminal ? 'omvra-scene-term-line' : 'omvra-scene-reply'} style={{ top: 236, right: 70, ...appear(t, CHAT.reply) }}>I’ll write the failing test first, then fix the quoting.</div>}
      </div>
      <Column status={moved ? 'in-progress' : 'open'} count={1} className="omvra-scene-column-swap omvra-site-lift" style={{ left: cardX, top: cardY, width: narrow ? 252 : 236, height: narrow ? 238 : 292 }}>
        <TaskCard {...taskWith(0)} orchestratorName={terminal ? AGENT : 'Rupert'} />
      </Column>
      <StoryPulse t={t} d={line} a={CHAT.move + 150} b={CHAT.moved} />
    </div>
  );
}
export const chat: SceneSpec = { Scene: ChatScene, wide: [572, 396], narrow: [340, 500], maxScale: 1.1 };
