#!/usr/bin/env node
// Builds the small macOS helper that reads iCloud's upload state. Other systems have none.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

if (process.platform === 'darwin') {
  const root = path.resolve(__dirname, '..', '..');
  const output = path.join(root, 'native', 'build');
  fs.mkdirSync(output, { recursive: true });
  const parts = ['arm64', 'x86_64'].map(arch => {
    const file = path.join(output, `sync-status-${arch}`);
    execFileSync('swiftc', ['-O', '-target', `${arch}-apple-macos12.0`, '-o', file, path.join(root, 'native', 'sync-status.swift')], { stdio: 'inherit' });
    return file;
  });
  execFileSync('lipo', ['-create', ...parts, '-output', path.join(output, 'sync-status')], { stdio: 'inherit' });
  parts.forEach(file => fs.rmSync(file));
  console.log('Built native/build/sync-status');
}
