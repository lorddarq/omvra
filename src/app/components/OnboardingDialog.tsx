import { useState } from 'react';
import type { AgentClient } from './onboarding/OnboardingScenes';
import { TourScene, tourGroups, tourSlides } from './onboarding/onboardingTour';
import { TourDialog } from './onboarding/TourDialog';
import { pickDataFolder } from '../hooks/useDataFolder.ts';
import { persistOnboardingStatus } from '../utils/onboarding.ts';
import { Button } from './ui/button';

/** `onClose` says whether the tour led somewhere: to a first task or an existing workspace. */
export function OnboardingDialog({ open, onClose, onStartFirstTask }: { open: boolean; onClose: (ledSomewhere: boolean) => void; onStartFirstTask: () => void }) {
  const [client, setClient] = useState<AgentClient>('claude-desktop');
  const leave = (finished: boolean, ledSomewhere = false) => { void persistOnboardingStatus(finished ? 'completed' : 'dismissed'); onClose(ledSomewhere); };
  const startFirstTask = () => { leave(false, true); onStartFirstTask(); };
  const openExistingWorkspace = async () => {
    if (await pickDataFolder().catch(() => false)) leave(false, true);
  };
  return (
    <TourDialog
      open={open}
      id="omvra-onboarding"
      closeLabel="Close the tour"
      steps={tourSlides}
      groups={tourGroups}
      renderScene={({ replay, ...scene }) => <TourScene {...scene} freezeAt={null} client={client} onClientChange={value => { setClient(value); replay(); }} />}
      coverActions={(
        <div className="omvra-onboarding-welcome-actions">
          <Button type="button" className="omvra-onboarding-start" onClick={startFirstTask}><RocketIcon /> Get started</Button>
          {window.electron?.workspaceFolder && <button type="button" className="omvra-onboarding-secondary" onClick={() => { void openExistingWorkspace(); }}>Open an existing workspace folder</button>}
        </div>
      )}
      onClose={finished => leave(finished)}
    />
  );
}

function RocketIcon() {
  return <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
    <g fill="currentColor">
      <path d="M13.1707 10.0588C16.6759 6.381 16.2472 2.0942 16.2108 1.7892C15.9049 1.7528 11.619 1.3241 7.94118 4.8293C5.71338 6.9526 4.96349 9.3233 4.74579 10.1164L7.88368 13.2543C8.67678 13.0366 11.0474 12.2865 13.1707 10.0588Z" fillOpacity=".3" />
      <path d="M11.75 7.5C12.44 7.5 13 6.9404 13 6.25C13 5.5596 12.44 5 11.75 5C11.06 5 10.5 5.5596 10.5 6.25C10.5 6.9404 11.06 7.5 11.75 7.5Z" />
    </g>
    <g stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d="M2.85699 12.4692C2.20309 12.7981 1.75 13.468 1.75 14.25V16.25H3.75C4.5317 16.25 5.2016 15.7971 5.5305 15.1433" />
      <path d="M13.1707 10.0588C16.6759 6.381 16.2472 2.0942 16.2108 1.7892C15.9049 1.7528 11.619 1.3241 7.94118 4.8293C5.71338 6.9526 4.96349 9.3233 4.74579 10.1164L7.88368 13.2543C8.67678 13.0366 11.0474 12.2865 13.1707 10.0588Z" />
      <path d="M8.26601 4.5279L6.892 4.2819C5.637 4.0569 4.737 3.959 4 5L1.75 8.2699C1.75 8.2699 3.3528 7.6568 5.5921 7.9669" />
      <path d="M10.033 12.4078C10.3431 14.647 9.72998 16.2499 9.72998 16.2499L13 14C14.041 13.263 13.943 12.3629 13.718 11.1079L13.472 9.7339" />
    </g>
  </svg>;
}
