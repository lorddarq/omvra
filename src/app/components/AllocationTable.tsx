import { useState, type ReactNode } from 'react';
import type { AllocationReport, AllocationRow, AllocationSide } from '../domain/allocationReport';
import { DropdownChevron } from './icons/DropdownChevron';
import { ContributorAvatar } from './PersonAvatar';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { Button } from './ui/button';

const COLUMNS = ['Contributor', 'Type', 'Estimated share', 'Tasks led', 'Helped on', 'Logged', 'Est. tokens'];

/** Agents dark, people light. Decorative: the shares are always next to it. */
export function SplitBar({ allocation, className = '' }: { allocation: AllocationReport; className?: string }) {
  return (
    <div className={`allocation-split ${className}`} aria-hidden="true">
      {allocation.agents.percent > 0 && <span data-kind="agentic" style={{ flexGrow: allocation.agents.percent }} />}
      {allocation.people.percent > 0 && <span data-kind="human" style={{ flexGrow: allocation.people.percent }} />}
    </div>
  );
}

/** Opens how the estimates were made. The report prints the same words. */
export function EstimateExplainer({ basis }: { basis: string[] }) {
  return (
    <Popover>
      <PopoverTrigger asChild><Button type="button" variant="link" className="allocation-explain">How this is estimated</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-96 space-y-2 text-[13px] leading-5" aria-label="How these figures are estimated">
        {basis.map(text => <p key={text}>{text}</p>)}
      </PopoverContent>
    </Popover>
  );
}

function Side({ side, rows }: { side: AllocationSide; rows: AllocationRow[] }) {
  return (
    <div className="allocation-side">
      <p className="allocation-side-label">
        {side.label}
        <span aria-hidden="true">{rows.slice(0, 6).map(row => <ContributorAvatar key={row.id} name={row.name} kind={row.kind} size="small" />)}</span>
      </p>
      <p><strong>{side.share}</strong> of contribution</p>
      <p>{side.detail}</p>
    </div>
  );
}

export function AllocationSummary({ allocation }: { allocation: AllocationReport }) {
  return (
    <div className="allocation-summary">
      <Side side={allocation.agents} rows={allocation.rows.filter(row => row.kind === 'agentic')} />
      <Side side={allocation.people} rows={allocation.rows.filter(row => row.kind === 'human')} />
      <div className="allocation-summary-note">
        <SplitBar allocation={allocation} />
        <p>Estimated from task size and complexity. Tokens are what each agent app reported.</p>
        <EstimateExplainer basis={allocation.basis} />
      </div>
    </div>
  );
}

export interface AllocationSection {
  id: string;
  title: string;
  /** Next to the title, such as a date and a status. */
  detail?: ReactNode;
  allocation: AllocationReport;
}

/** Who worked on what, one group per section. */
export function AllocationTable({ caption, sections }: { caption: string; sections: AllocationSection[] }) {
  const [closed, setClosed] = useState<string[]>([]);
  return (
    <div className="allocation-scroll">
      <table className="allocation-table">
        <caption className="sr-only">{caption}</caption>
        <thead><tr>{COLUMNS.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
        {sections.map(({ id, title, detail, allocation }) => {
          const isOpen = !closed.includes(id);
          return (
            <tbody key={id}>
              <tr className="allocation-section">
                <th scope="rowgroup" colSpan={COLUMNS.length}>
                  <div>
                    <button type="button" className="people-group-toggle" aria-expanded={isOpen} onClick={() => setClosed(isOpen ? [...closed, id] : closed.filter(item => item !== id))}>
                      <DropdownChevron className="people-group-chevron" />{title}
                    </button>
                    {detail}
                    <span className="allocation-section-crew">
                      {allocation.crew}{allocation.agents.count > 0 && ` · ${allocation.tokens.startsWith('≈') ? `${allocation.tokens} tokens` : `tokens ${allocation.tokens}`}`}
                    </span>
                    {allocation.hasShares && <><SplitBar allocation={allocation} /><span className="allocation-section-share">Agents {allocation.agents.share}</span></>}
                  </div>
                </th>
              </tr>
              {isOpen && allocation.rows.map(row => (
                <tr key={row.id}>
                  <th scope="row">
                    <span className="allocation-name">
                      <ContributorAvatar name={row.name} kind={row.kind} size="small" />
                      <span title={row.name}>{row.name}</span>
                      <span title={row.role}>{row.removed ? 'Removed' : row.role}</span>
                    </span>
                  </th>
                  <td>{row.type}</td>
                  <td>
                    <span className="allocation-share">
                      <span className="allocation-meter" aria-hidden="true"><span data-kind={row.kind} style={{ width: `${row.percent}%` }} /></span>{row.share}
                    </span>
                  </td>
                  <td>{row.led}</td><td>{row.helped}</td><td>{row.logged}</td><td>{row.tokens}</td>
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
