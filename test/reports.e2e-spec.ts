import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ActivityType } from '../src/common/enums/activity-type.enum.js';
import { LogStatus } from '../src/common/enums/log-status.enum.js';
import { ProjectRole } from '../src/common/enums/project-role.enum.js';
import { RecurrenceFrequency } from '../src/common/enums/recurrence-frequency.enum.js';
import { ActivityLog } from '../src/modules/activities/entities/activity-log.entity.js';
import { Activity } from '../src/modules/activities/entities/activity.entity.js';
import { ActivitiesService } from '../src/modules/activities/services/activities.service.js';
import { RecurrenceEvaluatorService } from '../src/modules/activities/services/recurrence-evaluator.service.js';
import { GamificationCalculatorService } from '../src/modules/gamification/services/gamification-calculator.service.js';
import { GamificationSettingsRecord } from '../src/modules/gamification/entities/gamification-settings.entity.js';
import { XpAdjustment } from '../src/modules/gamification/entities/xp-adjustment.entity.js';
import { GamificationSettingsService } from '../src/modules/gamification/services/gamification-settings.service.js';
import { ProjectMember } from '../src/modules/projects/entities/project-member.entity.js';
import { Project } from '../src/modules/projects/entities/project.entity.js';
import { ProjectsRepository } from '../src/modules/projects/projects.repository.js';
import { ProjectsService } from '../src/modules/projects/projects.service.js';
import { ReportsService } from '../src/modules/reports/reports.service.js';
import { User } from '../src/modules/users/entities/user.entity.js';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)('Reportes y my-daily contra Postgres', () => {
  let dataSource: DataSource;
  let reports: ReportsService;
  let activities: ActivitiesService;

  let projectId: string;
  let ana: User;
  let beto: User;
  let caro: User;

  const utcDay = (offsetDays: number): string => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + offsetDays);
    return d.toISOString().split('T')[0];
  };

  const DAY_0 = utcDay(-3);
  const DAY_1 = utcDay(-2);
  const DAY_2 = utcDay(-1);

  const createUser = (username: string): Promise<User> =>
    dataSource.getRepository(User).save({
      email: `${username}@test.local`,
      username,
      passwordHash: 'x',
      firstName: username,
      paternalSurname: 'Test',
    });

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'postgres',
      url: testDatabaseUrl,
      entities: [
        User,
        Project,
        ProjectMember,
        Activity,
        ActivityLog,
        GamificationSettingsRecord,
        XpAdjustment,
      ],
      synchronize: true,
      dropSchema: true,
    });
    await dataSource.initialize();

    activities = new ActivitiesService(
      dataSource.getRepository(Activity),
      dataSource,
      new RecurrenceEvaluatorService(),
      new GamificationCalculatorService(),
      new GamificationSettingsService(dataSource),
    );
    reports = new ReportsService(dataSource, activities);

    ana = await createUser('ana');
    beto = await createUser('beto');
    caro = await createUser('caro');

    const project = await dataSource
      .getRepository(Project)
      .save({ name: 'Proyecto', description: null, ownerId: ana.id });
    projectId = project.id;

    await dataSource.getRepository(ProjectMember).save([
      { projectId, userId: ana.id, role: ProjectRole.OWNER },
      { projectId, userId: beto.id, role: ProjectRole.MEMBER },
      { projectId, userId: caro.id, role: ProjectRole.MEMBER },
    ]);

    const activityRepo = dataSource.getRepository(Activity);
    const assigned = await activityRepo.save({
      projectId,
      assignedTo: ana.id,
      title: 'Asignada a Ana',
      activityType: ActivityType.ONCE,
      dueDate: DAY_1,
      xpReward: 100,
    });
    const unassigned = await activityRepo.save({
      projectId,
      assignedTo: null,
      title: 'Diaria sin asignar',
      activityType: ActivityType.RECURRING,
      recurrencePattern: { freq: RecurrenceFrequency.DAILY },
      xpReward: 50,
    });

    await dataSource.getRepository(ActivityLog).save([
      {
        activityId: assigned.id,
        userId: ana.id,
        executionDate: DAY_1,
        status: LogStatus.COMPLETED,
        xpEarned: 100,
      },
      {
        activityId: unassigned.id,
        userId: beto.id,
        executionDate: DAY_1,
        status: LogStatus.COMPLETED,
        xpEarned: 50,
      },
      {
        activityId: unassigned.id,
        userId: null,
        executionDate: DAY_2,
        status: LogStatus.PENDING,
        xpEarned: 0,
      },
    ]);
  });

  afterAll(async () => {
    await dataSource?.destroy();
  });

  it('el resumen no multiplica el XP por la cantidad de miembros', async () => {
    const summary = await reports.getProjectSummary(projectId);

    expect(summary).toMatchObject({
      totalActivities: 2,
      completedTasks: 2,
      pendingTasks: 2,
      inProgressTasks: 0,
      totalXpGenerated: 150,
      activeMembersCount: 3,
    });
  });

  it('el avance por actividad cuenta ocurrencias programadas y completadas de cada una', async () => {
    const progress = await reports.getActivityProgress(projectId);
    const byTitle = new Map(progress.map((a) => [a.title, a]));

    expect(progress).toHaveLength(2);
    expect(byTitle.get('Asignada a Ana')).toMatchObject({
      assignedToUsername: 'ana',
      scheduledCount: 1,
      completedCount: 1,
      pendingCount: 0,
      completionPercentage: 100,
      totalXpEarned: 100,
    });

    const daily = byTitle.get('Diaria sin asignar');
    expect(daily?.assignedToUsername).toBeNull();
    expect(daily?.completedCount).toBe(1);
    expect(daily).toMatchObject({ scheduledCount: 3, pendingCount: 2, completionPercentage: 33.33 });
    expect(daily?.totalXpEarned).toBe(50);
  });

  it('las tendencias devuelven una serie continua con los conteos por día', async () => {
    const trends = await reports.getProjectTrends(projectId, {
      from: DAY_0,
      to: DAY_2,
    });

    expect(trends.series).toEqual([
      { date: DAY_0, completedCount: 0, totalScheduledCount: 0, xpEarned: 0 },
      { date: DAY_1, completedCount: 2, totalScheduledCount: 2, xpEarned: 150 },
      { date: DAY_2, completedCount: 0, totalScheduledCount: 1, xpEarned: 0 },
    ]);
  });

  it('el aporte por miembro incluye lo completado en actividades sin asignar', async () => {
    const members = await reports.getMemberContributions(projectId);
    const byUser = new Map(members.map((m) => [m.username, m]));

    expect(members.map((m) => m.username)).toEqual(['ana', 'beto', 'caro']);
    expect(byUser.get('ana')).toMatchObject({
      assignedTasksCount: 1,
      completedTasksCount: 1,
      completionPercentage: 100,
      totalXpContributed: 100,
    });
    expect(byUser.get('beto')).toMatchObject({
      assignedTasksCount: 1,
      completedTasksCount: 1,
      totalXpContributed: 50,
    });
    expect(byUser.get('caro')).toMatchObject({
      assignedTasksCount: 0,
      completedTasksCount: 0,
      completionPercentage: 0,
      totalXpContributed: 0,
    });
  });

  it('my-daily programa una actividad única en su fecha y devuelve fechas YYYY-MM-DD', async () => {
    const dueDate = utcDay(1);
    await dataSource.getRepository(Activity).save({
      projectId,
      assignedTo: caro.id,
      title: 'Única de Caro',
      activityType: ActivityType.ONCE,
      dueDate,
      xpReward: 30,
    });

    const items = await activities.getMyDailyActivities(caro.id, dueDate);
    const once = items.find((i) => i.title === 'Única de Caro');

    expect(once).toBeDefined();
    expect(once?.executionDate).toBe(dueDate);
    expect(items.every((i) => i.executionDate === dueDate)).toBe(true);
  });

  it('today y my-daily devuelven recurrencePattern para que la UI distinga semanal de diaria', async () => {
    await dataSource.getRepository(Activity).save({
      projectId,
      assignedTo: null,
      title: 'Semanal L-X',
      activityType: ActivityType.RECURRING,
      recurrencePattern: { freq: RecurrenceFrequency.WEEKLY, days: [1, 3] },
      xpReward: 20,
    });
    const monday = '2026-11-16';

    const today = await activities.getTodayActivities(projectId, monday);
    const mine = await activities.getMyDailyActivities(caro.id, monday);

    for (const items of [today, mine]) {
      const weekly = items.find((i) => i.title === 'Semanal L-X');
      expect(weekly?.recurrencePattern).toEqual({ freq: 'WEEKLY', days: [1, 3] });
      const once = items.find((i) => i.activityType === ActivityType.ONCE);
      expect(once?.recurrencePattern ?? null).toBeNull();
    }
  });

  it('my-daily no incluye proyectos donde el usuario es solo VIEWER', async () => {
    const lector = await createUser('lector');
    const otro = await dataSource
      .getRepository(Project)
      .save({ name: 'Proyecto ajeno', description: null, ownerId: ana.id });
    await dataSource.getRepository(ProjectMember).save([
      { projectId: otro.id, userId: ana.id, role: ProjectRole.OWNER },
      { projectId: otro.id, userId: lector.id, role: ProjectRole.VIEWER },
      { projectId: otro.id, userId: beto.id, role: ProjectRole.MEMBER },
    ]);
    const day = '2026-11-17';
    await dataSource.getRepository(Activity).save({
      projectId: otro.id,
      assignedTo: null,
      title: 'Solo para quien puede completar',
      activityType: ActivityType.ONCE,
      dueDate: day,
      xpReward: 10,
    });

    const delLector = await activities.getMyDailyActivities(lector.id, day);
    const deBeto = await activities.getMyDailyActivities(beto.id, day);

    expect(delLector).toEqual([]);
    expect(deBeto.map((i) => i.title)).toContain('Solo para quien puede completar');
  });

  it('today devuelve executionDate en formato YYYY-MM-DD', async () => {
    const items = await activities.getTodayActivities(projectId, DAY_1);

    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.executionDate === DAY_1)).toBe(true);
  });

  it('genera los logs de días que nadie abrió y los cuenta como programados', async () => {
    const project = await dataSource
      .getRepository(Project)
      .save({ name: 'Sin abrir', description: null, ownerId: ana.id });
    await dataSource
      .getRepository(ProjectMember)
      .save({ projectId: project.id, userId: ana.id, role: ProjectRole.OWNER });
    const daily = await dataSource.getRepository(Activity).save({
      projectId: project.id,
      assignedTo: null,
      title: 'Diaria vieja',
      activityType: ActivityType.RECURRING,
      recurrencePattern: { freq: RecurrenceFrequency.DAILY },
    });
    await dataSource.query(`UPDATE activities SET created_at = $1 WHERE id = $2`, [
      `${utcDay(-3)}T12:00:00Z`,
      daily.id,
    ]);

    const trends = await reports.getProjectTrends(project.id, {
      from: utcDay(-3),
      to: utcDay(0),
    });

    expect(trends.series.map((p) => p.totalScheduledCount)).toEqual([1, 1, 1, 1]);
    expect(trends.series.every((p) => p.completedCount === 0)).toBe(true);

    await reports.getProjectTrends(project.id, { from: utcDay(-3), to: utcDay(0) });
    const rows = (await dataSource.query(
      `SELECT count(*)::int AS n FROM activity_logs WHERE activity_id = $1`,
      [daily.id],
    )) as { n: number }[];
    expect(rows[0].n).toBe(4);
  });

  it('suma racha al completar en días consecutivos y guarda la fecha UTC como texto', async () => {
    const dani = await createUser('dani');
    const project = await dataSource
      .getRepository(Project)
      .save({ name: 'Rachas', description: null, ownerId: dani.id });
    await dataSource
      .getRepository(ProjectMember)
      .save({ projectId: project.id, userId: dani.id, role: ProjectRole.OWNER });

    const yesterday = utcDay(-1);
    const today = utcDay(0);
    const activityRepo = dataSource.getRepository(Activity);
    const first = await activityRepo.save({
      projectId: project.id,
      assignedTo: dani.id,
      title: 'Ayer',
      activityType: ActivityType.ONCE,
      dueDate: yesterday,
    });
    const second = await activityRepo.save({
      projectId: project.id,
      assignedTo: dani.id,
      title: 'Hoy',
      activityType: ActivityType.ONCE,
      dueDate: today,
    });

    // Tareas creadas con antelación: esta prueba es de rachas, no de la regla anti-farming.
    await dataSource.query(
      `UPDATE activities SET created_at = now() - interval '2 days' WHERE id = ANY($1)`,
      [[first.id, second.id]],
    );

    const r1 = await activities.completeActivity(project.id, first.id, dani.id, {
      executionDate: yesterday,
    });
    const r2 = await activities.completeActivity(project.id, second.id, dani.id, {
      executionDate: today,
    });

    expect(r1.currentStreak).toBe(1);
    expect(r2.currentStreak).toBe(2);

    const stored = (await dataSource.query(
      `SELECT last_completed_date::text AS d FROM users WHERE id = $1`,
      [dani.id],
    )) as { d: string }[];
    expect(stored[0].d).toBe(today);
  });
  describe('relleno de logs en el listado de proyectos y atribución en my-daily', () => {
    const iso = (offsetDays: number): string => {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() + offsetDays);
      return d.toISOString().split('T')[0];
    };

    const projectWith = async (name: string, members: User[]): Promise<string> => {
      const p = await dataSource
        .getRepository(Project)
        .save({ name, description: null, ownerId: members[0].id });
      await dataSource.getRepository(ProjectMember).save(
        members.map((u, i) => ({
          projectId: p.id,
          userId: u.id,
          role: i === 0 ? ProjectRole.OWNER : ProjectRole.MEMBER,
        })),
      );
      return p.id;
    };

    const dailyCreatedDaysAgo = async (pid: string, title: string, days: number) => {
      const a = await dataSource.getRepository(Activity).save({
        projectId: pid,
        assignedTo: null,
        title,
        activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY },
        xpReward: 50,
      });
      await dataSource.query(`UPDATE activities SET created_at = $2::date + time '12:00' WHERE id = $1`, [
        a.id,
        iso(-days),
      ]);
      return a;
    };

    it('la tarjeta del proyecto cuenta los días que nadie abrió, igual que el reporte', async () => {
      const pid = await projectWith('Tarjeta', [ana]);
      await dailyCreatedDaysAgo(pid, 'Diaria vieja', 4);
      const projects = new ProjectsService(
        dataSource,
        new ProjectsRepository(dataSource),
        activities,
      );

      const card = (await projects.findAllUserProjects(ana.id)).find((p) => p.id === pid);
      const summary = await reports.getProjectSummary(pid);

      expect(card?.totalTasksCount).toBe(5);
      expect(card?.completedTasksCount).toBe(0);
      expect(card?.totalTasksCount).toBe(
        summary.completedTasks + summary.pendingTasks + summary.inProgressTasks,
      );
    });

    it('el listado es estable: una segunda llamada no crea más logs ni cambia los conteos', async () => {
      const pid = await projectWith('Estable', [ana]);
      await dailyCreatedDaysAgo(pid, 'Diaria', 2);
      const projects = new ProjectsService(dataSource, new ProjectsRepository(dataSource), activities);
      const count = async (): Promise<number> =>
        Number(
          (
            await dataSource.query(
              `SELECT COUNT(*) AS c FROM activity_logs l JOIN activities a ON a.id = l.activity_id WHERE a.project_id = $1`,
              [pid],
            )
          )[0].c,
        );

      const first = (await projects.findAllUserProjects(ana.id)).find((p) => p.id === pid);
      const logsAfterFirst = await count();
      const second = (await projects.findAllUserProjects(ana.id)).find((p) => p.id === pid);

      expect(first?.totalTasksCount).toBe(3);
      expect(second?.totalTasksCount).toBe(3);
      expect(await count()).toBe(logsAfterFirst);
    });

    it('my-daily no atribuye una actividad sin asignar a quien abre la pantalla', async () => {
      const pid = await projectWith('Sin asignar', [ana, beto]);
      await dailyCreatedDaysAgo(pid, 'De todos', 0);

      await activities.getMyDailyActivities(beto.id, iso(0));

      const logs = (await dataSource.query(
        `SELECT l.user_id FROM activity_logs l JOIN activities a ON a.id = l.activity_id WHERE a.project_id = $1`,
        [pid],
      )) as { user_id: string | null }[];
      const members = await reports.getMemberContributions(pid);

      expect(logs).toHaveLength(1);
      expect(logs[0].user_id).toBeNull();
      expect(members.every((m) => m.assignedTasksCount === 0)).toBe(true);
    });
  });
  describe('anti-farming y status_changed_at', () => {
    const setup = async (username: string) => {
      const owner = await createUser(username);
      const project = await dataSource
        .getRepository(Project)
        .save({ name: `Proyecto ${username}`, description: null, ownerId: owner.id });
      await dataSource
        .getRepository(ProjectMember)
        .save({ projectId: project.id, userId: owner.id, role: ProjectRole.OWNER });
      return { owner, project };
    };

    it('crear una tarea única y completarla al instante ya no da XP, pero queda completada', async () => {
      const { owner, project } = await setup('granjero');
      const today = utcDay(0);
      const task = await activities.createActivity(project.id, {
        title: 'Tarea exprés',
        activityType: ActivityType.ONCE,
        dueDate: today,
      });

      const result = await activities.completeActivity(project.id, task.id, owner.id, {});

      const stored = (await dataSource.query(
        `SELECT u.total_xp, u.current_streak, l.status, l.xp_earned, l.status_changed_at
         FROM users u JOIN activity_logs l ON l.user_id = u.id
         WHERE u.id = $1 AND l.activity_id = $2`,
        [owner.id, task.id],
      )) as { total_xp: number; current_streak: number; status: string; xp_earned: number; status_changed_at: Date | null }[];

      expect(result.rewardWithheld).toBe(true);
      expect(result.xpEarned).toBe(0);
      expect(stored[0]).toMatchObject({ total_xp: 0, current_streak: 0, status: 'COMPLETED', xp_earned: 0 });
      expect(stored[0].status_changed_at).not.toBeNull();
    });

    it('la misma tarea paga normalmente si se creó antes de la edad mínima', async () => {
      const { owner, project } = await setup('paciente');
      const task = await activities.createActivity(project.id, {
        title: 'Tarea planificada',
        activityType: ActivityType.ONCE,
        dueDate: utcDay(0),
      });
      await dataSource.query(
        `UPDATE activities SET created_at = now() - interval '11 minutes' WHERE id = $1`,
        [task.id],
      );

      const result = await activities.completeActivity(project.id, task.id, owner.id, {});

      expect(result.rewardWithheld).toBe(false);
      expect(result.xpEarned).toBeGreaterThan(0);
      expect(result.currentStreak).toBe(1);
    });

    it('una recurrente recién creada sí paga: su ocurrencia ya estaba programada', async () => {
      const { owner, project } = await setup('constante');
      const task = await activities.createActivity(project.id, {
        title: 'Diaria nueva',
        activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY },
      });

      const result = await activities.completeActivity(project.id, task.id, owner.id, {});

      expect(result.rewardWithheld).toBe(false);
      expect(result.xpEarned).toBeGreaterThan(0);
    });

    it('mover una tarea en el tablero registra cuándo cambió de estado', async () => {
      const { owner, project } = await setup('tablero');
      const task = await activities.createActivity(project.id, {
        title: 'En curso',
        activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY },
      });
      await activities.getTodayActivities(project.id);

      const before = (await dataSource.query(
        `SELECT status_changed_at FROM activity_logs WHERE activity_id = $1`,
        [task.id],
      )) as { status_changed_at: Date | null }[];
      await activities.updateActivityStatus(project.id, task.id, owner.id, { status: LogStatus.IN_PROGRESS });
      const after = (await dataSource.query(
        `SELECT status, status_changed_at FROM activity_logs WHERE activity_id = $1`,
        [task.id],
      )) as { status: string; status_changed_at: Date | null }[];

      expect(before[0].status_changed_at).toBeNull();
      expect(after[0].status).toBe('IN_PROGRESS');
      expect(after[0].status_changed_at).not.toBeNull();
    });
  });
});
