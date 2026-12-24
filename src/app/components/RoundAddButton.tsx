import { SquareAndPencilIcon } from './icons/SquareAndPencilIcon';
import { Button } from './ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

/** The round orange button at the end of a toolbar that adds what the view shows. */
export function RoundAddButton({ label, onClick, disabled }: { label: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="primary" size="round" onClick={onClick} disabled={disabled} aria-label={label}>
          <SquareAndPencilIcon className="size-5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
