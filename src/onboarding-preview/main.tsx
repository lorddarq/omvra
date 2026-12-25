import { createRoot } from 'react-dom/client';
import '../styles/index.css';
import { OnboardingPreview } from './OnboardingPreview';
import { WorkspaceStoreProvider } from '../app/store/workspaceStore';
import { WhatsNewPreview } from './WhatsNewPreview';

const isWhatsNew = new URLSearchParams(window.location.search).get('tour') === 'whats-new';
createRoot(document.getElementById('root')!).render(isWhatsNew ? <WorkspaceStoreProvider><WhatsNewPreview /></WorkspaceStoreProvider> : <OnboardingPreview />);
