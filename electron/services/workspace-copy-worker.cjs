// Makes and reads the compressed copies of a workspace away from the main thread.
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { gunzipSync, gzipSync } = require('node:zlib');
const { isMainThread, parentPort, workerData } = require('node:worker_threads');
const { COPY_FORMAT, copyName } = require('../domain/workspace-copies.cjs');
const { digestOf } = require('../domain/workspace-merge.cjs');

const COPY_KIND = 'omvra-copy';
const MAX_COPY_BYTES = 1024 * 1024 * 1024;

const hashOf = bytes => createHash('sha256').update(bytes).digest('hex');

/** Writes one finished copy on this computer. Says so instead when nothing changed. */
function makeCopy({ values, workspaceId, computer, parents, knownDigests, history, directory, createdAt }) {
  const digest = digestOf(values);
  if (knownDigests.includes(digest)) return { unchanged: true, digest };
  const id = randomBytes(6).toString('hex');
  const content = { kind: COPY_KIND, formatVersion: COPY_FORMAT, id, workspaceId, computer, parents, createdAt, digest, history, values };
  const bytes = gzipSync(JSON.stringify(content));
  const name = copyName({ createdAt, id, computerId: computer.id, parents, hash: hashOf(bytes) });
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const pending = path.join(directory, `.omvra-${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(pending, bytes, { flag: 'wx', mode: 0o600, flush: true });
    if (hashOf(fs.readFileSync(pending)) !== hashOf(bytes)) throw Object.assign(new Error('The copy was not written correctly.'), { code: 'COPY_FAILED' });
    fs.renameSync(pending, path.join(directory, name));
  } finally {
    fs.rmSync(pending, { force: true });
  }
  return { unchanged: false, id, name, digest };
}

/** Reads finished copies that were already checked against their names. A file that makes no sense gives null. */
function readCopies({ files, workspaceId }) {
  return files.map(file => {
    try {
      const content = JSON.parse(gunzipSync(fs.readFileSync(file), { maxOutputLength: MAX_COPY_BYTES }).toString('utf8'));
      const values = content?.values;
      if (content?.kind !== COPY_KIND || content.workspaceId !== workspaceId || !values || typeof values !== 'object' || Array.isArray(values)) return null;
      return content;
    } catch {
      return null;
    }
  });
}

if (!isMainThread) parentPort.postMessage(workerData.job === 'make' ? makeCopy(workerData) : readCopies(workerData));

module.exports = { makeCopy, readCopies };
