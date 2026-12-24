import { Button } from './ui/button';
import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import type { GoalTemplate } from '../data/goalTemplates.ts';
import { AwardCertificateIcon } from './icons/AwardCertificateIcon';
import { DropdownChevron } from './icons/DropdownChevron';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

type GoalTemplatesPopoverProps = {
  templates: GoalTemplate[];
  disabled?: boolean;
  onSelect: (template: GoalTemplate) => void;
};

export function GoalTemplatesPopover({ templates, disabled = false, onSelect }: GoalTemplatesPopoverProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className="relative w-fit h-fit shrink-0">
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button variant="ghost" className="relative px-2"
                type="button"
                disabled={disabled}
                aria-label="Add a goal template"
              >
                <span className="flex items-center justify-center"><AwardCertificateIcon className="size-3.5 text-[var(--omvra-color-text-secondary)]" /></span>
                <DropdownChevron />
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4}>Start from a goal template</TooltipContent>
        </Tooltip>
      </div>
      <PopoverContent align="center" sideOffset={8} className="w-80 p-2">
        <div className="px-2.5 pb-2 pt-1">
          <p className="text-xs font-semibold text-[var(--omvra-color-text-heading)]">Start from a template</p>
          <p className="mt-0.5 text-[11px] leading-4 text-[var(--omvra-color-text-secondary)]">Add a ready-to-shape workflow to the canvas.</p>
        </div>
        <div className="max-h-[min(28rem,calc(100vh-10rem))] space-y-0.5 overflow-auto">
          {templates.map(template => (
            <button
              key={template.id}
              type="button"
              onClick={() => { onSelect(template); setOpen(false); }}
              className="omvra-menu-item group items-start"
            >
              <span className="mt-0.5 size-2 shrink-0 rounded-full" style={{ backgroundColor: template.color }} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-[var(--omvra-color-text-heading)]">{template.title}</span>
                <span className="mt-0.5 block text-[11px] leading-4 text-[var(--omvra-color-text-secondary)]">{template.description}</span>
              </span>
              <ArrowUpRight className="mt-0.5 size-3.5 shrink-0 text-slate-300 transition-colors group-hover:text-slate-600" aria-hidden="true" />
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
