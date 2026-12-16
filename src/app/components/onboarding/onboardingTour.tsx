import type { ReactNode } from 'react';
import logo from '../../images/logo-large.svg';
import {
  AgentProfileScene, AgentWorksScene, AssignScene, ConnectMcpScene, MakeTaskScene, ReviewScene, StartWorkScene, WelcomeBoardScene,
  type AgentClient, type SceneProps,
} from './OnboardingScenes';

/** The onboarding tour: one task ("Prepare launch brief") and one profile ("Launch Planner") carry through every step. */
export interface TourSlide { chapter?: string; title: string; body: ReactNode; sentence: string; composition: string; verb: string; }

export const tourSlides: TourSlide[] = [
  { title: 'Welcome to Omvra', body: 'Plan work with people and AI agents in one place. In two minutes: make a task, give an agent a profile, connect your AI app over MCP, and review what it hands back.',
    sentence: 'Omvra, and the four things the tour covers.', composition: 'The live welcome mark: logo over the tour’s chapters', verb: 'none (rest)' },
  { chapter: 'Overview', title: 'How work moves', body: 'Every task travels across the board. You plan it, an agent picks it up and does the work, and it waits in Under Review until you decide it’s done.',
    sentence: 'One task moves from Open to Done, with an agent doing the middle.', composition: 'Two live Kanban columns in view; the board pans with the card', verb: 'move' },
  { chapter: 'Basics', title: 'Make a task', body: 'Every piece of work starts as a task with a title, a project and dates. It shows up in Swimlanes and on the Timeline, and stays the source of truth for what needs to happen.',
    sentence: 'One task you create appears in both views.', composition: 'A dialog that becomes a card and a timeline bar', verb: 'type, then place' },
  { chapter: 'Agent profiles', title: 'Give an agent a profile', body: 'In Settings › People, add a person and set Type to Agentic. Agent behaviour is its persona; Operational instructions say how it works. Any agent that picks up its tasks works as this profile.',
    sentence: 'A profile is a persona plus how it works.', composition: 'The live editor with callouts for what an agent receives', verb: 'fill in' },
  { chapter: 'Agent profiles', title: 'Assign the task', body: 'Set the task’s Assignee to the profile. The assignee decides which persona and instructions an agent gets when it picks the task up.',
    sentence: 'The assignee links the task to a profile.', composition: 'Card beside task details; the Assignee list opens over it', verb: 'pick and attach' },
  { chapter: 'MCP', title: 'Connect your AI app over MCP', body: <>In Settings › Agent access, copy <b>Local connection</b> into Claude Desktop or Claude Code. ChatGPT desktop needs the <b>Public URL</b>, usually through a tunnel. Access decides what it may change.</>,
    sentence: 'Copy one connection and your AI app can reach the workspace.', composition: 'One settings panel fanning out to three clients', verb: 'copy, then connect' },
  { chapter: 'MCP', title: 'Your AI app works as the profile', body: <>Ask it to pick up the task. It calls <code>agent_resolve_task_context</code>, gets the assigned profile, skills and context, and reports progress back to the card.</>,
    sentence: 'The agent asks Omvra who to be, then updates the task.', composition: 'Chat or terminal beside the board, joined by flow lines', verb: 'call and answer' },
  { chapter: 'Runtime', title: 'Or start work from Omvra', body: 'Prefer to stay here? Add a runtime profile for Claude, Codex or an ACP agent, then choose Start work. Omvra checks the assignee, folder and model, and asks you before risky actions.',
    sentence: 'Start work checks first, then asks before acting.', composition: 'Supervision sheet sliding over a dimmed board', verb: 'check, then ask' },
  { chapter: 'Review', title: 'Review the outcome', body: 'When the agent is done, the task moves to Under Review. Read the handoff summary and context history, then move it to Done or send it back with guidance.',
    sentence: 'Finished work waits for a human decision.', composition: 'Focal card in Under Review beside its summary', verb: 'hand back' },
];
/** Progress dots grouped by chapter (step 0, the welcome, has none). */
export const tourGroups = [[1], [2], [3, 4], [5, 6], [7], [8]];

export function TourScene({ index, client, onClientChange, ...props }: SceneProps & { index: number; client: AgentClient; onClientChange: (client: AgentClient) => void }) {
  switch (index) {
    case 0: return <div className="omvra-onboarding-welcome-mark" aria-hidden="true"><img src={logo} alt="" /><span>Tasks · Profiles · MCP · Review</span></div>;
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

