import { TourDialog } from '../onboarding/TourDialog';
import { whatsNewGroups, whatsNewSteps, WhatsNewScene } from './whatsNewTour';

/** The main features of this release, shown once after updating and again from Settings, Help. */
export function WhatsNewDialog({ onClose }: { onClose: () => void }) {
  return (
    <TourDialog
      open
      id="omvra-whats-new"
      closeLabel="Close What’s new"
      eyebrow="What’s new in Omvra"
      steps={whatsNewSteps}
      groups={whatsNewGroups}
      skipLabel="Skip"
      renderScene={({ index, playKey }) => <WhatsNewScene index={index} playKey={playKey} />}
      onClose={onClose}
    />
  );
}
