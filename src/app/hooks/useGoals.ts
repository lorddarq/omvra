import { useEffect, useState } from 'react';
import type { GoalRecord } from '../types.ts';

/** Goals can run agents too. Read at the start, and again when `revision` changes. */
export function useGoals(revision = ''): GoalRecord[] {
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  useEffect(() => {
    let isCurrent = true;
    void window.electron?.storeGet?.('omvra.goals.v1').then(stored => {
      if (isCurrent && Array.isArray(stored)) setGoals(stored as GoalRecord[]);
    }).catch(() => {}); // Without them a Goal's session is only missing its name.
    return () => { isCurrent = false; };
  }, [revision]);
  return goals;
}
