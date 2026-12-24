import { ArrowUpRight, ChevronDown } from 'lucide-react';
import helpContentJson from '../../content/helpContent.json';
import type { HelpContent } from '../../utils/helpContent.ts';
import { Button } from '../ui/button';
import { openExternal } from './openExternal';
import { SettingsCard, SettingsPage } from './SettingsLayout';

const helpContent = helpContentJson as HelpContent;

export function HelpSettings({ onReplayOnboarding }: { onReplayOnboarding: () => void }) {
  return (
    <SettingsPage title="Help" description="Useful resources for learning and troubleshooting Omvra.">
      <SettingsCard tone="plain" title="Onboarding" description="Restart the first-run guide and revisit the basics." control={<Button type="button" variant="tertiary" onClick={onReplayOnboarding}>Restart</Button>} />

      <SettingsCard title="Tutorials">
        {helpContent.resources.length === 0 ? <p className="omvra-hint">No tutorials are available yet.</p> : (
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

      <SettingsCard title="FAQs">
        {helpContent.faqs.length === 0 ? <p className="omvra-hint">No FAQs are available yet.</p> : (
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
