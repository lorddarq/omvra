import { NativeSelect } from '../ui/native-select';
import { useEffect, useRef, useState } from 'react';
import type { RetentionPolicy } from '../../../../electron/services/agent-work-repository.cjs';
import type { DataPolicyAction, DataPolicyResult, DataPolicyStatus, PolicyPreview } from '../../../../electron/services/agent-work-maintenance.cjs';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { SettingsCard, SettingsFacts, SettingsField, SettingsFigures, SettingsIntro, SettingsPage } from './SettingsLayout';
import { Switch } from '../ui/switch';
import { Dialog } from '../ui/dialog';
import { DialogSurface, DialogSurfaceBody, DialogSurfaceFooter, DialogSurfaceHeader } from '../dialogs/DialogSurface';

type LimitKey = Exclude<keyof RetentionPolicy, 'automatic'>;
const groups: Array<{ title: string; fields: Array<[LimitKey, string]>; hint?: string }> = [
  { title: 'Sessions & turns', fields: [['sessionDays', 'Keep for'], ['sessions', 'Closed sessions'], ['turns', 'Finished turns']] },
  { title: 'Runtime events', fields: [['eventDays', 'Keep for'], ['events', 'Total events'], ['eventsPerSession', 'Per session']] },
  { title: 'Notifications', fields: [['notificationDays', 'Keep for'], ['notifications', 'Notification limit']] },
  { title: 'Work summaries', fields: [['summaryDays', 'Keep for'], ['projections', 'Summary limit']], hint: 'Cannot be kept longer than session history.' },
];
const bytes=(n:number)=>n<1024?`${n} B`:n<1048576?`${(n/1024).toFixed(1)} KB`:`${(n/1048576).toFixed(2)} MB`;
const count=(n:number)=>n.toLocaleString();
const time=(n:number|null|undefined)=>n ? new Date(n).toLocaleString() : 'Not yet';
const names:Record<string,string>={sessions:'Sessions',turns:'Turns',events:'Runtime events',notifications:'Notifications',work_projections:'Work summaries',delivery_state:'Delivery cursors',summaries:'Turn summaries cleared'};
function unwrap<T>(result:DataPolicyResult<T>):T { if(result.ok===false) throw new Error(result.error);return result.value; }
const errorText=(error:unknown)=> {
  const code=error instanceof Error?error.message:'';
  return code==='AGENT_WORK_PREVIEW_STALE' ? 'The policy or preview changed. Review a fresh estimate before confirming.'
    : code==='INVALID_RETENTION_POLICY'||code==='INVALID_AGENT_WORK_NUMBER' ? 'Check the retention values. Summaries cannot outlive session history, and per-session events cannot exceed the workspace limit.'
    : code==='AGENT_WORK_MAINTENANCE_BUSY' ? 'A data operation is already running. Wait or cancel it before trying again.'
    : `Data operation failed${/^[A-Z_]+$/.test(code)?` (${code})`:''}. Refresh to try again.`;
};

