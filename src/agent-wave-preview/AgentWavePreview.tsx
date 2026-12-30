import { useEffect, useLayoutEffect, useState } from 'react';
import { AgentWorkGlow } from '../app/components/AgentWorkGlow';
import { TaskCard } from '../app/components/TaskCard';
import { TaskListRow } from '../app/components/ViewList';
import { Button } from '../app/components/ui/button';
import type { AgentWork } from '../app/domain/agentWork';
import { agentWorkLights } from '../app/domain/agentWorkLights';

const NOTES = 'Let new members join a workspace and pick their first task without leaving setup.\n\n- [x] Simplify the invite screen\n- [ ] Add a first task picker';
const AGENTS: AgentWork[] = [
  { agent: 'claude', name: 'Claude' },
  { agent: 'openai', name: 'Codex' },
  { agent: 'opencode', name: 'OpenCode' },
  { agent: 'unknown', name: 'Gemini CLI' },
];
const BARS = [['bg-blue-600', 'text-white'], ['bg-emerald-600', 'text-white'], ['bg-amber-300', 'text-black'], ['bg-zinc-200', 'text-black']];

const params = new URLSearchParams(window.location.search);

/** Every kind of item that lights up, once for each agent. */
export function AgentWavePreview() {
  const [isDark, setIsDark] = useState(params.get('theme') === 'dark');
  const [isWorking, setIsWorking] = useState(true);
  useLayoutEffect(() => { document.documentElement.classList.toggle('dark', isDark); }, [isDark]);
  useEffect(() => {
    agentWorkLights.setSessions(new Map(isWorking ? AGENTS.map(work => [`task:${work.agent}`, work]) : []));
  }, [isWorking]);

  return (
    <div className="flex min-h-screen flex-col gap-6 bg-[light-dark(#f4f4f5,#0b0b0d)] p-6 text-[var(--omvra-color-text-body)]" style={{ colorScheme: isDark ? 'dark' : 'light' }}>
      <header className="flex gap-2">
        <Button size="sm" variant="primary" onClick={() => { agentWorkLights.clear(); setIsWorking(false); requestAnimationFrame(() => setIsWorking(true)); }}>Start work</Button>
        <Button size="sm" variant="outline" onClick={() => setIsWorking(false)}>Stop work</Button>
        <Button size="sm" variant="outline" onClick={() => setIsDark(!isDark)}>{isDark ? 'Light' : 'Dark'}</Button>
      </header>
      <div className="grid grid-cols-4 items-start gap-6">
        {AGENTS.map(({ agent }) => <TaskCard key={agent} taskId={agent} title="Refine the onboarding flow" notes={NOTES} priority="normal" project="Omvra, Onboarding" />)}
        {AGENTS.map(({ agent }, index) => (
          <div key={agent} className={`timeline-task-bar ${BARS[index].join(' ')}`}>
            <AgentWorkGlow look="task" workKey={`task:${agent}`} textClass={BARS[index][1]} />
            <span className="timeline-task-label"><span className="truncate">Refine the onboarding flow</span></span>
          </div>
        ))}
        {AGENTS.map(({ agent, name }) => (
          <button key={agent} type="button" className="people-person">
            <AgentWorkGlow look="agent" workKey={`task:${agent}`} />
            <span className="min-w-0 flex-1"><span className="people-person-name">{name}</span><span className="people-person-role">Developer</span></span>
            <span className="people-pill">Working</span>
          </button>
        ))}
      </div>
      <ul className="omvra-surface people-group-tasks !m-0 p-2">
        {AGENTS.map(({ agent }) => (
          <TaskListRow key={agent} task={{ id: agent, title: 'Refine the onboarding flow', status: 'in-progress', endDate: '2027-01-12' }} milestone="Version 3" isLate={false} onTaskClick={() => {}} showsAgentWork />
        ))}
      </ul>
      <table className="omvra-surface w-full text-left text-[13px]"><tbody>
        {AGENTS.map(({ agent }) => (
          <tr key={agent} className="projects-row">
            <th scope="row"><AgentWorkGlow workKey={`task:${agent}`} /><span className="projects-name"><button type="button">Onboarding</button><span>First steps for new people</span></span></th>
            <td>4 of 9</td><td>Version 3</td><td>12 Jan</td>
          </tr>
        ))}
      </tbody></table>
    </div>
  );
}
