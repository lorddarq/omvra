import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from 'lucide-react';
import type { AgentClient } from '../app/components/onboarding/OnboardingScenes';
import { chapterProgress, TourScene as Scene, tourGroups as groups, tourSlides as slides } from '../app/components/onboarding/onboardingTour';
import { Button } from '../app/components/ui/button';

export function OnboardingPreview() {
  const params = new URLSearchParams(window.location.search);
  const [index, setIndex] = useState(() => Number(params.get('step') ?? 0));
  const [playKey, setPlayKey] = useState(0);
  const [client, setClient] = useState<AgentClient>((params.get('client') as AgentClient) || 'claude-desktop');
  // ?t=ms freezes scenes for review; any navigation or Replay unfreezes them.
  const [freezeAt, setFreezeAt] = useState<number | null>(() => (params.has('t') ? Number(params.get('t')) : null));
  const replay = () => { setFreezeAt(null); setPlayKey(key => key + 1); };
  const slide = slides[index];
  const go = (next: number) => { setIndex(Math.max(0, Math.min(slides.length - 1, next))); replay(); };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'ArrowRight') go(index + 1); if (event.key === 'ArrowLeft') go(index - 1); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="flex min-h-screen flex-wrap items-start justify-center gap-7 bg-[#20232b] px-6 py-8">
      <section className="omvra-onboarding-dialog" style={{ width: 'min(820px, 100%)', height: 660 }} role="dialog" aria-modal="true" aria-labelledby="ob-title" aria-describedby="ob-body">
        <button type="button" className="omvra-onboarding-close" aria-label="Close onboarding"><X size={18} /></button>
        <div className={`omvra-onboarding-gradient ${index > 0 ? 'is-tour' : ''}`} aria-hidden="true" />
        <div className="omvra-onboarding-content" style={{ gap: 20, paddingBottom: 20 }}>
          <div className="omvra-onboarding-visual relative pb-8">
            <Scene index={index} playKey={playKey} freezeAt={freezeAt} client={client} onClientChange={value => { setClient(value); replay(); }} />
            <p className="sr-only">{slide.sentence}</p>
            {index > 0 && <button type="button" onClick={replay} className="omvra-scene-replay" aria-label="Replay illustration" title="Replay">
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </button>}
          </div>
          <div className="omvra-onboarding-copy">
            <h2 id="ob-title">{slide.title}</h2>
            <p id="ob-body" className="[&_code]:rounded [&_code]:bg-black/[0.05] [&_code]:px-1 [&_code]:font-mono [&_code]:text-[12.5px] [&_b]:font-semibold [&_b]:text-[#3d3d42]">{slide.body}</p>
          </div>
        </div>
        <footer className="omvra-onboarding-footer">
          <button type="button" className="omvra-onboarding-secondary" onClick={() => go(index - 1)} disabled={index === 0}><ArrowLeft size={15} /> Back</button>
          <div className="omvra-onboarding-chapters" style={{ visibility: index === 0 ? 'hidden' : undefined }} aria-label={`Step ${index} of ${slides.length - 1}`}>
            {groups.map(group => <span key={group[0]} className="omvra-onboarding-progress"><span style={{ transform: `scaleX(${chapterProgress(group, index)})` }} /></span>)}
          </div>
          <div className="omvra-onboarding-actions">
            {index === 0 && <button type="button" className="omvra-onboarding-secondary" onClick={() => go(0)}>Skip for now</button>}
            {index === 0 ? <Button type="button" className="omvra-onboarding-next" onClick={() => go(1)}>Take the tour <ArrowRight size={15} /></Button>
              : index === slides.length - 1 ? <Button type="button" className="omvra-onboarding-next" onClick={() => go(0)}><Check size={15} /> Open the checklist</Button>
                : <Button type="button" className="omvra-onboarding-next" onClick={() => go(index + 1)}>Next <ArrowRight size={15} /></Button>}
          </div>
        </footer>
      </section>

      <aside className="w-[330px] space-y-3.5 text-[13px] leading-relaxed text-[#c9cdd6]">
        <Note title="This step">
          <dl className="grid grid-cols-[92px_1fr] gap-x-2.5 gap-y-1.5">
            <dt className="text-[#8b93a3]">Sentence</dt><dd>{slide.sentence}</dd>
            <dt className="text-[#8b93a3]">Composition</dt><dd>{slide.composition}</dd>
            <dt className="text-[#8b93a3]">Motion verb</dt><dd>{slide.verb}</dd>
          </dl>
        </Note>
        <Note title="Flow · 9 steps, 6 chapters">
          <ol className="list-none space-y-0.5">{slides.map((item, i) => (
            <li key={item.title}><button type="button" onClick={() => go(i)} className={`text-left ${i === index ? 'font-semibold text-white' : 'hover:text-white'}`}>{i}. {item.title}{item.chapter && <span className="text-[#8b93a3]"> · {item.chapter}</span>}</button></li>
          ))}</ol>
        </Note>
        <Note title="Built from live components">
          TaskCard, Kanban column classes, AgentEditorCard, Select, ReadOnlyCopyField and CopySettingField, Switch, the view toggle, RuntimePermissionCard, ExecutionNotice and the onboarding dialog CSS. Only the open Select list and the AI app windows are drawn, using the same tokens.
        </Note>
      </aside>
    </div>
  );
}

function Note({ title, children }: { title: string; children: ReactNode }) {
  return <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4.5 py-4"><h3 className="mb-1.5 text-[13px] font-semibold text-white">{title}</h3>{children}</div>;
}
