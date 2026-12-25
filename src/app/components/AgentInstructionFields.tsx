import { Textarea } from './ui/textarea';
import { FieldHintTooltip } from './FieldHintTooltip';

interface AgentInstructionFieldsProps {
  behaviorInstructions: string;
  operationalInstructions: string;
  behaviorInputId: string;
  operationalInputId: string;
  onBehaviorChange: (value: string) => void;
  onOperationalChange: (value: string) => void;
  fieldClassName?: string;
  sectionClassName?: string;
  labelClassName?: string;
  descriptionClassName?: string;
}

function BehaviorHint() {
  return (
    <div className="space-y-2">
      <p className="font-medium">What to write here</p>
      <ul className="list-disc space-y-1 pl-4">
        <li>The tone it uses with you</li>
        <li>How and when it tells you about progress</li>
        <li>How it makes decisions</li>
        <li>What it should avoid</li>
      </ul>
      <p>Write what is true for every task, not just one.</p>
    </div>
  );
}

function OperationalHint() {
  return (
    <div className="space-y-2">
      <p className="font-medium">What to write here</p>
      <ul className="list-disc space-y-1 pl-4">
        <li>The steps it follows, in order</li>
        <li>The files or tools it looks at first</li>
        <li>What it checks before it hands work back</li>
        <li>How its results should look</li>
      </ul>
      <p>Write steps the agent can follow.</p>
    </div>
  );
}

export function AgentInstructionFields({
  behaviorInstructions,
  operationalInstructions,
  behaviorInputId,
  operationalInputId,
  onBehaviorChange,
  onOperationalChange,
  fieldClassName = 'min-h-[120px] resize-y',
  sectionClassName = 'space-y-2',
  labelClassName,
  descriptionClassName = 'text-xs text-[var(--omvra-color-text-secondary)]',
}: AgentInstructionFieldsProps) {
  return (
    <div className="space-y-4">
      <div className={sectionClassName}>
        <FieldHintTooltip
          htmlFor={behaviorInputId}
          label="Agent behaviour"
          hint={<BehaviorHint />}
          labelClassName={labelClassName}
        />
        <Textarea
          id={behaviorInputId}
          value={behaviorInstructions}
          onChange={(event) => onBehaviorChange(event.target.value)}
          placeholder="For example: Be brief. Ask before you change the plan."
          className={fieldClassName}
        />
      </div>

      <div className={sectionClassName}>
        <FieldHintTooltip
          htmlFor={operationalInputId}
          label="Operational instructions"
          hint={<OperationalHint />}
          labelClassName={labelClassName}
        />
        <Textarea
          id={operationalInputId}
          value={operationalInstructions}
          onChange={(event) => onOperationalChange(event.target.value)}
          placeholder="For example: Read the brief first. Check every link before you hand work back."
          className={fieldClassName}
        />
      </div>

      <p className={descriptionClassName}>
        The agent reads these with every task. If a task says something different, the task comes first.
      </p>
    </div>
  );
}
