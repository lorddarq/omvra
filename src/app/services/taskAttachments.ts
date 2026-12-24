import type { TaskAttachment } from '../types.ts';

/** A copy kept in the workspace has a name instead of a place on one computer. */
export function isWorkspaceAttachment(path: string): boolean {
  return /^attachments\/[0-9a-f]{64}(\.[a-z0-9]{1,12})?$/.test(path);
}

/** Says why an attachment may not open on another computer. Empty for one that will. */
export function getAttachmentPlace(path: string, isMissing: boolean): string {
  if (isWorkspaceAttachment(path)) return '';
  return isMissing ? 'Not on this computer' : 'On this computer only';
}

function getFileName(filePath: string): string {
  return filePath.replace(/\\/g, '/').split('/').filter(Boolean).pop() || filePath;
}

function toFileUri(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  return `file://${encodeURI(/^[A-Za-z]:\//.test(normalized) ? `/${normalized}` : normalized)}`;
}

export interface PickedAttachments {
  added: TaskAttachment[];
  /** Files that could not be copied and were linked instead. */
  linkedInstead: string[];
}

/** Lets the person choose files and copies them into the workspace, one at a time so questions never pile up. */
export async function pickAttachments(existing: TaskAttachment[], bridge = window.electron?.attachments): Promise<PickedAttachments> {
  const result: PickedAttachments = { added: [], linkedInstead: [] };
  const picked = await bridge?.pick?.();
  if (!bridge || !Array.isArray(picked)) return result;
  const known = new Set(existing.map(attachment => attachment.path));
  for (const filePath of picked) {
    if (typeof filePath !== 'string' || !filePath.trim() || known.has(filePath)) continue;
    const copy = await bridge.embed(filePath).catch(() => ({ success: false as const, canceled: false, linked: false }));
    if (copy.success === false && copy.canceled) continue;
    const path = copy.success === true ? copy.path : filePath;
    if (known.has(path)) continue;
    known.add(path);
    const size = copy.success === true ? copy.size : (await bridge.verify(filePath).catch(() => null))?.size;
    if (copy.success === false && !copy.linked) result.linkedInstead.push(getFileName(filePath));
    result.added.push({
      id: `attachment-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      name: getFileName(filePath),
      path,
      uri: copy.success === true ? path : toFileUri(filePath),
      size: Number.isFinite(Number(size)) ? Number(size) : undefined,
      addedAt: new Date().toISOString(),
    });
  }
  return result;
}
