import { toast } from 'sonner';
import type { Person } from '../types.ts';
import { buildAgentConfigurationFile } from './agentConfiguration.ts';

/** Saves every agent profile to one JSON file, which Import reads back. */
export async function exportAgentProfiles(people: Person[]) {
  try {
    const file = buildAgentConfigurationFile(people);
    const result = await window.electron.agentConfigurations.export({
      json: JSON.stringify(file, null, 2),
      defaultFileName: 'omvra-agent-configurations.json',
    });
    if (result.success) {
      toast.success('Profiles saved', {
        description: `${file.agents.length} agent ${file.agents.length === 1 ? 'profile' : 'profiles'} saved.`,
      });
    } else if (!result.canceled) {
      toast.error(result.error || 'Omvra couldn’t save the profiles. Try again.');
    }
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Omvra couldn’t save the profiles. Restart the app and try again.');
  }
}
