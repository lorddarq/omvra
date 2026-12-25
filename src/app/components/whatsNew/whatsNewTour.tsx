import type { TourStep } from '../onboarding/TourDialog';
import type { SceneProps } from '../onboarding/OnboardingScenes';
import { CalendarScene, LiveSessionScene, NotificationsScene, ProjectReportScene, TwoComputersScene } from './WhatsNewScenes';

const FEATURES: Array<TourStep & { Scene: (props: SceneProps) => React.ReactNode }> = [
  { title: 'Find your way faster', body: 'Every view has its place in the new sidebar, and Calendar shows your week or month at a glance.',
    sentence: 'The sidebar switches from Kanban to the new Calendar, where the same tasks appear on their dates.', Scene: CalendarScene },
  { title: 'See how a project is doing', body: 'Each project shows whether it’s on track and who did the work. Share it as a PDF report.',
    sentence: 'A project page with its health and who worked on it, exported as a PDF report.', Scene: ProjectReportScene },
  { title: 'Work alongside your agents', body: 'An agent is an AI helper you can give tasks to. Watch it work, and send it a note at any time.',
    sentence: 'An agent asks for permission, gets it, and then receives a note from you.', Scene: LiveSessionScene },
  { title: 'Know when you’re needed', body: 'Notifications collects your agents’ questions and finished work. Answer, accept it or ask for changes, all in one place.',
    sentence: 'Finished work is accepted in Notifications, and the next item opens.', Scene: NotificationsScene },
  { title: 'Carry on from another computer', body: <>Keep your workspace in iCloud Drive and pick up on another Mac. Set it up in <b>Settings › Data & backup</b>. This feature is in beta: use one computer at a time.</>,
    sentence: 'A task saved on one computer arrives on another through iCloud Drive.', Scene: TwoComputersScene },
];

export const whatsNewSteps: TourStep[] = FEATURES;
export const whatsNewGroups = FEATURES.map((_, index) => [index]);

export function WhatsNewScene({ index, ...props }: SceneProps & { index: number }) {
  const { Scene } = FEATURES[index];
  return <Scene {...props} />;
}
