import { NativeSelect } from './ui/native-select';
import { NativeCheckbox } from './ui/native-checkbox';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface RuntimePermissionField {
  name: string;
  type: string;
  title: string;
  description: string;
  required: boolean;
  defaultValue?: unknown;
  options?: unknown[];
}

export interface RuntimePermissionRequest {
  bindingId: string;
  turnId?: string;
  requestId: string | number;
  method: string;
  responseKind?: 'elicitation' | 'codex-approval' | 'acp-permission';
  serverName: string;
  mode: string;
  message: string;
  fields: RuntimePermissionField[];
  options?: Array<{ optionId: string; name: string; kind: string }>;
}

interface RuntimePermissionCardProps {
  requests: RuntimePermissionRequest[];
  busy?: boolean;
  getValue: (request: RuntimePermissionRequest, field: RuntimePermissionField) => unknown;
  isMissing: (request: RuntimePermissionRequest, field: RuntimePermissionField) => boolean;
  onValueChange: (request: RuntimePermissionRequest, field: RuntimePermissionField, value: unknown) => void;
  onRespond: (request: RuntimePermissionRequest, action: 'accept' | 'decline', optionId?: string) => void;
}

const requestValueKey = (request: RuntimePermissionRequest, fieldName: string) => `${String(request.requestId)}:${fieldName}`;

export function RuntimePermissionCard({ requests, busy = false, getValue, isMissing, onValueChange, onRespond }: RuntimePermissionCardProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const request = requests[selectedIndex] || requests[0];

  useEffect(() => {
    setSelectedIndex(current => Math.min(current, Math.max(0, requests.length - 1)));
  }, [requests.length]);

  if (!request) return null;
  const missingRequired = request.fields.some(field => isMissing(request, field));
  const hasMultiple = requests.length > 1;

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-card shadow-[0_1px_3px_rgba(15,23,42,0.06)]" aria-live="assertive">
      <div key={`${request.method}-${request.requestId}`} className="animate-in fade-in-0 slide-in-from-bottom-1 duration-200 p-4 transition-opacity">
        <div className="min-w-0">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-[var(--omvra-color-text-secondary)]">Needs your permission</div>
                <p className="mt-1 text-sm font-medium leading-5 text-[var(--omvra-color-text-heading)]">{request.message}</p>
              </div>
              {hasMultiple && <span className="shrink-0 text-[11px] font-medium text-[var(--omvra-color-text-muted)]">{selectedIndex + 1} / {requests.length}</span>}
            </div>
            {request.fields.length > 0 && <div className="mt-3 space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">{request.fields.map(field => {
              const value = getValue(request, field);
              return <label key={field.name} className="block text-xs text-[var(--omvra-color-text-body)]"><span className="font-medium">{field.title}{field.required ? ' *' : ''}</span>{field.description && <span className="ml-1 text-[var(--omvra-color-text-secondary)]">{field.description}</span>}
                {field.type === 'boolean'
                  ? <NativeCheckbox className="ml-2 align-middle" checked={Boolean(value)} onChange={event => onValueChange(request, field, event.target.checked)} />
                  : field.options?.length
                    ? <NativeSelect className="mt-1" value={String(value)} onChange={event => onValueChange(request, field, event.target.value)}> <option value="">Select…</option>{field.options.map(option => <option key={String(option)} value={String(option)}>{String(option)}</option>)}</NativeSelect>
                    : <Input className="mt-1" type={field.type === 'number' || field.type === 'integer' ? 'number' : 'text'} value={String(value)} onChange={event => onValueChange(request, field, event.target.value)} />}
              </label>;
            })}</div>}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-1">{hasMultiple && <><Button variant="ghost" size="icon-sm" type="button" aria-label="Previous permission request" disabled={busy || selectedIndex === 0} onClick={() => setSelectedIndex(current => Math.max(0, current - 1))}><ChevronLeft className="size-4" aria-hidden="true" /></Button><div className="flex items-center gap-1 px-1" aria-label={`Permission request ${selectedIndex + 1} of ${requests.length}`}>{requests.map((item, index) => <button key={`${item.method}-${item.requestId}`} type="button" aria-label={`Show permission request ${index + 1}`} aria-current={index === selectedIndex ? 'step' : undefined} onClick={() => setSelectedIndex(index)} className={`size-1.5 rounded-full transition-all ${index === selectedIndex ? 'bg-[light-dark(var(--color-slate-700),var(--omvra-color-text-body))] ring-2 ring-slate-300' : 'bg-slate-300 hover:bg-slate-500'}`} />)}</div><Button variant="ghost" size="icon-sm" type="button" aria-label="Next permission request" disabled={busy || selectedIndex === requests.length - 1} onClick={() => setSelectedIndex(current => Math.min(requests.length - 1, current + 1))}><ChevronRight className="size-4" aria-hidden="true" /></Button></>}</div>
        <div className="flex items-center gap-2">{request.responseKind === 'acp-permission' ? request.options?.map(option => {
          const allowed = option.kind.startsWith('allow_');
          return <Button variant={allowed ? 'primary' : 'tertiary'} size="sm" key={option.optionId} type="button" onClick={() => onRespond(request, allowed ? 'accept' : 'decline', option.optionId)} disabled={busy}>{option.name}</Button>;
        }) : <><Button variant="tertiary" size="sm" type="button" onClick={() => onRespond(request, 'decline')} disabled={busy}>Deny</Button><Button variant="primary" size="sm" type="button" onClick={() => onRespond(request, 'accept')} disabled={busy || missingRequired}>Allow</Button></>}</div>
      </div>
    </div>
  );
}

export { requestValueKey };
