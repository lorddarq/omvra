import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveViewType } from '../hooks/useViewState.ts';
import { sanitizeTimelineLayoutState, sanitizeViewStates } from './uiState.ts';

test('sanitizeTimelineLayoutState clamps width and preserves numeric month widths', () => {
  const result = sanitizeTimelineLayoutState({
    leftColWidth: 999,
    monthWidths: {
      '2026-6': 320,
      invalid: 'oops',
    },
  });

  assert.equal(result.leftColWidth, 420);
  assert.deepEqual(result.monthWidths, {
    '2026-6': 320,
  });
  assert.equal(result.showCompleted, false);

  assert.equal(sanitizeTimelineLayoutState({ showCompleted: true }).showCompleted, true);
});

test('a saved view name from this or an earlier release opens the right view', () => {
  for (const view of ['notifications', 'timeline', 'calendar', 'kanban', 'roadmap', 'projects', 'people', 'agents', 'loops']) assert.equal(resolveViewType(view), view);
  assert.equal(resolveViewType('milestones'), 'roadmap');
  assert.equal(resolveViewType('workflows'), 'loops');
  for (const value of ['dashboard', 'constructor', '', null, 3, undefined]) assert.equal(resolveViewType(value), undefined);
});

test('sanitizeViewStates falls back to defaults for invalid payloads', () => {
  const result = sanitizeViewStates({
    timeline: { mode: 'people', scrollLeft: 120, collapsedSwimlanes: ['lane-1'] },
    kanban: { scrollTop: 48 },
    roadmap: null,
  });

  assert.equal(result.timeline.mode, 'people');
  assert.equal(result.timeline.scrollLeft, 120);
  assert.deepEqual(result.timeline.collapsedSwimlanes, ['lane-1']);
  assert.equal(result.kanban.scrollTop, 48);
  assert.equal(result.roadmap.scrollLeft, 0);
});

test('the calendar keeps a valid mode and day, and falls back to the current week', () => {
  const calendar = (value: unknown) => sanitizeViewStates({ calendar: value }).calendar;
  assert.deepEqual(calendar({ mode: 'month', date: '2028-02-29' }), { mode: 'month', date: '2028-02-29' });
  for (const value of [undefined, {}, { mode: 'day', date: '2026-02-30' }, { date: 5 }]) assert.deepEqual(calendar(value), { mode: 'week', date: '' });
});

test('fresh UI hydration discards the old timeline offset but preserves other view state', async () => {
  const previousWindow = globalThis.window;
  Object.assign(globalThis, { window: { electron: { storeGetMany: async () => ({
    omvra_viewstate_timeline: { scrollLeft: 9000, mode: 'people', collapsedSwimlanes: ['lane-1'] },
    omvra_viewstate_calendar: { mode: 'month', date: '2026-03-09' },
    omvra_viewstate_kanban: { scrollLeft: 123, scrollTop: 48 },
  }) } } });
  try {
    const { loadUiStateSnapshot } = await import('./uiState.ts');
    const { viewStates } = await loadUiStateSnapshot([], []);
    assert.equal(viewStates.timeline.scrollLeft, 0);
    assert.equal(viewStates.timeline.mode, 'people');
    assert.deepEqual(viewStates.timeline.collapsedSwimlanes, ['lane-1']);
    assert.equal(viewStates.kanban.scrollLeft, 123);
    assert.deepEqual(viewStates.calendar, { mode: 'month', date: '2026-03-09' });
  } finally {
    Object.assign(globalThis, { window: previousWindow });
  }
});
