import checkmark from '../images/icons/onboarding-checkmark.svg';
import type { Person, Task } from '../types.ts';

interface Props {
  tasks: Task[];
  people: Person[];
  visible: boolean;
  onAddTask: () => void;
  onOpenPeople: () => void;
  onOpenAgents: () => void;
  onOpenWorkspace: () => void;
}

export function OnboardingChecklist({ tasks, people, visible, onAddTask, onOpenPeople, onOpenAgents, onOpenWorkspace }: Props) {
  if (!visible || (tasks.length > 0 && people.length > 0 && tasks.some(task => task.status !== 'open'))) return null;
  const steps = [
    { label: 'Create your first task', detail: 'Add a new task and assign it to yourself.', done: tasks.length > 0, action: onAddTask },
    { label: 'Add a person or agent', detail: 'Create a new agent profile or a new person to assign tasks to.', done: people.length > 0, action: people.length > 0 ? onOpenAgents : onOpenPeople },
    { label: 'Move work forward', detail: 'Move a task from one board to another by dragging and dropping it.', done: tasks.some(task => task.status !== 'open'), action: onOpenWorkspace },
  ];
  const completed = steps.filter(step => step.done).length;
  const next = steps.find(step => !step.done);
  return (
    <aside className="omvra-onboarding-checklist" aria-labelledby="onboarding-checklist-title">
      <h2 id="onboarding-checklist-title">Let&rsquo;s get you started:</h2>
      <div className="omvra-onboarding-checklist-status">
        <div className="omvra-onboarding-checklist-progress" aria-hidden="true">
          {steps.map((step, index) => <span key={step.label} className={index < completed ? 'is-done' : ''} />)}
        </div>
        <p>{completed} of {steps.length} steps complete</p>
      </div>
      <ol>
        {steps.map(step => (
          <li key={step.label} className={step.done ? 'is-done' : ''}>
            <span className="omvra-onboarding-check" aria-hidden="true">{step.done && <img src={checkmark} width={12} height={12} alt="" />}</span>
            <span className="omvra-onboarding-checklist-text">
              <span className="omvra-onboarding-checklist-label">{step.label}<span className="sr-only">{step.done ? ' (done)' : ''}</span></span>
              {!step.done && <span className="omvra-onboarding-checklist-detail">{step.detail}</span>}
            </span>
          </li>
        ))}
      </ol>
      {next && <button type="button" className="omvra-onboarding-checklist-continue" onClick={next.action}>Continue</button>}
    </aside>
  );
}
