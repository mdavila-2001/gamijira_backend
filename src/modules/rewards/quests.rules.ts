export type QuestCode = 'FIRST_TASK' | 'THREE_TASKS' | 'XP_100';

export interface QuestDefinition {
  code: QuestCode;
  title: string;
  metric: 'tasks' | 'xp';
  target: number;
  coins: number;
}

/** Catálogo fijo: lo que se mide sale de las tareas que sí dieron recompensa hoy. */
export const QUESTS: readonly QuestDefinition[] = [
  { code: 'FIRST_TASK', title: 'Completa tu primera tarea', metric: 'tasks', target: 1, coins: 15 },
  { code: 'THREE_TASKS', title: 'Completa 3 tareas', metric: 'tasks', target: 3, coins: 30 },
  { code: 'XP_100', title: 'Gana 100 XP', metric: 'xp', target: 100, coins: 40 },
];

export interface QuestMetrics {
  tasks: number;
  xp: number;
}

export interface QuestView {
  code: QuestCode;
  title: string;
  current: number;
  target: number;
  coins: number;
  done: boolean;
  claimed: boolean;
  claimable: boolean;
}

export const findQuest = (code: string): QuestDefinition | undefined => QUESTS.find((q) => q.code === code);

export const questProgress = (quest: QuestDefinition, metrics: QuestMetrics, claimed: boolean): QuestView => {
  const value = metrics[quest.metric];
  const done = value >= quest.target;
  return {
    code: quest.code,
    title: quest.title,
    current: Math.min(value, quest.target),
    target: quest.target,
    coins: quest.coins,
    done,
    claimed,
    claimable: done && !claimed,
  };
};

export const questsView = (metrics: QuestMetrics, claimedCodes: ReadonlySet<string>): QuestView[] =>
  QUESTS.map((quest) => questProgress(quest, metrics, claimedCodes.has(quest.code)));
