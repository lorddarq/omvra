import { toast } from 'sonner';

export async function saveMarkdownFile(markdown: string, defaultFileName: string): Promise<void> {
  try {
    const result = await window.electron?.agentConfigurations?.export({ markdown, defaultFileName });
    if (result?.success) toast.success('Saved', { description: result.filePath });
    else if (!result?.canceled) toast.error(result?.error || 'Omvra couldn’t save the file. Try again.');
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Omvra couldn’t save the file. Try again.');
  }
}
