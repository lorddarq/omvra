import { useId, useMemo, useState } from 'react';
import { exportPdfDocument } from '../../utils/pdfExport';
import type { ReportOptions, ReportSetup } from '../../utils/reportOptions';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Label } from '../ui/label';
import { NativeCheckbox } from '../ui/native-checkbox';
import { NativeSelect } from '../ui/native-select';
import { DialogSurface, DialogSurfaceBody, DialogSurfaceFooter, DialogSurfaceHeader } from './DialogSurface';

/** Chooses what goes in a report. The preview is the same document as the PDF. */
export function ReportDialog({ setup, initialCovers = 'all', onClose }: { setup: ReportSetup; initialCovers?: string; onClose: () => void }) {
  const [options, setOptions] = useState<ReportOptions>({ covers: initialCovers, include: setup.include.filter(item => !item.off).map(item => item.id), names: true });
  const [isExporting, setIsExporting] = useState(false);
  const id = useId();
  const html = useMemo(() => setup.buildHtml(options), [options, setup]);
  const fileName = setup.fileName(options);
  const set = (changes: Partial<ReportOptions>) => setOptions(previous => ({ ...previous, ...changes }));
  const exportPdf = async () => {
    setIsExporting(true);
    try {
      await exportPdfDocument({ html, defaultFileName: fileName, entityLabel: setup.entityLabel });
      onClose();
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogSurface className="w-[50rem]" aria-describedby={undefined}>
        <DialogSurfaceHeader title={setup.title} onClose={onClose} />
        <DialogSurfaceBody className="report-body">
          <div className="report-options">
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-covers`}>Covers</Label>
              <NativeSelect id={`${id}-covers`} className="w-full" value={options.covers} onChange={event => set({ covers: event.target.value })}>
                {setup.covers.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </NativeSelect>
            </div>
            <fieldset>
              <legend>Include</legend>
              {setup.include.map(item => (
                <label key={item.id} className="report-choice">
                  <NativeCheckbox
                    checked={options.include.includes(item.id)}
                    onChange={event => set({ include: event.target.checked ? [...options.include, item.id] : options.include.filter(value => value !== item.id) })}
                  />
                  {item.label}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Contributors</legend>
              {([[true, 'Name each one', setup.namesDetail], [false, 'Totals only', setup.totalsDetail]] as const).map(([names, label, detail]) => (
                <label key={label} className="report-choice">
                  <input type="radio" className="omvra-radio" name={`${id}-names`} checked={options.names === names} onChange={() => set({ names })} />
                  <span>{label}<span className="report-choice-detail">{detail}</span></span>
                </label>
              ))}
            </fieldset>
          </div>
          <ReportPreview html={html} />
        </DialogSurfaceBody>
        <DialogSurfaceFooter className="items-center">
          <p className="person-dialog-load">Saves as {fileName}</p>
          <Button type="button" variant="tertiary" onClick={onClose}>Cancel</Button>
          <Button type="button" variant="primary" disabled={isExporting || !window.electron?.tasks?.exportPdf} onClick={() => { void exportPdf(); }}>{isExporting ? 'Exporting…' : 'Export PDF'}</Button>
        </DialogSurfaceFooter>
      </DialogSurface>
    </Dialog>
  );
}

/** Shown at half size. Without permissions it runs no scripts and opens nothing. */
export function ReportPreview({ html }: { html: string }) {
  return <div className="report-preview"><iframe title="Preview of the report" sandbox="" srcDoc={html} tabIndex={-1} /></div>;
}
