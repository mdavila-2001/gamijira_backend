import { describe, expect, it } from 'vitest';
import { companionMood, MoodInput } from './companion.rules.js';

describe('companionMood', () => {
  const base: MoodInput = { restDayActive: false, completedToday: 0, pendingToday: 0, stagnantCount: 0, focusActive: false };
  const mood = (over: Partial<MoodInput>) => companionMood({ ...base, ...over });

  it('sin nada que reportar está en calma', () => {
    expect(mood({})).toBe('CALM');
    expect(mood({ pendingToday: 3 })).toBe('CALM');
  });
  it('completar algo hoy lo pone contento', () => {
    expect(mood({ completedToday: 1, pendingToday: 2 })).toBe('HAPPY');
  });
  it('con tareas estancadas está cansado', () => {
    expect(mood({ stagnantCount: 2 })).toBe('TIRED');
    expect(mood({ stagnantCount: 1, completedToday: 1, pendingToday: 1 })).toBe('TIRED');
  });
  it('un enfoque activo lo pone concentrado, por encima del cansancio', () => {
    expect(mood({ focusActive: true })).toBe('FOCUSED');
    expect(mood({ focusActive: true, stagnantCount: 4 })).toBe('FOCUSED');
  });
  it('todo cumplido hoy lo manda a descansar, por encima de TIRED y FOCUSED', () => {
    expect(mood({ completedToday: 3, pendingToday: 0 })).toBe('RESTING');
    expect(mood({ completedToday: 3, pendingToday: 0, stagnantCount: 2, focusActive: true })).toBe('RESTING');
  });
  it('sin completar nada, "no hay pendientes" no cuenta como todo cumplido', () => {
    expect(mood({ completedToday: 0, pendingToday: 0 })).toBe('CALM');
  });
  it('un día de descanso activo gana a todo lo demás', () => {
    expect(mood({ restDayActive: true, focusActive: true, stagnantCount: 5, completedToday: 1, pendingToday: 3 })).toBe('RESTING');
  });
});
