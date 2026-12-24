const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { attachmentHash, createAttachmentReference, isWorkspaceAttachment } = require('../domain/attachment-reference.cjs');

function attachmentError(code, message) {
  return Object.assign(new Error(message), { code });
}

/** This computer's own folder for a workspace: it holds the database, attachments and folder link. */
function localWorkspaceFolder(storePath) {
  return path.join(path.dirname(storePath), path.basename(storePath, '.json'));
}

async function fileInfo(file) {
  try {
    // A synced folder is not ours alone, so a link planted there is never followed.
    const info = await fs.promises.lstat(file);
    return info.isFile() ? info : null;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

async function hashFile(file) {
  const hash = createHash('sha256');
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest('hex');
}

/**
 * Copies under a temporary name, checks the copy, then gives it its final name, so
 * no computer ever sees half a file. `nameFor` gets the checksum of the copy itself:
 * the original may change while it is read.
 */
async function copyChecked(source, directory, nameFor) {
  // Not recursive: a disconnected drive must fail here, not reappear as an empty folder.
  await fs.promises.mkdir(directory, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
  const pending = path.join(directory, `.omvra-${randomUUID()}.tmp`);
  try {
    await fs.promises.copyFile(source, pending, fs.constants.COPYFILE_EXCL);
    const name = nameFor(await hashFile(pending));
    await fs.promises.rename(pending, path.join(directory, name));
    return name;
  } finally {
    await fs.promises.rm(pending, { force: true }).catch(() => {});
  }
}

/** Attachments on this computer, named by content. They open without a linked folder. */
function createWorkspaceAttachments({ workspaceFolder }) {
  const localPath = reference => path.join(workspaceFolder, reference);

  async function add(sourcePath) {
    const source = await fs.promises.stat(sourcePath);
    if (!source.isFile()) throw attachmentError('ATTACHMENT_NOT_A_FILE', 'Only single files can be copied into the workspace.');
    let reference;
    await fs.promises.mkdir(workspaceFolder, { recursive: true, mode: 0o700 });
    await copyChecked(sourcePath, path.join(workspaceFolder, 'attachments'), hash => {
      reference = createAttachmentReference(hash, path.basename(sourcePath));
      return path.basename(reference);
    });
    return { reference, size: (await fs.promises.stat(localPath(reference))).size };
  }

  /** Copies one attachment between this computer and the linked folder, in either direction. */
  async function copyReference(reference, fromRoot, toRoot) {
    if (!isWorkspaceAttachment(reference)) throw attachmentError('ATTACHMENT_UNKNOWN', 'This is not a workspace attachment.');
    const source = path.join(fromRoot, reference);
    if (!await fileInfo(source)) throw attachmentError('ATTACHMENT_MISSING', 'The file was not found.');
    await copyChecked(source, path.join(toRoot, 'attachments'), hash => {
      if (hash !== attachmentHash(reference)) throw attachmentError('ATTACHMENT_DAMAGED', 'The file does not match what was added, so Omvra did not use it.');
      return path.basename(reference);
    });
  }

  return {
    add,
    copyReference,
    localPath,
    localInfo: reference => fileInfo(localPath(reference)),
  };
}

/** An agent cannot open a workspace name, so it also gets the place of the copy on this computer. */
function withLocalAttachmentPaths(task, store) {
  if (!task.attachments?.some(attachment => isWorkspaceAttachment(attachment.path)) || typeof store.path !== 'string') return task;
  return { ...task, attachments: task.attachments.map(attachment => {
    if (!isWorkspaceAttachment(attachment.path)) return attachment;
    const localPath = path.join(localWorkspaceFolder(store.path), attachment.path);
    return fs.existsSync(localPath) ? { ...attachment, localPath } : attachment;
  }) };
}

module.exports = { attachmentError, copyChecked, createWorkspaceAttachments, fileInfo, localWorkspaceFolder, withLocalAttachmentPaths };
