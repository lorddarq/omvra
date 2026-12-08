import { toast } from 'sonner';

export function notifyDataOperation({ type, message }: { type: 'success' | 'error'; message: string }) {
  return toast[type](type === 'error' ? 'Data operation failed' : 'Data operation complete', {
    description: message,
    ...(type === 'error' ? { duration: 10000, closeButton: true } : {}),
  });
}
