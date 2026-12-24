import { useCallback, useRef } from 'react';
import { assignTasks, releaseTasks } from '../domain/people.ts';
import type { Person, StatusColumn, Task } from '../types.ts';
import { withAgentPreferences, type AgentPreferences } from '../utils/agentPreferences.ts';

export type PersonUpdates = Pick<Person, 'name' | 'role' | 'kind' | 'agentInstructions' | 'agentOperationalInstructions' | 'availableForSubagentDelegation'> & AgentPreferences;

interface UsePeopleActionsOptions {
  people: Person[];
  statusColumns: StatusColumn[];
  setPeople: React.Dispatch<React.SetStateAction<Person[]>>;
  setTasks: React.Dispatch<React.SetStateAction<Task[]>>;
}

export function usePeopleActions({
  setPeople,
  setTasks,
  people,
  statusColumns,
}: UsePeopleActionsOptions) {
  const latest = useRef({ people, statusColumns });
  latest.current = { people, statusColumns };
  /** Returns the id of the new person. */
  const addPerson = useCallback((personData: Omit<Person, 'id'>): string => {
    const newPerson = withAgentPreferences<Person>({
      // Several can be added in the same millisecond, when agents are imported.
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: personData.name,
      role: personData.role,
      kind: personData.kind === 'agentic' ? 'agentic' : 'human',
      avatar: personData.avatar,
      agentInstructions: personData.kind === 'agentic' ? personData.agentInstructions?.trim() || undefined : undefined,
      agentOperationalInstructions: personData.kind === 'agentic' ? personData.agentOperationalInstructions?.trim() || undefined : undefined,
      availableForSubagentDelegation: personData.kind === 'agentic' && personData.availableForSubagentDelegation === true,
    }, personData);
    setPeople(prevPeople => [...prevPeople, newPerson]);
    return newPerson.id;
  }, [setPeople]);

  /**
   * Removes a person and, if asked, hands their unfinished tasks to someone else.
   * Both lists are set in the same update, so they are saved in one write: it
   * stores all of it or none of it. Returns false, with nothing changed, when
   * either person is no longer there.
   */
  const deletePerson = useCallback((personId: string, handOverTo?: string): boolean => {
    const removed = latest.current.people.find(person => person.id === personId);
    const receiverExists = latest.current.people.some(person => person.id === handOverTo && person.id !== personId);
    if (!removed || (handOverTo && !receiverExists)) return false;
    const handover = handOverTo ? { toPersonId: handOverTo, columns: latest.current.statusColumns } : undefined;
    setPeople(previous => previous.filter(person => person.id !== personId));
    setTasks(previous => releaseTasks(previous, removed, handover));
    return true;
  }, [setPeople, setTasks]);

  const assignTasksToPerson = useCallback((taskIds: string[], personId: string) => {
    if (!latest.current.people.some(person => person.id === personId)) return;
    setTasks(previous => assignTasks(previous, taskIds, personId, latest.current.people));
  }, [setTasks]);

  const updatePerson = useCallback((
    personId: string,
    updates: PersonUpdates
  ) => {
    setPeople(prevPeople => prevPeople.map(p => {
      if (p.id !== personId) return p;
      const nextKind = updates.kind === 'agentic' ? 'agentic' : 'human';
      return withAgentPreferences<Person>({
        ...p,
        ...updates,
        kind: nextKind,
        agentInstructions: nextKind === 'agentic' ? updates.agentInstructions?.trim() || undefined : undefined,
        agentOperationalInstructions: nextKind === 'agentic' ? updates.agentOperationalInstructions?.trim() || undefined : undefined,
        availableForSubagentDelegation: nextKind === 'agentic' && updates.availableForSubagentDelegation === true,
      }, updates);
    }));
  }, [setPeople]);

  const reorderPeople = useCallback((reorderedPeople: Person[]) => {
    setPeople(reorderedPeople);
  }, [setPeople]);

  return {
    addPerson,
    deletePerson,
    assignTasksToPerson,
    updatePerson,
    reorderPeople,
  };
}
