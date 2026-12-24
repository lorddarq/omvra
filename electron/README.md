Electron scaffolding

Dev run (starts Vite and Electron):

  npm run dev

Build renderer and package electron:

  npm run dist

Notes:
- In dev, Electron will load http://localhost:5173. Make sure `npm run dev` is running before starting Electron.
- Files a person attaches are copied into the workspace and stored under `attachments/<sha256>.<ending>`, a name that means the same on every computer (`electron/services/workspace-attachments.cjs`). A file above 25 MB can stay a link. Links use an absolute path and are shown as "On this computer only".
- Exposed preload APIs are available under `window.electron` (storeGet/storeSet, attachments.*, openExternal).
- `attachments.pick` opens the native file picker with multi-selection.
- `attachments.verify` checks whether a referenced file still exists and returns file metadata such as size and mtime.
- `attachments.reveal` uses `shell.showItemInFolder(path)` to reveal/select the attachment in Finder instead of opening the file.
- `openExternal` intentionally remains limited to `http` and `https`; local files are handled only through attachment-specific IPC.
- `attachments.embed` copies a file into the workspace, and to the linked folder when there is one.
- `workspaceFolder.*` checks, links and unlinks a folder (`electron/services/workspace-folder.cjs`). Linking is offered only with `OMVRA_WORKSPACE_FOLDER=1` until its final screens exist. The link is remembered in `<store name>/linked-folder.json` on this computer.

MCP attachment tools:

- `tasks.attach_file` adds a local file reference to a task from an absolute path or `file://` URL. It normalizes metadata into the same `Task.attachments` shape used by the UI.
- `tasks.remove_attachment` removes a local file reference by `attachmentId`, absolute path, or `file://` URL.
- Both tools are gated by the MCP write capability profile and require `expectedRevision`.
- The tools reject non-file URL protocols and never open, read, copy, or upload the referenced files.

Task attachment implementation:

- Renderer model: `Task.attachments` in `src/app/types.ts`
- Add/remove UI: `src/app/components/TaskDialog.tsx`
- Reveal UI: `src/app/components/TaskDetailsDialog.tsx`
- Persistence normalization: `src/app/utils/workspaceSanitizers.ts`
- Backup/import normalization: `src/app/services/workspaceBackup.ts`
- Main/preload bridge: `electron/main.cjs`, `electron/preload.cjs`, and `src/electron.d.ts`
- IPC registration by capability: `electron/ipc/store.cjs`, `electron/ipc/goals.cjs`, `electron/ipc/documents.cjs`, `electron/ipc/attachments.cjs`, `electron/ipc/external-links.cjs`, and `electron/ipc/runtime.cjs`
- Electron composition and lifecycle ownership: `electron/main.cjs`
- MCP mutation logic: `electron/services/workspace-service.cjs`
- MCP tool/resource registry: `electron/services/mcp-registry.cjs`
- MCP tool and resource handlers: `electron/services/mcp-handlers.cjs`, `electron/services/mcp-resource-handlers.cjs`
- MCP response and audit adapters: `electron/services/mcp-response.cjs`, `electron/services/mcp-audit-adapter.cjs`
- MCP JSON-RPC dispatch and HTTP transport: `electron/services/mcp-http-server.cjs`
- Connected apps, free port and the local command: `electron/services/mcp-connections.cjs`. An app is known by the name it sends when it connects, or "Unknown app". HTTP apps never disconnect, so the list shows when each one was last used.
- Local connection for command-based apps: `electron/scripts/mcp-stdio.cjs`. It runs on Omvra's own executable with `ELECTRON_RUN_AS_NODE=1`, so it must not load Electron modules. `OMVRA_DATA_FOLDER` and `OMVRA_STORE_NAME` choose the workspace.

Generating icon assets:

- Place your source PNG at `electron/assets/icon.png` (already present).
- To generate platform assets (.icns, .ico, .png), run:

```
npm run generate:icons
```

This uses `icon-gen` via `npx` to generate `icon.icns` and `icon.ico` into `electron/assets/`. Add them to the repository before building for macOS/Windows to ensure builds include the proper icon files.
