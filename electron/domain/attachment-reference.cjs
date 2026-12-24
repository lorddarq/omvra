// A file copied into the workspace is stored by its name in the workspace, so it
// means the same on every computer: "attachments/<sha256 of the content>.<ending>".
// Anything else is a link to a file on one computer.
const WORKSPACE_ATTACHMENT = /^attachments\/([0-9a-f]{64})(\.[a-z0-9]{1,12})?$/;

function isWorkspaceAttachment(value) {
  return typeof value === 'string' && WORKSPACE_ATTACHMENT.test(value);
}

function attachmentHash(reference) {
  return WORKSPACE_ATTACHMENT.exec(reference)?.[1] ?? null;
}

/** The ending is kept so the file opens in the right app. An unusual one is left out. */
function createAttachmentReference(hash, fileName) {
  const ending = /\.[a-z0-9]{1,12}$/.exec(String(fileName).toLowerCase())?.[0] ?? '';
  return `attachments/${hash}${ending}`;
}

module.exports = { attachmentHash, createAttachmentReference, isWorkspaceAttachment };
