import { ExternalLink } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import omvraLogo from '../../images/logo-large.svg';
import profilePicture from '../../images/profile.png';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import { LICENSE_TEXT } from './licenses';
import { openExternal } from './openExternal';
import { SettingsCard, SettingsFacts, SettingsPage } from './SettingsLayout';

const CONTACT_EMAIL_URL = 'mailto:sorin.jurcut@gmail.com';
const LINKEDIN_URL = 'https://www.linkedin.com/in/sorinjurcut/';

export function AboutSettings() {
  const [version, setVersion] = useState({ appVersion: 'Loading…', mcpVersion: 'Loading…', build: 'Loading…' });
  useEffect(() => {
    let cancelled = false;
    void Promise.all([loadRuntimeInfo(), loadMcpVersion()]).then(([runtime, mcpVersion]) => {
      if (!cancelled) setVersion({ ...runtime, mcpVersion });
    });
    return () => { cancelled = true; };
  }, []);

  return (
    <SettingsPage title="About" description="The version you are running, and who to write to.">
      <img src={omvraLogo} alt="Omvra" className="ml-4 h-8 w-auto" />
      <SettingsCard title="Version">
        <SettingsFacts facts={[
          ['App version', version.appVersion],
          ['MCP version', version.mcpVersion],
          ['Build', version.build],
          ['Copyright', 'Sorin Jurcut'],
        ]} />
      </SettingsCard>
      <SettingsCard tone="plain" title="Suggestions & feedback" description="Share ideas, questions, and issues with the person building Omvra.">
        <div className="flex items-center gap-3">
          <img src={profilePicture} alt="" className="size-10 shrink-0 rounded-full object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate">Sorin Jurcut</p>
            <p className="omvra-hint">Product Designer</p>
          </div>
          <LinkButton label="Open contact email" url={CONTACT_EMAIL_URL}><PaperPlaneIcon className="size-4" /></LinkButton>
          <LinkButton label="Open LinkedIn profile" url={LINKEDIN_URL}><ExternalLink className="size-4" aria-hidden="true" /></LinkButton>
        </div>
      </SettingsCard>
      <SettingsCard title="Licenses" description="Omvra is built with React, Electron, Vite, Tailwind CSS, Radix UI, and Lucide.">
        <Textarea className="min-h-32" aria-label="Open-source licenses" value={LICENSE_TEXT} readOnly rows={6} />
      </SettingsCard>
    </SettingsPage>
  );
}

function LinkButton({ label, url, children }: { label: string; url: string; children: ReactNode }) {
  return <Button type="button" variant="tertiary" size="icon" aria-label={label} title={label} onClick={() => openExternal(url)}>{children}</Button>;
}

async function loadRuntimeInfo(): Promise<{ appVersion: string; build: string }> {
  if (!window.electron?.app?.getRuntimeInfo) {
    return {
      appVersion: 'Unavailable',
      build: 'Browser preview',
    };
  }

  try {
    const runtimeInfo = await window.electron.app.getRuntimeInfo();
    return {
      appVersion: runtimeInfo.version || 'Unavailable',
      build: `${runtimeInfo.isPackaged ? 'Packaged' : 'Development'} / Electron ${runtimeInfo.electronVersion || 'unknown'}`,
    };
  } catch {
    return {
      appVersion: 'Unavailable',
      build: 'Unavailable',
    };
  }
}

async function loadMcpVersion(): Promise<string> {
  if (!window.electron?.mcp?.getCapabilities) {
    return 'Unavailable';
  }

  try {
    const result = await window.electron.mcp.getCapabilities();
    return result.data?.serverInfo?.version || 'Unavailable';
  } catch {
    return 'Unavailable';
  }
}

function PaperPlaneIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className={className}>
      <title>paper-plane-2</title>
      <g fill="currentColor">
        <path d="M15.947 2.73L11.793 15.653C11.651 16.096 11.05 16.162 10.816 15.759L7.65698 10.343L2.24098 7.184C1.83898 6.949 1.90398 6.349 2.34698 6.207L15.27 2.053C15.687 1.919 16.081 2.313 15.947 2.73Z" fill="currentColor" fillOpacity="0.3" data-stroke="none" stroke="none" />
        <path d="M15.813 2.187L7.65701 10.343" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M15.947 2.73L11.793 15.653C11.651 16.096 11.05 16.162 10.816 15.759L7.65698 10.343L2.24098 7.184C1.83898 6.949 1.90398 6.349 2.34698 6.207L15.27 2.053C15.687 1.919 16.081 2.313 15.947 2.73Z" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </g>
    </svg>
  );
}
