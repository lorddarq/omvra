import { TourDialog } from '../onboarding/TourDialog';
import { whatsNewGroups, whatsNewSteps, WhatsNewScene } from './whatsNewTour';

/** The main features since 1.0, shown once after the onboarding or an update, and again from Settings, Help. */
export function WhatsNewDialog({ onClose }: { onClose: () => void }) {
  return (
    <TourDialog
      open
      id="omvra-whats-new"
      closeLabel="Close What’s new"
      eyebrow="What’s new since Omvra 1.0"
      steps={whatsNewSteps}
      groups={whatsNewGroups}
      skipLabel="Skip"
      renderScene={({ index, playKey }) => <WhatsNewScene index={index} playKey={playKey} />}
      onClose={onClose}
    />
  );
}
