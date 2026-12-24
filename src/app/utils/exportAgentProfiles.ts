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
      toast.success('Successfully exported', {
        description: `${file.agents.length} agent ${file.agents.length === 1 ? 'profile' : 'profiles'} saved to disk.`,
      });
    } else if (!result.canceled) {
      toast.error(result.error || 'Agent configurations could not be saved.');
    }
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Agent configurations could not be saved. Restart the app and try again.');
  }
}
