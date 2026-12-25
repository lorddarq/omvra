import { ArrowUpRight, ChevronDown } from 'lucide-react';
import helpContentJson from '../../content/helpContent.json';
import type { HelpContent } from '../../utils/helpContent.ts';
import { Button } from '../ui/button';
import { openExternal } from './openExternal';
import { SettingsCard, SettingsPage } from './SettingsLayout';

const helpContent = helpContentJson as HelpContent;

export function HelpSettings({ onReplayOnboarding, onShowWhatsNew }: { onReplayOnboarding: () => void; onShowWhatsNew: () => void }) {
  return (
    <SettingsPage title="Help" description="Learn the basics and find answers.">
      <SettingsCard tone="plain" title="Welcome tour" description="A two-minute walk through the basics." control={<Button type="button" variant="tertiary" onClick={onReplayOnboarding} aria-label="Start the welcome tour">Start tour</Button>} />
      <SettingsCard tone="plain" title="What’s new" description="See the main features since Omvra 1.0 again." control={<Button type="button" variant="tertiary" onClick={onShowWhatsNew} aria-label="Show what’s new">Show</Button>} />

      <SettingsCard title="Guides" description="Longer guides, on GitHub. Some parts are technical.">
        {helpContent.resources.length === 0 ? <p className="omvra-hint">No guides here yet.</p> : (
          <div className="settings-list">
            {helpContent.resources.map(resource => (
              <button key={resource.id} type="button" className="settings-list-row" onClick={() => openExternal(resource.url)}>
                <span>{resource.title}</span>
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </SettingsCard>

      <SettingsCard title="Questions and answers">
        {helpContent.faqs.length === 0 ? <p className="omvra-hint">No answers here yet.</p> : (
          <div className="settings-list">
            {helpContent.faqs.map(faq => (
              <details key={faq.id}>
                <summary className="settings-list-row">
                  <span>{faq.question}</span>
                  <ChevronDown className="size-4" aria-hidden="true" />
                </summary>
                <p className="settings-answer">{faq.answer}</p>
              </details>
            ))}
          </div>
        )}
      </SettingsCard>
    </SettingsPage>
  );
}
