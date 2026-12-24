import { useCallback, useRef } from 'react';
import type { Person, Task } from '../types.ts';
import { withAgentPreferences, type AgentPreferences } from '../utils/agentPreferences.ts';

export type PersonUpdates = Pick<Person, 'name' | 'role' | 'kind' | 'agentInstructions' | 'agentOperationalInstructions' | 'availableForSubagentDelegation'> & AgentPreferences;

interface UsePeopleActionsOptions {
  people: Person[];
  setPeople: React.Dispatch<React.SetStateAction<Person[]>>;
  setTasks: React.Dispatch<React.SetStateAction<Task[]>>;
}

/** Unassigns a removed person, but keeps who they were for past figures. */
export function removePersonFromTask(task: Task, personId: string, person?: Person): Task {
  const led = task.assigneeId === personId;
  const helped = task.collaboration?.contributions.some(item => item.personId === personId);
  if (!led && !helped) return task;
  const former = person && { id: person.id, name: person.name, role: person.role, kind: person.kind === 'agentic' ? 'agentic' as const : 'human' as const, led };
  return {
    ...task,
    ...(led ? { assigneeId: undefined } : {}),
    ...(former ? { formerContributors: [...(task.formerContributors || []).filter(item => item.id !== personId), former] } : {}),
  };
}

export function usePeopleActions({
  setPeople,
  setTasks,
  people,
}: UsePeopleActionsOptions) {
  const peopleRef = useRef(people);
  peopleRef.current = people;
  const addPerson = useCallback((personData: Omit<Person, 'id'>) => {
    const newPerson = withAgentPreferences<Person>({
      id: Date.now().toString(),
      name: personData.name,
      role: personData.role,
      kind: personData.kind === 'agentic' ? 'agentic' : 'human',
      avatar: personData.avatar,
      agentInstructions: personData.kind === 'agentic' ? personData.agentInstructions?.trim() || undefined : undefined,
      agentOperationalInstructions: personData.kind === 'agentic' ? personData.agentOperationalInstructions?.trim() || undefined : undefined,
      availableForSubagentDelegation: personData.kind === 'agentic' && personData.availableForSubagentDelegation === true,
    }, personData);
    setPeople(prevPeople => [...prevPeople, newPerson]);
  }, [setPeople]);

  const deletePerson = useCallback((personId: string) => {
    const removed = peopleRef.current.find(person => person.id === personId);
    setPeople(prevPeople => prevPeople.filter(p => p.id !== personId));
    setTasks(prevTasks => prevTasks.map(task => removePersonFromTask(task, personId, removed)));
  }, [setPeople, setTasks]);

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
    updatePerson,
    reorderPeople,
  };
}
