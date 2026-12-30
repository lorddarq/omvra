import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { agentWorkLights, type AgentWorkLight } from '../domain/agentWorkLights';
import { addAgentWave, type WaveSurface } from './effects/agentWave';
import { ProviderIcon } from './icons/ProviderIcons';

const FADE = 400;
const ICONS = { claude: 'claude', openai: 'codex', opencode: 'other', unknown: 'other' } as const;

/** How high the glow is, and how strong. The items that are not here follow from their height. */
const LOOKS = {
  /** One line of text: up to about half of its height, and soft, because the text is in it. */
  task: { share: 0.32, opacity: 0.5 },
  /** The same with two lines. */
  agent: { share: 0.48, opacity: 0.5 },
  /** Below the labels at the bottom of the row. */
  milestone: { share: 0.2, opacity: 0.6 },
};

interface AgentWorkGlowProps {
  /** What the item stands for: `task:…`, `project:…`, `milestone:…` or `session:…`. */
  workKey?: string;
  /** Under text of this color, on an item with a color of its own. Otherwise the theme decides. */
  textClass?: string;
  look?: keyof typeof LOOKS;
  /** Says in words which agent it is. */
  showsAgent?: boolean;
}

/**
 * Lights up an item while an agent works on it. Put it inside the item, which has to be positioned.
 * It lies behind what is written there, and takes no part in clicks or layout.
 */
export function AgentWorkGlow({ workKey, textClass, look, showsAgent = false }: AgentWorkGlowProps) {
  const light = useSyncExternalStore(agentWorkLights.subscribe, useCallback(() => agentWorkLights.get(workKey), [workKey]));
  const [shown, setShown] = useState({ workKey, light });
  if (light && (shown.light !== light || shown.workKey !== workKey)) setShown({ workKey, light });

  useEffect(() => {
    if (light) return undefined;
    const timer = window.setTimeout(() => setShown({ workKey, light: undefined }), FADE);
    return () => window.clearTimeout(timer);
  }, [light, workKey]);

  // It fades out when the work ends, but not when the item now stands for something else.
  const visible = light ?? (shown.workKey === workKey ? shown.light : undefined);
  if (!visible) return null;
  return (
    <>
      <Glow light={visible} isLeaving={!light} look={look} surface={textClass && (textClass.includes('black') ? 'light' : 'dark')} />
      {showsAgent && (
        <span className="agent-work-badge" data-leaving={!light || undefined}>
          <ProviderIcon provider={ICONS[visible.agent]} className="size-3.5" />
          <span className="truncate">{visible.name} · {visible.kind === 'session' ? 'Working' : 'Updated'}</span>
        </span>
      )}
    </>
  );
}

function Glow({ light: { agent, startedAt }, isLeaving, look, surface }: { light: AgentWorkLight; isLeaving: boolean; look?: keyof typeof LOOKS; surface?: WaveSurface | '' }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { share, opacity } = look ? LOOKS[look] : {};
  useLayoutEffect(() => addAgentWave(canvas.current!, { agent, startedAt, share, surface: surface || undefined }), [agent, startedAt, share, surface]);
  return (
    <span className="agent-work-glow" data-agent={agent} data-leaving={isLeaving || undefined} aria-hidden="true">
      <canvas ref={canvas} style={{ opacity }} />
    </span>
  );
}
