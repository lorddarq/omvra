import { createRoot } from 'react-dom/client';
import '../styles/index.css';
import { WorkspaceStoreProvider } from '../app/store/workspaceStore';
import { UpdateBloomPreview } from './UpdateBloomPreview';

createRoot(document.getElementById('root')!).render(<WorkspaceStoreProvider><UpdateBloomPreview /></WorkspaceStoreProvider>);
