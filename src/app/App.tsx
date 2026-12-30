import { AppSidebar } from './components/AppSidebar';
import { AppMainViews } from './components/views/AppMainViews';
import { AppPanels } from './components/AppPanels';
import { NotificationsProvider, useNotifications } from './components/NotificationsProvider';
import { DeleteConfirmDialog } from './components/dialogs/DeleteConfirmDialog';
import { UpdateAvailablePopup } from './components/UpdateAvailablePopup';
import { useAppShell } from './hooks/useAppShell.ts';
import { UiLayoutStoreProvider, useUiLayoutStore } from './store/uiLayoutStore.tsx';
import { WorkspaceStoreProvider, useWorkspaceSelector } from './store/workspaceStore.tsx';
import { Toaster } from './components/ui/sonner';
import { SyncNotice } from './components/SyncNotice';
import { DataFolderDialogs } from './components/dialogs/DataFolderDialogs';
import { OnboardingDialog } from './components/OnboardingDialog.tsx';
import { getFirstWindow, isWhatsNewSeen, persistWhatsNewSeen } from './utils/onboarding.ts';
import { lazy, Profiler, Suspense, useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import type { Person, ProjectMilestone, StatusColumn, Task, TimelineSwimlane } from './types.ts';
import { AgentSessionSupervisorProvider } from './components/AgentSessionSupervisor';
import { AgentWorkTracker } from './components/AgentWorkTracker';
import { usePerformanceLogging } from './hooks/usePerformanceLogging.ts';
import { recordReactCommit } from './services/performanceLogging.ts';
import { areShallowValuesEqual } from './store/workspaceSelectors.ts';
import { OnboardingChecklist } from './components/OnboardingChecklist.tsx';

// Shown once per release, so its scenes stay out of the start of the app.
const WhatsNewDialog = lazy(() => import('./components/whatsNew/WhatsNewDialog').then(module => ({ default: module.WhatsNewDialog })));

function AppContent({ performanceLoggingEnabled }: { performanceLoggingEnabled: boolean }) {
  const appShell = useAppShell();
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const firstWindowHandledRef = useRef(false);
  const closeOnboarding = useCallback((ledSomewhere: boolean) => {
    setOnboardingOpen(false);
    // Not over the first task someone is about to write. Then it waits for the next start.
    if (!ledSomewhere) void isWhatsNewSeen().then(seen => { if (!seen) setWhatsNewOpen(true); });
  }, []);
  const closeWhatsNew = useCallback(() => { void persistWhatsNewSeen(); setWhatsNewOpen(false); }, []);

  useEffect(() => {
    if (!appShell.isHydrated || firstWindowHandledRef.current) return;
    let cancelled = false;
    void getFirstWindow().then(first => {
      if (cancelled || firstWindowHandledRef.current) return;
      firstWindowHandledRef.current = true;
      if (first === 'whats-new') setWhatsNewOpen(true);
      if (first === 'onboarding') setOnboardingOpen(true);
    });
    return () => { cancelled = true; };
  }, [appShell.isHydrated]);

  useEffect(() => {
    if (!appShell.isHydrated) return;
    const { onClosePreferences } = appShell.panelsProps.adminActions;
    const replayOnboarding = () => { onClosePreferences(); setWhatsNewOpen(false); setOnboardingOpen(true); };
    const showWhatsNew = () => { onClosePreferences(); setOnboardingOpen(false); setWhatsNewOpen(true); };
    window.addEventListener('omvra:replay-onboarding', replayOnboarding);
    window.addEventListener('omvra:show-whats-new', showWhatsNew);
    return () => {
      window.removeEventListener('omvra:replay-onboarding', replayOnboarding);
      window.removeEventListener('omvra:show-whats-new', showWhatsNew);
    };
  }, [appShell.isHydrated, appShell.panelsProps.adminActions]);

  if (!appShell.isHydrated) {
    return (
      <div
        className="flex h-dvh items-center justify-center bg-gray-50 text-sm text-[var(--omvra-color-text-secondary)]"
        role="status"
        aria-live="polite"
      >
        <span className="inline-flex items-center gap-2">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            aria-hidden="true"
            focusable="false"
          >
            <title>Loading</title>
            <g fill="currentColor">
              <g className="nc-loop-dots-4-16-icon-f">
                <circle cx="3" cy="8" r="2" />
                <circle cx="8" cy="8" r="2" />
                <circle cx="13" cy="8" r="2" />
              </g>
              <style>{`
                .nc-loop-dots-4-16-icon-f { --animation-duration: 0.8s; }
                .nc-loop-dots-4-16-icon-f * {
                  opacity: 0.4;
                  transform: scale(0.75);
                  animation: nc-loop-dots-4-anim var(--animation-duration) infinite;
                }
                .nc-loop-dots-4-16-icon-f :nth-child(1) {
                  transform-origin: 3px 8px;
                  animation-delay: calc(var(--animation-duration) / -2.666);
                }
                .nc-loop-dots-4-16-icon-f :nth-child(2) {
                  transform-origin: 8px 8px;
                  animation-delay: calc(var(--animation-duration) / -5.333);
                }
                .nc-loop-dots-4-16-icon-f :nth-child(3) { transform-origin: 13px 8px; }
                @keyframes nc-loop-dots-4-anim {
                  0%, 100% { opacity: 0.4; transform: scale(0.75); }
                  50% { opacity: 1; transform: scale(1); }
                }
              `}</style>
            </g>
          </svg>
          Opening your workspace…
        </span>
      </div>
    );
  }

  return (
    <>
      <div className="flex h-dvh bg-[var(--omvra-color-surface-canvas)]">
        <Sidebar {...appShell.sidebarProps} />
        <div className="flex min-w-0 flex-1 flex-col">
          <main className={`my-1.5 mr-1.5 flex min-h-0 flex-1 flex-col ${['notifications', 'projects', 'people', 'agents'].includes(appShell.mainViewsProps.currentView)
            ? '' // Draw their own card, next to their list.
            : 'overflow-hidden rounded-xl border border-[var(--omvra-color-border-divider)] bg-[var(--omvra-color-surface-default)]'}`}>
            {performanceLoggingEnabled ? (
              <Profiler
                id={`major-view:${appShell.mainViewsProps.currentView}`}
                onRender={(_id, _phase, actualDuration) => recordReactCommit(appShell.mainViewsProps.currentView, actualDuration)}
              >
                <AppMainViews {...appShell.mainViewsProps} />
              </Profiler>
            ) : <AppMainViews {...appShell.mainViewsProps} />}
          </main>
        </div>
        <AppPanels {...appShell.panelsProps} />
        <UpdateAvailablePopup {...appShell.updatePopupProps} />
      </div>

      <DeleteConfirmDialog {...appShell.deleteConfirmProps} />
      <DataFolderDialogs />
      <SyncNotice />
      <OnboardingChecklist
        tasks={appShell.panelsProps.workspace.tasks}
        people={appShell.panelsProps.workspace.people}
        visible={!onboardingOpen && !whatsNewOpen}
        onAddTask={appShell.onboardingActions.onAddTask}
        onOpenPeople={appShell.onboardingActions.onOpenPeople}
        onOpenAgents={appShell.onboardingActions.onOpenAgents}
        onOpenWorkspace={() => appShell.sidebarProps.onViewChange('kanban')}
      />
      <OnboardingDialog
        open={onboardingOpen}
        onClose={closeOnboarding}
        onStartFirstTask={appShell.onboardingActions.onAddTask}
      />
      {whatsNewOpen && <Suspense fallback={null}><WhatsNewDialog onClose={closeWhatsNew} /></Suspense>}
    </>
  );
}

function Sidebar(props: ComponentProps<typeof AppSidebar>) {
  const { needsYou } = useNotifications();
  return <AppSidebar {...props} needsYou={needsYou} />;
}

function AppSessions({ children, statusColumns, agentWorkPulseEnabled, ...props }: { children: ReactNode; agentWorkPulseEnabled: boolean; tasks: Task[]; projects: TimelineSwimlane[]; people: Person[]; milestones: ProjectMilestone[]; statusColumns: StatusColumn[] }) {
  const { openPreferences } = useUiLayoutStore();
  return (
    <AgentSessionSupervisorProvider {...props} onOpenMcpSettings={() => openPreferences('mcp')}>
      {agentWorkPulseEnabled && <AgentWorkTracker tasks={props.tasks} milestones={props.milestones} />}
      <NotificationsProvider tasks={props.tasks} people={props.people} projects={props.projects} statusColumns={statusColumns}>{children}</NotificationsProvider>
    </AgentSessionSupervisorProvider>
  );
}

function AppStoreShell() {
  const {
    hasHydratedCanonicalWorkspace,
    timelineSwimlanes,
    people,
    tasks,
    milestones,
    statusColumns,
    performanceLoggingEnabled,
    agentWorkPulseEnabled,
  } = useWorkspaceSelector(state => ({
    hasHydratedCanonicalWorkspace: state.hasHydratedCanonicalWorkspace,
    timelineSwimlanes: state.timelineSwimlanes,
    people: state.people,
    tasks: state.tasks,
    milestones: state.milestones,
    statusColumns: state.statusColumns,
    performanceLoggingEnabled: state.preferences.performanceLoggingEnabled,
    agentWorkPulseEnabled: state.preferences.agentWorkPulseEnabled,
  }), areShallowValuesEqual);
  usePerformanceLogging(performanceLoggingEnabled);

  return (
    <UiLayoutStoreProvider
      hasHydratedCanonicalWorkspace={hasHydratedCanonicalWorkspace}
      projects={timelineSwimlanes}
      people={people}
      tasks={tasks}
      milestones={milestones}
    >
      <AppSessions tasks={tasks} projects={timelineSwimlanes} people={people} milestones={milestones} statusColumns={statusColumns} agentWorkPulseEnabled={agentWorkPulseEnabled}>
        <AppContent performanceLoggingEnabled={performanceLoggingEnabled} />
      </AppSessions>
    </UiLayoutStoreProvider>
  );
}

function App() {
  return (
    <div className="antialiased">
      <Toaster />
      <WorkspaceStoreProvider>
        <AppStoreShell />
      </WorkspaceStoreProvider>
    </div>
  );
}

export default App;
