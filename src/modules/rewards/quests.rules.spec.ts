import { describe, expect, it } from 'vitest';
import { findQuest, QUESTS, questsView } from './quests.rules.js';

describe('questsView', () => {
  it('sin progreso ninguna misión está cumplida', () => {
    const view = questsView({ tasks: 0, xp: 0 }, new Set());
    expect(view.map((q) => q.done)).toEqual([false, false, false]);
    expect(view).toHaveLength(QUESTS.length);
  });
  it('una tarea cumple la primera y marca 1 de 3 en la segunda', () => {
    const [first, three] = questsView({ tasks: 1, xp: 50 }, new Set());
    expect(first).toMatchObject({ done: true, claimable: true, current: 1 });
    expect(three).toMatchObject({ done: false, current: 1, target: 3 });
  });
  it('el progreso no supera la meta', () => {
    const xp = questsView({ tasks: 9, xp: 900 }, new Set()).find((q) => q.code === 'XP_100');
    expect(xp).toMatchObject({ current: 100, target: 100, done: true });
  });
  it('una misión reclamada deja de ser reclamable', () => {
    const first = questsView({ tasks: 2, xp: 0 }, new Set(['FIRST_TASK'])).find((q) => q.code === 'FIRST_TASK');
    expect(first).toMatchObject({ done: true, claimed: true, claimable: false });
  });
});

describe('findQuest', () => {
  it('encuentra por código y devuelve undefined si no existe', () => {
    expect(findQuest('XP_100')?.coins).toBe(40);
    expect(findQuest('NOPE')).toBeUndefined();
  });
});