export function DataPoliciesSettings() {
  const api=window.electron?.agentWork;
  const [status,setStatus]=useState<DataPolicyStatus|null>(null);
  const [draft,setDraft]=useState<RetentionPolicy|null>(null);
  const [preview,setPreview]=useState<PolicyPreview|null>(null);
  const [busy,setBusy]=useState(false), [error,setError]=useState('');
  const actionLock=useRef(false), mounted=useRef(true), trigger=useRef<HTMLButtonElement|null>(null);
  async function refresh(reset=false) {
    if(!api) return;
    const value=unwrap(await api.status());
    if(mounted.current) {setStatus(value);setDraft(current=>reset||!current?value.metrics.policy:current);}
  }
  useEffect(()=>{mounted.current=true;void refresh().catch(e=>setError(errorText(e)));return()=>{mounted.current=false;};},[api]);
  const running=status?.operation?.status==='running';
  useEffect(()=>{
    if(!running || !api) return;
    let cancelled=false;
    let timer:ReturnType<typeof setTimeout>;
    const poll=async()=>{
      try { const next=unwrap(await api.status());if(!cancelled) {setStatus(next);if(next.operation?.action==='policy'&&next.operation.status==='completed')setDraft(next.metrics.policy);} }
      catch(e) {if(!cancelled)setError(errorText(e));}
      if(!cancelled)timer=setTimeout(poll,500);
    };
    timer=setTimeout(poll,500);
    return()=>{cancelled=true;clearTimeout(timer);};
  },[running,api]);
  async function perform(action:()=>Promise<void>) {
    if(actionLock.current) return;
    actionLock.current=true;setBusy(true);setError('');
    try {await action();}catch(e){if(mounted.current)setError(errorText(e));}
    finally {actionLock.current=false;if(mounted.current)setBusy(false);}
  }
  const requestPreview=(action:DataPolicyAction)=>perform(async()=>{
    if(!api || !draft)return;
    setPreview(unwrap(await api.preview({action,...(action==='policy'?{policy:draft}:{})})));
  });
  const intro={title:'Data policies',description:'Choose how long to keep local agent history. Active and recovery-critical snapshots stay protected.'};
  if(!api)return <SettingsPage {...intro}><p className="omvra-notice omvra-notice--sm omvra-tone-neutral">Available in the desktop app.</p></SettingsPage>;
  const m=status?.metrics,op=status?.operation,locked=busy||running;
  const stateText=running?'Busy':op?.status==='failed'?'Failed':op?.status==='deferred'?'Deferred':'Idle';
  const { delivery_state: _cursors, ...counts } = m?.counts ?? {} as Record<string, number>;
  return <SettingsPage {...intro}>
    {error&&!preview&&<p role="alert" className="omvra-notice omvra-notice--sm omvra-tone-danger">{error}</p>}
    {!draft||!m ? <SettingsCard actions={<Button type="button" variant="tertiary" onClick={()=>void perform(()=>refresh())} disabled={busy}>Retry</Button>}><p role="status" className="omvra-hint">{error?'Data policies could not be loaded.':'Loading data policies…'}</p></SettingsCard> : <>
      <form className="settings-page" onSubmit={e=>{e.preventDefault();void requestPreview('policy');}}>
        {groups.map(({title,fields,hint})=><SettingsCard key={title} title={title}>
          <div className="settings-fields" style={{'--settings-columns':fields.length} as React.CSSProperties}>
            {fields.map(([key,label])=><SettingsField key={key} label={label} htmlFor={`data-policy-${key}`}>
              {key.endsWith('Days') ? <NativeSelect id={`data-policy-${key}`} disabled={locked} value={draft[key]} onChange={e=>setDraft({...draft,[key]:Number(e.target.value)})}>{[...new Set([1,7,30,90,draft[key]])].sort((x,y)=>x-y).map(day=><option key={day} value={day}>{day===1?'1 day':`${day} days`}</option>)}</NativeSelect>
                : <Input id={`data-policy-${key}`} type="number" disabled={locked} required min={1} max={status!.defaults[key]*10} step={1} value={Number.isNaN(draft[key])?'':draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.valueAsNumber})}/>}
            </SettingsField>)}
          </div>
          {hint&&<p className="omvra-hint">{hint}</p>}
        </SettingsCard>)}
        <SettingsCard tone="plain" actions={<>
          <Button type="button" variant="tertiary" disabled={locked} onClick={()=>setDraft(status!.defaults)}>Reset to defaults</Button>
          <Button type="submit" variant="primary" disabled={locked} onClick={e=>{trigger.current=e.currentTarget;}}>Review changes</Button>
        </>}>
          <div className="settings-card-heading">
            <div className="min-w-0 flex-1"><label htmlFor="data-policy-automatic">Automatic maintenance</label><p>When off, ingestion limits and storage-pressure protection remain active.</p></div>
            <Switch id="data-policy-automatic" disabled={locked} checked={draft.automatic} onCheckedChange={automatic=>setDraft({...draft,automatic})}/>
          </div>
          <p className="omvra-hint">Each limit can be up to ten times its default. Your tasks and provider-owned history are not changed.</p>
        </SettingsCard>
      </form>

      <SettingsIntro title="Maintenance" description={m.policy.automatic?'Automatic checks run while Omvra is idle.':'Automatic checks are off. Prune or compact when you need to.'}/>
      <SettingsCard title="Current policy">
        <SettingsFacts facts={[
          ['Automatic maintenance',m.policy.automatic?'On':'Off'],
          ['Sessions',`${m.policy.sessionDays} days / ${count(m.policy.sessions)}`],
          ['Turns',count(m.policy.turns)],
          ['Runtime events',`${m.policy.eventDays} days / ${count(m.policy.events)}`],
          ['Notifications',`${m.policy.notificationDays} days / ${count(m.policy.notifications)}`],
          ['Work summaries',`${m.policy.summaryDays} days / ${count(m.policy.projections)}`],
          ['Policy version',m.policyVersion],
        ]}/>
      </SettingsCard>
      <SettingsCard title="Stored records">
        <SettingsFigures figures={Object.entries(counts).map(([key,n])=>[names[key]||key,count(n)])}/>
        <p className="omvra-hint">{m.protectedRecords.count} protected {m.protectedRecords.count===1?'session':'sessions'}, about {bytes(m.protectedRecords.estimatedBytes)}.{m.protectedRecords.oldest?` Oldest: ${time(m.protectedRecords.oldest)}.`:''} Active, reusable and interrupted sessions keep recovery records. Historical event detail can still expire.</p>
      </SettingsCard>
      <SettingsCard title="Database">
        <SettingsFacts facts={[
          ['State',op?.reason?`${stateText}: ${op.reason}`:stateText],
          ['Size',bytes(m.databaseBytes)],
          ['WAL',bytes(m.walBytes)],
          ['Free pages',bytes(m.freeBytes)],
          ['Engine',`${m.driver} · SQLite ${m.sqliteVersion} · Node ${m.nodeVersion}`],
          ['Schema',m.schemaVersion],
          ['Last prune',m.maintenance.lastPrune?`${time(m.maintenance.lastPrune)} · ${m.maintenance.pruneDurationMs} ms · ${m.maintenance.deletedRows} rows deleted`:'Not yet'],
          ['Last checkpoint',time(m.maintenance.lastCheckpoint?.at)],
          ['Last compaction',time(m.maintenance.lastCompaction?.at)],
          ['Queue',`${m.queue.depth} commands / ${bytes(m.queue.bytes)}`],
          ['Queue history',`${m.queue.coalescedCommands} merged, ${m.queue.rejectedCommands} rejected`],
          ['Last storage error',m.queue.lastError?.code||m.maintenance.lastError?.code||'None'],
        ]}/>
      </SettingsCard>
      <SettingsCard tone="plain" title="Maintenance actions" description="Pruning removes eligible history. Compacting returns free pages to disk." actions={<>
        {running&&op&&op.action!=='policy'&&<Button type="button" variant="tertiary" disabled={busy||op.cancelRequested} onClick={()=>void perform(async()=>{unwrap(await api.cancel(op.id));await refresh();})}>{op.cancelRequested?'Stopping after current batch…':'Cancel operation'}</Button>}
        <Button type="button" variant="tertiary" disabled={busy} onClick={()=>void perform(()=>refresh())}>Refresh</Button>
        <Button type="button" variant="tertiary" disabled={locked} onClick={e=>{trigger.current=e.currentTarget;void requestPreview('compact');}}>Compact database</Button>
        <Button type="button" variant="destructive-subtle" disabled={locked} onClick={e=>{trigger.current=e.currentTarget;void requestPreview('prune');}}>Prune now</Button>
      </>}>
        <p role="status" className="omvra-hint empty:hidden">{op&&`${op.action==='policy'?'Policy update':op.action==='prune'?'Pruning':'Compaction'}: ${op.status}. ${op.batches} batches, ${op.deletedRows} rows deleted, ${op.summariesCleared} summaries cleared, ${bytes(op.reclaimedBytes)} reclaimed.${op.error?` Error: ${op.error}.`:''}`}</p>
      </SettingsCard>
    </>}
    <Dialog open={!!preview} onOpenChange={open=>{if(!open&&!busy)setPreview(null);}}>
      <DialogSurface nested tint={preview?.action==='compact'?'info':'danger'} className="w-[516px]" onCloseAutoFocus={e=>{e.preventDefault();trigger.current?.focus();}}>
        <DialogSurfaceHeader
          title={preview?.action==='compact'?'Compact database?':preview?.action==='policy'?'Apply data policy?':'Prune agent history?'}
          description={preview?.action==='compact'?'This only gives free space back to your disk. No history is deleted. It waits until nothing is being saved.':'History older than your limits is deleted for good. Sessions that are active, reusable or need recovery are kept.'}
          onClose={()=>setPreview(null)} closeDisabled={busy}
        />
        <DialogSurfaceBody className="space-y-3 text-xs text-[var(--omvra-color-text-body)]">
          {preview&&<>
            <table className="w-full text-left">
              <thead><tr className="text-[var(--omvra-color-text-secondary)]"><th scope="col" className="pb-2 font-medium">Type</th><th scope="col" className="pb-2 text-right font-medium">Status</th></tr></thead>
              <tbody>{[
                ['Automatic maintenance',preview.policy.automatic?'On':'Off'],['Event history',`${preview.policy.eventDays} days`],['Session history',`${preview.policy.sessionDays} days`],
                ['Notifications',`${preview.policy.notificationDays} days`],['Summaries',`${preview.policy.summaryDays} days`],
                ...(preview.action==='compact'?[]:Object.entries(preview.eligible).map(([k,n])=>[`${names[k]||k} to delete`,String(n)])),
              ].map(([label,value])=><tr key={label} className="border-t border-[var(--omvra-color-border-subtle)]"><th scope="row" className="py-1.5 font-normal">{label}</th><td className="py-1.5 text-right font-medium tabular-nums">{value}</td></tr>)}</tbody>
            </table>
            <div className="space-y-1 rounded-xl bg-[var(--omvra-color-surface-subtle)] p-3 leading-4 text-[var(--omvra-color-text-secondary)]">
              <p>Policy version {preview.policyVersion}. This estimate expires at {time(preview.expiresAt)}.</p>
              <p>About {bytes(preview.estimatedBytes)} can be {preview.action==='compact'?'given back':'deleted'}. The real figure can differ.</p>
              <p>{preview.protectedRecords.count} protected sessions are kept, about {bytes(preview.protectedRecords.estimatedBytes)}. {preview.protectedRecords.reason}</p>
              {Object.keys(preview.protectedRecords.categories).length>0&&<p>{Object.entries(preview.protectedRecords.categories).map(([k,n])=>`Protected ${(names[k]||k).toLowerCase()}: ${n}`).join(' · ')}</p>}
            </div>
          </>}
          {error&&<p role="alert" className="omvra-notice omvra-notice--sm omvra-tone-danger">{error}</p>}
        </DialogSurfaceBody>
        <DialogSurfaceFooter><Button variant="tertiary" disabled={busy} onClick={()=>setPreview(null)}>Keep current data</Button><Button variant={preview?.action==='compact'?'primary':'destructive'} disabled={busy} onClick={e=>{e.preventDefault();void perform(async()=>{
          if(!preview)return;
          try {const operation=unwrap(await api.execute(preview.id));setStatus(s=>s?{...s,operation}:s);setPreview(null);await refresh(operation.action==='policy'&&operation.status==='completed');}
          catch(e) {if(e instanceof Error&&e.message==='AGENT_WORK_PREVIEW_STALE') {setPreview(unwrap(await api.preview({action:preview.action,...(preview.action==='policy'?{policy:preview.policy}:{})})));}throw e;}
        });}}>{busy?'Starting…':'Confirm'}</Button></DialogSurfaceFooter>
      </DialogSurface>
    </Dialog>
  </SettingsPage>;
}
