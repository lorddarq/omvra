import type { TourStep } from '../onboarding/TourDialog';
import type { SceneProps } from '../onboarding/OnboardingScenes';
import { AgentProfileScene, CalendarScene, LiveSessionScene, ProjectReportScene, TwoComputersScene } from './WhatsNewScenes';

const FEATURES: Array<TourStep & { Scene: (props: SceneProps) => React.ReactNode }> = [
  { title: 'Find your way faster', body: 'Every view now has its place in the sidebar. Open the new Calendar to see your week or month at a glance, and add a task to any day.',
    sentence: 'The sidebar switches from Kanban to the new Calendar, where the same tasks appear on their dates.', Scene: CalendarScene },
  { title: 'See how a project is doing', body: 'Each project shows whether it’s on track, what may run late, and who did the work. Need to share it? Export a PDF report.',
    sentence: 'A project page with its health and who worked on it, exported as a PDF report.', Scene: ProjectReportScene },
  { title: 'Give every agent a profile', body: 'An agent is an AI helper you can give tasks to. Choose the AI it uses, its skills and how it should work, then see what it has done.',
    sentence: 'An agent profile with its AI model, skills and instructions.', Scene: AgentProfileScene },
  { title: 'Work alongside your agents', body: 'Watch each step as it happens. An agent asks before it does something that needs your OK, and you can send it a note at any time.',
    sentence: 'An agent asks for permission, gets it, and then receives a note from you.', Scene: LiveSessionScene },
  { title: 'Carry on from another computer', body: <>Keep your workspace in an iCloud Drive folder and pick up on another Mac. Set it up in <b>Settings › Data & backup</b>. Work on one computer at a time. This feature is in beta.</>,
    sentence: 'A task saved on one computer arrives on another through iCloud Drive.', Scene: TwoComputersScene },
];

export const whatsNewSteps: TourStep[] = FEATURES;
export const whatsNewGroups = FEATURES.map((_, index) => [index]);

export function WhatsNewScene({ index, ...props }: SceneProps & { index: number }) {
  const { Scene } = FEATURES[index];
  return <Scene {...props} />;
}
