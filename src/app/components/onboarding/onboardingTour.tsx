import type { ReactNode } from 'react';
import wordmark from '../../images/omvra-wordmark.svg';
import {
  AgentProfileScene, AgentWorksScene, AssignScene, ConnectMcpScene, MakeTaskScene, ReviewScene, StartWorkScene, WelcomeBoardScene,
  type AgentClient, type SceneProps,
} from './OnboardingScenes';

/** The onboarding tour: one task ("Prepare launch brief") and one profile ("Launch Planner") carry through every step. */
export interface TourSlide { chapter?: string; title: string; body: ReactNode; sentence: string; composition: string; verb: string; }

export const tourSlides: TourSlide[] = [
  { title: 'Welcome', body: 'Plan work with your team and AI agents in one place. In about two minutes you’ll see how to make a task, give it to an agent and check the result.',
    sentence: 'The Omvra wordmark.', composition: 'The Omvra wordmark on its own', verb: 'none (rest)' },
  { chapter: 'Overview', title: 'How work moves', body: 'Each task moves across the Kanban board. You plan it, a person or an agent does the work, and it waits in Under Review until you say it’s done.',
    sentence: 'One task moves from Open to Done, with an agent doing the middle.', composition: 'Two live Kanban columns in view; the board pans with the card', verb: 'move' },
  { chapter: 'Basics', title: 'Make a task', body: 'Give it a name, and add a project and dates if you know them. You’ll find it on the Kanban board, and tasks with dates also show on the Timeline and in the Calendar.',
    sentence: 'One task you create appears in both views.', composition: 'A dialog that becomes a card and a timeline bar', verb: 'type, then place' },
  { chapter: 'Agents', title: 'Give an agent a profile', body: 'An agent is an AI helper. Open Agents in the sidebar and choose Add an agent, then edit its profile. Behaviour is how it acts. Operational instructions are the steps it follows.',
    sentence: 'A profile says how an agent acts and how it works.', composition: 'The live editor with callouts for what an agent receives', verb: 'fill in' },
  { chapter: 'Agents', title: 'Give it the task', body: 'Open the task and choose the agent as Assignee, just like you would with a person. It then works on the task the way its profile says.',
    sentence: 'The assignee links the task to a profile.', composition: 'Card beside task details; the Assignee list opens over it', verb: 'pick and attach' },
  { chapter: 'Your AI app', title: 'Connect the AI app you use', body: <>Open Settings › Connected apps and choose <b>Connect an app</b>. Omvra gives you what to copy and tells you when it works. You decide if the app can only read your tasks or also update them.</>,
    sentence: 'Copy one connection and your AI app can reach the workspace.', composition: 'One settings panel fanning out to three clients', verb: 'copy, then connect' },
  { chapter: 'Your AI app', title: 'Ask for work in your AI app', body: <>Ask it to pick up a task by name. It reads the task and the agent’s profile from Omvra, starts working, and moves the card as it goes.</>,
    sentence: 'The agent asks Omvra who to be, then updates the task.', composition: 'Chat or terminal beside the board, joined by flow lines', verb: 'call and answer' },
  { chapter: 'Start work', title: 'Or start work from Omvra', body: 'Prefer to stay here? Choose Start work on a task. The first time, Omvra helps you set up Claude Code, Codex or another agent app. You can follow along, and the agent can ask you before it does something.',
    sentence: 'Start work checks first, then asks before acting.', composition: 'Session panel sliding over a dimmed board', verb: 'check, then ask' },
  { chapter: 'Review', title: 'Check the result', body: 'When the agent is ready, the task waits in Under Review. Open it, read the agent’s last message and check the work. Then move it to Done, or tell the agent what to change.',
    sentence: 'Finished work waits for a human decision.', composition: 'Focal card in Under Review beside its summary', verb: 'hand back' },
];
/** Tour steps grouped by chapter, one progress bar each (step 0, the welcome, has none). */
export const tourGroups = [[1], [2], [3, 4], [5, 6], [7], [8]];

export { chapterProgress } from './tourProgress.ts';

export function TourScene({ index, client, onClientChange, ...props }: SceneProps & { index: number; client: AgentClient; onClientChange: (client: AgentClient) => void }) {
  switch (index) {
    case 0: return <div className="omvra-onboarding-welcome-mark" aria-hidden="true"><img src={wordmark} alt="" width={178} height={42} /></div>;
    case 1: return <WelcomeBoardScene {...props} />;
    case 2: return <MakeTaskScene {...props} />;
    case 3: return <AgentProfileScene {...props} />;
    case 4: return <AssignScene {...props} />;
    case 5: return <ConnectMcpScene {...props} />;
    case 6: return <AgentWorksScene {...props} client={client} onClientChange={onClientChange} />;
    case 7: return <StartWorkScene {...props} />;
    default: return <ReviewScene {...props} />;
  }
}

