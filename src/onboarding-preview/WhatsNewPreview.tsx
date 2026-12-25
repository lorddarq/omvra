import { TourDialog } from '../app/components/onboarding/TourDialog';
import { whatsNewGroups, WhatsNewScene, whatsNewSteps } from '../app/components/whatsNew/whatsNewTour';

/** The What's new window. ?tour=whats-new&step=2 starts there, and &t=ms freezes the picture for review. */
export function WhatsNewPreview() {
  const params = new URLSearchParams(window.location.search);
  const freezeAt = params.has('t') ? Number(params.get('t')) : null;
  const first = Number(params.get('step') ?? 0);
  return (
    <TourDialog
      open id="omvra-whats-new" closeLabel="Close What’s new" eyebrow="What’s new since Omvra 1.0" skipLabel="Skip" onClose={() => {}}
      steps={whatsNewSteps.slice(first)}
      groups={whatsNewGroups.slice(0, whatsNewSteps.length - first)}
      renderScene={({ index, playKey }) => <WhatsNewScene index={index + first} playKey={playKey} freezeAt={freezeAt} />}
    />
  );
}
