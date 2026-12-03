import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ActivityType } from '../src/common/enums/activity-type.enum.js';
import { LogStatus } from '../src/common/enums/log-status.enum.js';
import { ProjectRole } from '../src/common/enums/project-role.enum.js';
import { RecurrenceFrequency } from '../src/common/enums/recurrence-frequency.enum.js';
import { CoinTransaction } from '../src/modules/economy/entities/coin-transaction.entity.js';
import { CoinTransactionType } from '../src/modules/economy/entities/coin-transaction.entity.js';
import { ActivityLog } from '../src/modules/activities/entities/activity-log.entity.js';
import { Activity } from '../src/modules/activities/entities/activity.entity.js';
import { ActivitiesService } from '../src/modules/activities/services/activities.service.js';
import { RecurrenceEvaluatorService } from '../src/modules/activities/services/recurrence-evaluator.service.js';
import { WalletService } from '../src/modules/economy/wallet.service.js';
import { FocusSession } from '../src/modules/companion/entities/focus-session.entity.js';
import { CompanionService } from '../src/modules/companion/companion.service.js';
import { ProfileService } from '../src/modules/gamification/profile.service.js';
import { ShopItem } from '../src/modules/shop/entities/shop-item.entity.js';
import { UserInventory } from '../src/modules/shop/entities/user-inventory.entity.js';
import { ShopService } from '../src/modules/shop/shop.service.js';
import { AvatarService } from '../src/modules/avatar/avatar.service.js';
import { ContractsService } from '../src/modules/rewards/contracts.service.js';
import { CommitmentContract } from '../src/modules/rewards/entities/commitment-contract.entity.js';
import { RewardClaim } from '../src/modules/rewards/entities/reward-claim.entity.js';
import { remainingWeekDays, isoWeekRange } from '../src/modules/rewards/boss.rules.js';
import { RewardsService } from '../src/modules/rewards/rewards.service.js';
import { GamificationCalculatorService } from '../src/modules/gamification/services/gamification-calculator.service.js';
import { GamificationSettingsRecord } from '../src/modules/gamification/entities/gamification-settings.entity.js';
import { XpAdjustment } from '../src/modules/gamification/entities/xp-adjustment.entity.js';
import { GamificationSettingsService } from '../src/modules/gamification/services/gamification-settings.service.js';
import { ProjectMember } from '../src/modules/projects/entities/project-member.entity.js';
import { Project } from '../src/modules/projects/entities/project.entity.js';
import { ProjectsRepository } from '../src/modules/projects/projects.repository.js';
import { ProjectsService } from '../src/modules/projects/projects.service.js';
import { ReportsService } from '../src/modules/reports/reports.service.js';
import { UserRestDay } from '../src/modules/companion/entities/user-rest-day.entity.js';
import { User } from '../src/modules/users/entities/user.entity.js';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)('Reportes y my-daily contra Postgres', () => {
  let dataSource: DataSource;
  let reports: ReportsService;
  let activities: ActivitiesService;
  let wallet: WalletService;
  let rewards: RewardsService;
  let shop: ShopService;
  let companion: CompanionService;
  let profile: ProfileService;
  let contracts: ContractsService;
  let avatar: AvatarService;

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
        CoinTransaction,
        RewardClaim,
        CommitmentContract,
        ShopItem,
        UserInventory,
        FocusSession,
        UserRestDay,
      ],
      synchronize: true,
      dropSchema: true,
    });
    await dataSource.initialize();

    wallet = new WalletService(dataSource);
    activities = new ActivitiesService(
      dataSource.getRepository(Activity),
      dataSource,
      new RecurrenceEvaluatorService(),
      new GamificationCalculatorService(),
      new GamificationSettingsService(dataSource),
      wallet,
    );
    reports = new ReportsService(dataSource, activities);
    companion = new CompanionService(dataSource, wallet, new GamificationSettingsService(dataSource));
    profile = new ProfileService(dataSource);
    contracts = new ContractsService(dataSource, wallet);
    avatar = new AvatarService(dataSource);
    shop = new ShopService(dataSource, wallet);
    await shop.seedCatalog();
    rewards = new RewardsService(dataSource, activities, new RecurrenceEvaluatorService(), wallet);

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
  describe('economía: monedas, libro y concurrencia', () => {
    const newUser = async (name: string) => createUser(name);

    const ledgerSum = async (userId: string): Promise<number> =>
      Number(
        (
          await dataSource.query(
            `SELECT COALESCE(SUM(amount), 0)::int AS s FROM coin_transactions WHERE user_id = $1`,
            [userId],
          )
        )[0].s,
      );
    const balanceOf = async (userId: string): Promise<number> =>
      Number((await dataSource.query(`SELECT coin_balance FROM users WHERE id = $1`, [userId]))[0].coin_balance);
    const ledgerRows = async (userId: string): Promise<number> =>
      Number(
        (await dataSource.query(`SELECT COUNT(*)::int AS c FROM coin_transactions WHERE user_id = $1`, [userId]))[0].c,
      );

    const projectFor = async (owner: User) => {
      const project = await dataSource
        .getRepository(Project)
        .save({ name: `Proyecto ${owner.username}`, description: null, ownerId: owner.id });
      await dataSource
        .getRepository(ProjectMember)
        .save({ projectId: project.id, userId: owner.id, role: ProjectRole.OWNER });
      return project;
    };
    const recurring = async (projectId: string, title: string, xpReward = 100) => {
      const a = await dataSource.getRepository(Activity).save({
        projectId,
        assignedTo: null,
        title,
        activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY },
        xpReward,
      });
      return a;
    };

    it('el libro cuadra con el saldo y un gasto sin saldo falla sin dejar rastro', async () => {
      const user = await newUser('contable');

      await dataSource.transaction(async (m) => {
        await wallet.credit(m, user.id, 100, CoinTransactionType.EARN_TASK, null);
        await wallet.debit(m, user.id, 30, CoinTransactionType.SPEND_SHOP, null);
      });
      await expect(
        dataSource.transaction((m) => wallet.debit(m, user.id, 500, CoinTransactionType.SPEND_SHOP, null)),
      ).rejects.toThrow(/monedas suficientes/);

      expect(await balanceOf(user.id)).toBe(70);
      expect(await ledgerSum(user.id)).toBe(70);
      expect(await ledgerRows(user.id)).toBe(2);
    });

    it('dos gastos simultáneos con saldo para uno: uno pasa, el otro falla, y el saldo nunca es negativo', async () => {
      const user = await newUser('doblegasto');
      await dataSource.transaction((m) => wallet.credit(m, user.id, 150, CoinTransactionType.EARN_TASK, null));

      const attempts = await Promise.allSettled([
        dataSource.transaction((m) => wallet.debit(m, user.id, 150, CoinTransactionType.SPEND_SHOP, randomUUID())),
        dataSource.transaction((m) => wallet.debit(m, user.id, 150, CoinTransactionType.SPEND_SHOP, randomUUID())),
      ]);

      const outcome = attempts.map((a) => (a.status === 'fulfilled' ? 'ok' : String((a.reason as Error).message)));
      expect(outcome.filter((o) => o === 'ok'), `resultados: ${JSON.stringify(outcome)}`).toHaveLength(1);
      expect(outcome.filter((o) => o !== 'ok')).toHaveLength(1);
      expect(await balanceOf(user.id)).toBe(0);
      expect(await ledgerSum(user.id)).toBe(0);
      expect(await ledgerRows(user.id)).toBe(2);
    });

    it('completar una recurrente paga floor(XP × tasa) monedas y deja un movimiento enlazado a la ocurrencia', async () => {
      const user = await newUser('cobrador');
      const project = await projectFor(user);
      const task = await recurring(project.id, 'Diaria con monedas', 100);

      const result = await activities.completeActivity(project.id, task.id, user.id, {});

      // 100 XP base con racha 1 → 105 XP; tasa 0,5 → 52 monedas
      expect(result.xpEarned).toBe(105);
      expect(result.coinsEarned).toBe(52);
      expect(result.coinBalance).toBe(52);
      expect(await balanceOf(user.id)).toBe(52);
      expect(await ledgerSum(user.id)).toBe(52);
      const row = (await dataSource.query(
        `SELECT type, reference_id, balance_after FROM coin_transactions WHERE user_id = $1`,
        [user.id],
      )) as { type: string; reference_id: string; balance_after: number }[];
      expect(row).toEqual([{ type: 'EARN_TASK', reference_id: result.logId, balance_after: 52 }]);
    });

    it('una tarea única recién creada no paga monedas ni deja movimientos', async () => {
      const user = await newUser('exprés');
      const project = await projectFor(user);
      const task = await activities.createActivity(project.id, {
        title: 'Al instante',
        activityType: ActivityType.ONCE,
        dueDate: utcDay(0),
      });

      const result = await activities.completeActivity(project.id, task.id, user.id, {});

      expect(result).toMatchObject({ rewardWithheld: true, coinsEarned: 0, coinBalance: 0 });
      expect(await ledgerRows(user.id)).toBe(0);
    });

    it('el tope diario recorta lo ganado y no paga más allá', async () => {
      const user = await newUser('topado');
      const project = await projectFor(user);
      await dataSource.query(`UPDATE gamification_settings SET daily_coin_cap = 60 WHERE id = 1`);
      try {
        const first = await recurring(project.id, 'Primera', 100);
        const second = await recurring(project.id, 'Segunda', 100);
        const third = await recurring(project.id, 'Tercera', 100);

        const r1 = await activities.completeActivity(project.id, first.id, user.id, {});
        const r2 = await activities.completeActivity(project.id, second.id, user.id, {});
        const r3 = await activities.completeActivity(project.id, third.id, user.id, {});

        expect(r1.coinsEarned).toBe(52); // lo que tocaba
        expect(r2.coinsEarned).toBe(8); // solo quedaban 8 del tope de 60
        expect(r3.coinsEarned).toBe(0); // tope agotado
        expect(await balanceOf(user.id)).toBe(60);
        expect(await ledgerSum(user.id)).toBe(60);
        expect(await ledgerRows(user.id)).toBe(2); // la tercera no escribe movimiento
      } finally {
        await dataSource.query(`UPDATE gamification_settings SET daily_coin_cap = 200 WHERE id = 1`);
      }
    });

    it('completar dos veces a la vez la misma ocurrencia: un 200, un 409 y una sola fila en el libro', async () => {
      const user = await newUser('doblecaja');
      const project = await projectFor(user);
      const task = await recurring(project.id, 'Carrera', 100);

      const attempts = await Promise.allSettled([
        activities.completeActivity(project.id, task.id, user.id, {}),
        activities.completeActivity(project.id, task.id, user.id, {}),
      ]);

      expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
      const rejected = attempts.find((a) => a.status === 'rejected') as PromiseRejectedResult;
      expect(rejected.reason).toMatchObject({ status: 409 });
      expect(await ledgerRows(user.id)).toBe(1);
      expect(await balanceOf(user.id)).toBe(await ledgerSum(user.id));
    });

    it('getWallet devuelve el saldo y los movimientos más recientes primero', async () => {
      const user = await newUser('billetera');
      await dataSource.transaction(async (m) => {
        await wallet.credit(m, user.id, 40, CoinTransactionType.EARN_TASK, null);
        await wallet.credit(m, user.id, 10, CoinTransactionType.EARN_QUEST, null);
      });

      const summary = await wallet.getWallet(user.id, 5);

      expect(summary.coinBalance).toBe(50);
      expect(summary.transactions.map((t) => [t.amount, t.balanceAfter])).toEqual([
        [10, 50],
        [40, 40],
      ]);
    });
  });

  describe('Boss semanal y misiones diarias', () => {
    const today = (): string => utcDay(0);
    const count = async (sql: string, params: unknown[]): Promise<number> =>
      Number(((await dataSource.query(sql, params)) as { c: number }[])[0].c);
    const claimRows = (userId: string): Promise<number> =>
      count(`SELECT COUNT(*)::int AS c FROM reward_claims WHERE user_id = $1`, [userId]);
    const ledger = (userId: string, type: string): Promise<number> =>
      count(`SELECT COUNT(*)::int AS c FROM coin_transactions WHERE user_id = $1 AND type = $2`, [userId, type]);
    const balanceAndSum = async (userId: string): Promise<[number, number]> => {
      const rows = (await dataSource.query(
        `SELECT u.coin_balance::int AS b, COALESCE((SELECT SUM(amount) FROM coin_transactions WHERE user_id = u.id), 0)::int AS s FROM users u WHERE u.id = $1`,
        [userId],
      )) as { b: number; s: number }[];
      return [rows[0].b, rows[0].s];
    };

    const setup = async (name: string, onceTasks: number) => {
      const user = await createUser(name);
      const project = await dataSource
        .getRepository(Project)
        .save({ name: `Boss ${name}`, description: null, ownerId: user.id });
      await dataSource
        .getRepository(ProjectMember)
        .save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      const tasks: Activity[] = [];
      for (let i = 0; i < onceTasks; i += 1) {
        const task = await dataSource.getRepository(Activity).save({
          projectId: project.id,
          assignedTo: null,
          title: `Tarea ${i}`,
          activityType: ActivityType.ONCE,
          dueDate: today(),
          xpReward: 60,
        });
        // Más de 10 minutos de vida: si no, el anti-farming la completa sin pagar.
        await dataSource.query(`UPDATE activities SET created_at = now() - interval '2 hours' WHERE id = $1`, [task.id]);
        tasks.push(task);
      }
      return { user, project, tasks };
    };

    it('la vida máxima suma lo registrado y lo que aún falta de la semana', async () => {
      const user = await createUser('bossrec');
      const project = await dataSource
        .getRepository(Project)
        .save({ name: 'Boss recurrente', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      await dataSource.getRepository(Activity).save({
        projectId: project.id,
        assignedTo: null,
        title: 'Diaria',
        activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY },
        xpReward: 50,
      });

      const boss = await rewards.getBoss(project.id, user.id);

      const week = isoWeekRange(today());
      expect(boss.maxHp).toBe(1 + remainingWeekDays(today(), week.to).length);
      expect(boss).toMatchObject({ hp: boss.maxHp, defeated: false, claimable: false, weekStart: week.from, weekEnd: week.to });
    });

    it('una tarea única con fecha límite posterior no cuenta dos veces en la vida del Boss', async () => {
      const { user, project, tasks } = await setup('bossunica', 1);
      await dataSource.query(`UPDATE activities SET due_date = $2 WHERE id = $1`, [tasks[0].id, utcDay(1)]);

      await activities.completeActivity(project.id, tasks[0].id, user.id, {});
      const boss = await rewards.getBoss(project.id, user.id);

      expect(boss.maxHp).toBe(1);
      expect(boss).toMatchObject({ hp: 0, defeated: true });
    });

    it('derrotar al Boss abre el cofre una sola vez y el libro cuadra', async () => {
      const { user, project, tasks } = await setup('bossuno', 2);
      expect((await rewards.getBoss(project.id, user.id)).hp).toBe(2);

      for (const task of tasks) {
        await activities.completeActivity(project.id, task.id, user.id, {});
      }
      const defeated = await rewards.getBoss(project.id, user.id);
      expect(defeated).toMatchObject({ hp: 0, defeated: true, claimable: true });

      const claim = await rewards.claimBoss(project.id, user.id);
      expect(claim.coinsEarned).toBe(60);
      await expect(rewards.claimBoss(project.id, user.id)).rejects.toMatchObject({ status: 409 });

      expect(await claimRows(user.id)).toBe(1);
      expect(await ledger(user.id, 'EARN_BOSS')).toBe(1);
      const [balance, sum] = await balanceAndSum(user.id);
      expect(balance).toBe(sum);
      expect((await rewards.getBoss(project.id, user.id)).claimed).toBe(true);
    });

    it('dos cobros simultáneos del cofre: uno entra y el otro recibe 409', async () => {
      const { user, project, tasks } = await setup('bossrace', 1);
      await activities.completeActivity(project.id, tasks[0].id, user.id, {});

      const attempts = await Promise.allSettled([
        rewards.claimBoss(project.id, user.id),
        rewards.claimBoss(project.id, user.id),
      ]);

      expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
      expect((attempts.find((a) => a.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
      expect(await claimRows(user.id)).toBe(1);
      expect(await ledger(user.id, 'EARN_BOSS')).toBe(1);
    });

    it('quien no aportó nada no puede abrir el cofre aunque el Boss caiga', async () => {
      const { user, project, tasks } = await setup('bossdueno', 1);
      const idle = await createUser('bossocioso');
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: idle.id, role: ProjectRole.MEMBER });
      await activities.completeActivity(project.id, tasks[0].id, user.id, {});

      expect((await rewards.getBoss(project.id, idle.id)).claimable).toBe(false);
      await expect(rewards.claimBoss(project.id, idle.id)).rejects.toMatchObject({ status: 409 });
      expect(await claimRows(idle.id)).toBe(0);
    });

    it('un Boss sin derrotar no se puede cobrar', async () => {
      const { user, project } = await setup('bossvivo', 1);
      await expect(rewards.claimBoss(project.id, user.id)).rejects.toMatchObject({ status: 409 });
      expect(await claimRows(user.id)).toBe(0);
    });

    it('misiones: progreso, cobro único, doble cobro simultáneo y misión sin cumplir', async () => {
      const { user, project, tasks } = await setup('misiones', 1);
      const before = await rewards.getQuests(user.id);
      expect(before.every((q) => !q.done)).toBe(true);

      await activities.completeActivity(project.id, tasks[0].id, user.id, {});
      const after = await rewards.getQuests(user.id);
      expect(after.find((q) => q.code === 'FIRST_TASK')).toMatchObject({ done: true, claimable: true });
      expect(after.find((q) => q.code === 'THREE_TASKS')).toMatchObject({ done: false, current: 1 });

      const attempts = await Promise.allSettled([
        rewards.claimQuest(user.id, 'FIRST_TASK'),
        rewards.claimQuest(user.id, 'FIRST_TASK'),
      ]);
      expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
      expect((attempts.find((a) => a.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ status: 409 });

      await expect(rewards.claimQuest(user.id, 'THREE_TASKS')).rejects.toMatchObject({ status: 409 });
      await expect(rewards.claimQuest(user.id, 'NOPE')).rejects.toMatchObject({ status: 404 });

      expect(await claimRows(user.id)).toBe(1);
      expect(await ledger(user.id, 'EARN_QUEST')).toBe(1);
      const [balance, sum] = await balanceAndSum(user.id);
      expect(balance).toBe(sum);
      expect((await rewards.getQuests(user.id)).find((q) => q.code === 'FIRST_TASK')).toMatchObject({ claimed: true, claimable: false });
    });

    it('una tarea completada sin recompensa no cuenta para las misiones', async () => {
      const user = await createUser('misionfalsa');
      const project = await dataSource.getRepository(Project).save({ name: 'Recién creada', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      const fresh = await dataSource.getRepository(Activity).save({
        projectId: project.id,
        assignedTo: null,
        title: 'Recién creada',
        activityType: ActivityType.ONCE,
        dueDate: today(),
        xpReward: 50,
      });

      await activities.completeActivity(project.id, fresh.id, user.id, {});

      expect((await rewards.getQuests(user.id)).every((q) => !q.done)).toBe(true);
    });
  });

  describe('Tienda: compras, inventario y congelador de racha', () => {
    const itemByCode = async (code: string): Promise<ShopItem> =>
      dataSource.getRepository(ShopItem).findOneByOrFail({ code });
    const fund = async (userId: string, amount: number): Promise<void> => {
      await dataSource.transaction((m) => wallet.credit(m, userId, amount, CoinTransactionType.ADMIN_ADJUST, null));
    };
    const setLevel = (userId: string, level: number): Promise<unknown> =>
      dataSource.query(`UPDATE users SET current_level = $2 WHERE id = $1`, [userId, level]);
    const sums = async (userId: string): Promise<[number, number]> => {
      const r = (await dataSource.query(
        `SELECT u.coin_balance::int AS b, COALESCE((SELECT SUM(amount) FROM coin_transactions WHERE user_id = u.id), 0)::int AS s FROM users u WHERE u.id = $1`,
        [userId],
      )) as { b: number; s: number }[];
      return [r[0].b, r[0].s];
    };

    it('el catálogo se carga una sola vez aunque se repita (idempotente)', async () => {
      const before = await dataSource.getRepository(ShopItem).count();
      await shop.seedCatalog();
      await shop.seedCatalog();
      expect(await dataSource.getRepository(ShopItem).count()).toBe(before);
      expect(before).toBeGreaterThanOrEqual(9);
    });

    it('comprar descuenta, deja el movimiento SPEND_SHOP con el id del artículo y el libro cuadra', async () => {
      const user = await createUser('comprador');
      await fund(user.id, 300);
      const freeze = await itemByCode('STREAK_FREEZE');

      const result = await shop.purchase(user.id, freeze.id);

      expect(result).toMatchObject({ coinBalance: 220, entry: { quantity: 1, isEquipped: false } });
      const rows = (await dataSource.query(
        `SELECT amount, reference_id FROM coin_transactions WHERE user_id = $1 AND type = 'SPEND_SHOP'`,
        [user.id],
      )) as { amount: number; reference_id: string }[];
      expect(rows).toEqual([{ amount: -80, reference_id: freeze.id }]);
      const [balance, sum] = await sums(user.id);
      expect(balance).toBe(sum);
    });

    it('sin saldo falla con 409 y no deja rastro; con nivel bajo, 403', async () => {
      const poor = await createUser('pobre');
      const palette = await itemByCode('PALETTE_ARCANE');
      await setLevel(poor.id, 5);
      await expect(shop.purchase(poor.id, palette.id)).rejects.toMatchObject({ status: 409 });
      const [balance, sum] = await sums(poor.id);
      expect([balance, sum]).toEqual([0, 0]);

      const novice = await createUser('novato');
      await fund(novice.id, 1000);
      await expect(shop.purchase(novice.id, palette.id)).rejects.toMatchObject({ status: 403 });
      expect((await sums(novice.id))[0]).toBe(1000);
    });

    it('un cosmético no se compra dos veces y un consumible se acumula hasta su tope', async () => {
      const user = await createUser('coleccionista');
      await setLevel(user.id, 5);
      await fund(user.id, 2000);
      const palette = await itemByCode('PALETTE_CYBER');
      await shop.purchase(user.id, palette.id);
      await expect(shop.purchase(user.id, palette.id)).rejects.toMatchObject({ status: 409 });

      const freeze = await itemByCode('STREAK_FREEZE');
      for (let i = 0; i < 3; i += 1) await shop.purchase(user.id, freeze.id);
      await expect(shop.purchase(user.id, freeze.id)).rejects.toMatchObject({ status: 409 });
      const inv = await shop.getShop(user.id);
      expect(inv.inventory.find((e) => e.itemId === freeze.id)?.quantity).toBe(3);
      const [balance, sum] = await sums(user.id);
      expect(balance).toBe(sum);
    });

    it('dos compras simultáneas con saldo para una: una entra y la otra recibe 409', async () => {
      const user = await createUser('carreracompra');
      await setLevel(user.id, 5);
      await fund(user.id, 200);
      const palette = await itemByCode('PALETTE_GOLD');

      const attempts = await Promise.allSettled([shop.purchase(user.id, palette.id), shop.purchase(user.id, palette.id)]);

      expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
      expect((attempts.find((a) => a.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
      const spent = (await dataSource.query(`SELECT COUNT(*)::int AS c FROM coin_transactions WHERE user_id = $1 AND type = 'SPEND_SHOP'`, [user.id])) as { c: number }[];
      expect(spent[0].c).toBe(1);
      const [balance, sum] = await sums(user.id);
      expect(balance).toBe(0);
      expect(sum).toBe(0);
    });

    it('equipar libera el anterior de la misma categoría; no se equipa lo que no se tiene ni un consumible', async () => {
      const user = await createUser('equipador');
      await setLevel(user.id, 5);
      await fund(user.id, 1000);
      const a = await itemByCode('PALETTE_ARCANE');
      const b = await itemByCode('PALETTE_EMERALD');
      const title = await itemByCode('TITLE_CHRONICLER');
      const freeze = await itemByCode('STREAK_FREEZE');
      for (const it of [a, b, title, freeze]) await shop.purchase(user.id, it.id);

      await shop.setEquipped(user.id, a.id, true);
      await shop.setEquipped(user.id, title.id, true);
      const afterB = await shop.setEquipped(user.id, b.id, true);

      const equipped = afterB.filter((e) => e.isEquipped).map((e) => e.itemId).sort();
      expect(equipped).toEqual([b.id, title.id].sort());
      const other = await createUser('sinnada');
      await expect(shop.setEquipped(other.id, a.id, true)).rejects.toMatchObject({ status: 403 });
      await expect(shop.setEquipped(user.id, freeze.id, true)).rejects.toMatchObject({ status: 409 });

      const off = await shop.setEquipped(user.id, b.id, false);
      expect(off.find((e) => e.itemId === b.id)?.isEquipped).toBe(false);
    });

    it('congelador de racha: racha 6, un día perdido y un congelador → queda en 7 y se gasta 1', async () => {
      const user = await createUser('rachero');
      const project = await dataSource.getRepository(Project).save({ name: 'Racha', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      const task = await dataSource.getRepository(Activity).save({
        projectId: project.id, assignedTo: null, title: 'Diaria', activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY }, xpReward: 50,
      });
      await dataSource.query(`UPDATE users SET current_streak = 6, last_completed_date = $2 WHERE id = $1`, [user.id, utcDay(-2)]);
      await dataSource.query(`INSERT INTO user_inventory (user_id, item_id, quantity) VALUES ($1, $2, 1)`, [user.id, (await itemByCode('STREAK_FREEZE')).id]);

      const done = await activities.completeActivity(project.id, task.id, user.id, {});

      expect(done.currentStreak).toBe(7);
      expect(done.streakFreezeUsed).toBe(1);
      const left = (await dataSource.query(`SELECT quantity FROM user_inventory WHERE user_id = $1`, [user.id])) as { quantity: number }[];
      expect(left[0].quantity).toBe(0);
    });

    it('sin congelador la racha se reinicia en 1 y no se gasta nada', async () => {
      const user = await createUser('sinescudo');
      const project = await dataSource.getRepository(Project).save({ name: 'Sin escudo', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      const task = await dataSource.getRepository(Activity).save({
        projectId: project.id, assignedTo: null, title: 'Diaria', activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY }, xpReward: 50,
      });
      await dataSource.query(`UPDATE users SET current_streak = 6, last_completed_date = $2 WHERE id = $1`, [user.id, utcDay(-2)]);

      const done = await activities.completeActivity(project.id, task.id, user.id, {});

      expect(done.currentStreak).toBe(1);
      expect(done.streakFreezeUsed).toBe(0);
    });

    it('dos días perdidos con un solo congelador: la racha se reinicia y el congelador se conserva', async () => {
      const user = await createUser('insuficiente');
      const project = await dataSource.getRepository(Project).save({ name: 'Insuficiente', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      const task = await dataSource.getRepository(Activity).save({
        projectId: project.id, assignedTo: null, title: 'Diaria', activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY }, xpReward: 50,
      });
      await dataSource.query(`UPDATE users SET current_streak = 6, last_completed_date = $2 WHERE id = $1`, [user.id, utcDay(-3)]);
      await dataSource.query(`INSERT INTO user_inventory (user_id, item_id, quantity) VALUES ($1, $2, 1)`, [user.id, (await itemByCode('STREAK_FREEZE')).id]);

      const done = await activities.completeActivity(project.id, task.id, user.id, {});

      expect(done.currentStreak).toBe(1);
      const left = (await dataSource.query(`SELECT quantity FROM user_inventory WHERE user_id = $1`, [user.id])) as { quantity: number }[];
      expect(left[0].quantity).toBe(1);
    });
  });

  describe('Recompensas reales autogestionadas', () => {
    const fundUser = async (userId: string, amount: number): Promise<void> => {
      await dataSource.transaction((m) => wallet.credit(m, userId, amount, CoinTransactionType.ADMIN_ADJUST, null));
    };
    const ledger = async (userId: string): Promise<[number, number]> => {
      const r = (await dataSource.query(
        `SELECT u.coin_balance::int AS b, COALESCE((SELECT SUM(amount) FROM coin_transactions WHERE user_id = u.id), 0)::int AS s FROM users u WHERE u.id = $1`,
        [userId],
      )) as { b: number; s: number }[];
      return [r[0].b, r[0].s];
    };
    const spendRows = async (userId: string): Promise<{ amount: number; reference_id: string }[]> =>
      (await dataSource.query(`SELECT amount, reference_id FROM coin_transactions WHERE user_id = $1 AND type = 'SPEND_SHOP' ORDER BY created_at`, [userId])) as {
        amount: number;
        reference_id: string;
      }[];

    it('crear una recompensa propia: aparece solo en la tienda de su dueño', async () => {
      const owner = await createUser('duenorecompensa');
      const other = await createUser('otrorecompensa');

      const reward = await shop.createCustomReward(owner.id, '  Tarde de cine  ', 150);

      expect(reward).toMatchObject({ name: 'Tarde de cine', price: 150, category: 'CUSTOM', scope: 'USER_CUSTOM', code: null });
      expect((await shop.getShop(owner.id)).items.some((i) => i.id === reward.id)).toBe(true);
      expect((await shop.getShop(other.id)).items.some((i) => i.id === reward.id)).toBe(false);
    });

    it('canjear la propia es repetible, descuenta, no toca el inventario y el libro cuadra con el id del artículo', async () => {
      const user = await createUser('canjeador');
      await fundUser(user.id, 400);
      const reward = await shop.createCustomReward(user.id, 'Helado grande', 100);

      const first = await shop.purchase(user.id, reward.id);
      const second = await shop.purchase(user.id, reward.id);

      expect(first).toMatchObject({ itemId: reward.id, coinBalance: 300, entry: null });
      expect(second.coinBalance).toBe(200);
      expect(await spendRows(user.id)).toEqual([
        { amount: -100, reference_id: reward.id },
        { amount: -100, reference_id: reward.id },
      ]);
      expect((await shop.getShop(user.id)).inventory).toEqual([]);
      const [balance, sum] = await ledger(user.id);
      expect(balance).toBe(sum);
    });

    it('un canje no otorga XP ni cambia el nivel o la racha', async () => {
      const user = await createUser('sinxp');
      await fundUser(user.id, 200);
      const reward = await shop.createCustomReward(user.id, 'Siesta larga', 50);
      const before = (await dataSource.query(`SELECT total_xp, current_level, current_streak FROM users WHERE id = $1`, [user.id])) as unknown[];

      await shop.purchase(user.id, reward.id);

      const after = (await dataSource.query(`SELECT total_xp, current_level, current_streak FROM users WHERE id = $1`, [user.id])) as unknown[];
      expect(after).toEqual(before);
    });

    it('sin saldo el canje falla con 409 y no deja rastro', async () => {
      const user = await createUser('sinsaldo');
      const reward = await shop.createCustomReward(user.id, 'Cena fuera', 500);
      await expect(shop.purchase(user.id, reward.id)).rejects.toMatchObject({ status: 409 });
      expect(await spendRows(user.id)).toEqual([]);
    });

    it('otro usuario no puede canjear ni borrar la recompensa ajena (404) y no se altera nada', async () => {
      const owner = await createUser('propietario');
      const intruder = await createUser('intruso');
      await fundUser(intruder.id, 1000);
      const reward = await shop.createCustomReward(owner.id, 'Mi viaje', 300);

      await expect(shop.purchase(intruder.id, reward.id)).rejects.toMatchObject({ status: 404 });
      await expect(shop.deleteCustomReward(intruder.id, reward.id)).rejects.toMatchObject({ status: 404 });
      await expect(shop.setEquipped(intruder.id, reward.id, true)).rejects.toMatchObject({ status: 404 });

      expect(await spendRows(intruder.id)).toEqual([]);
      expect((await ledger(intruder.id))[0]).toBe(1000);
      expect((await shop.getShop(owner.id)).items.some((i) => i.id === reward.id)).toBe(true);
    });

    it('borrar es lógico: desaparece de la tienda, no se puede canjear, y el historial del libro se conserva', async () => {
      const user = await createUser('borrador');
      await fundUser(user.id, 300);
      const reward = await shop.createCustomReward(user.id, 'Día libre', 100);
      await shop.purchase(user.id, reward.id);

      await shop.deleteCustomReward(user.id, reward.id);

      expect((await shop.getShop(user.id)).items.some((i) => i.id === reward.id)).toBe(false);
      await expect(shop.purchase(user.id, reward.id)).rejects.toMatchObject({ status: 409 });
      await expect(shop.deleteCustomReward(user.id, reward.id)).rejects.toMatchObject({ status: 404 });
      expect(await spendRows(user.id)).toEqual([{ amount: -100, reference_id: reward.id }]);
      const row = (await dataSource.query(`SELECT is_active FROM shop_items WHERE id = $1`, [reward.id])) as { is_active: boolean }[];
      expect(row[0].is_active).toBe(false);
    });

    it('validaciones: título corto 400, precio fuera de rango 400, y la 16.ª activa 409 (borrar una libera cupo)', async () => {
      const user = await createUser('validador');
      await expect(shop.createCustomReward(user.id, 'ab', 100)).rejects.toMatchObject({ status: 400 });
      await expect(shop.createCustomReward(user.id, 'Válida', 19)).rejects.toMatchObject({ status: 400 });
      await expect(shop.createCustomReward(user.id, 'Válida', 5001)).rejects.toMatchObject({ status: 400 });

      const created = [];
      for (let i = 0; i < 15; i += 1) created.push(await shop.createCustomReward(user.id, `Recompensa ${i}`, 20));
      await expect(shop.createCustomReward(user.id, 'Una de más', 20)).rejects.toMatchObject({ status: 409 });

      await shop.deleteCustomReward(user.id, created[0].id);
      await expect(shop.createCustomReward(user.id, 'Ahora sí', 20)).resolves.toMatchObject({ name: 'Ahora sí' });
    });

    it('crear varias a la vez no pasa de 15 activas', async () => {
      const user = await createUser('carreracrear');
      for (let i = 0; i < 13; i += 1) await shop.createCustomReward(user.id, `Base ${i}`, 20);

      const attempts = await Promise.allSettled(Array.from({ length: 4 }, (_, i) => shop.createCustomReward(user.id, `Carrera ${i}`, 20)));

      expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(2);
      const n = (await dataSource.query(`SELECT COUNT(*)::int AS n FROM shop_items WHERE owner_user_id = $1 AND is_active`, [user.id])) as { n: number }[];
      expect(n[0].n).toBe(15);
    });

    it('la base impide un artículo de sistema con dueño y uno propio sin dueño', async () => {
      const user = await createUser('constraint');
      await expect(
        dataSource.query(`INSERT INTO shop_items (code, name, category, price, effect_key, scope, owner_user_id) VALUES ('X1', 'x', 'TITLE', 10, 't', 'SYSTEM', $1)`, [user.id]),
      ).rejects.toThrow();
      await expect(
        dataSource.query(`INSERT INTO shop_items (name, category, price, effect_key, scope) VALUES ('sin dueño', 'CUSTOM', 10, 'custom', 'USER_CUSTOM')`),
      ).rejects.toThrow();
    });
  });

  describe('Kibo: ánimo derivado y enfoque cronometrado', () => {
    const today = (): string => utcDay(0);
    const backdate = (id: string, minutes: number): Promise<unknown> =>
      dataSource.query(`UPDATE focus_sessions SET started_at = now() - ($2 || ' minutes')::interval WHERE id = $1`, [id, String(minutes)]);
    const ledger = async (userId: string): Promise<[number, number]> => {
      const r = (await dataSource.query(
        `SELECT u.coin_balance::int AS b, COALESCE((SELECT SUM(amount) FROM coin_transactions WHERE user_id = u.id), 0)::int AS s FROM users u WHERE u.id = $1`,
        [userId],
      )) as { b: number; s: number }[];
      return [r[0].b, r[0].s];
    };

    it('sin actividad Kibo está en calma; con un enfoque activo, concentrado', async () => {
      const user = await createUser('kibocalma');
      expect(await companion.getCompanion(user.id, today())).toMatchObject({ mood: 'CALM', completedToday: 0, activeFocusId: null });
      const f = await companion.startFocus(user.id, 25);
      expect(await companion.getCompanion(user.id, today())).toMatchObject({ mood: 'FOCUSED', activeFocusId: f.id });
    });

    it('completar tareas lo alegra y completarlas todas lo manda a descansar', async () => {
      const user = await createUser('kibofeliz');
      const project = await dataSource.getRepository(Project).save({ name: 'Kibo', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      const make = (title: string) =>
        dataSource.getRepository(Activity).save({
          projectId: project.id, assignedTo: user.id, title, activityType: ActivityType.RECURRING,
          recurrencePattern: { freq: RecurrenceFrequency.DAILY }, xpReward: 50,
        });
      const [a, b] = [await make('Una'), await make('Dos')];
      await activities.getTodayActivities(project.id, user.id).catch(() => undefined);
      await dataSource.query(`INSERT INTO activity_logs (activity_id, user_id, execution_date) VALUES ($1, $3, $4), ($2, $3, $4) ON CONFLICT DO NOTHING`, [a.id, b.id, user.id, today()]);

      expect(await companion.getCompanion(user.id, today())).toMatchObject({ mood: 'CALM', pendingToday: 2 });
      await activities.completeActivity(project.id, a.id, user.id, {});
      expect(await companion.getCompanion(user.id, today())).toMatchObject({ mood: 'HAPPY', completedToday: 1, pendingToday: 1 });
      await activities.completeActivity(project.id, b.id, user.id, {});
      expect(await companion.getCompanion(user.id, today())).toMatchObject({ mood: 'RESTING', completedToday: 2, pendingToday: 0 });
    });

    it('una tarea en curso sin moverse hace más de 48 h cansa a Kibo; una reciente no', async () => {
      const user = await createUser('kibocansado');
      const project = await dataSource.getRepository(Project).save({ name: 'Cansancio', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      const act = await dataSource.getRepository(Activity).save({
        projectId: project.id, assignedTo: user.id, title: 'Vieja', activityType: ActivityType.ONCE, dueDate: utcDay(-5), xpReward: 50,
      });
      const log = await dataSource.getRepository(ActivityLog).save({
        activityId: act.id, userId: user.id, executionDate: utcDay(-5), status: LogStatus.IN_PROGRESS,
      });
      await dataSource.query(`UPDATE activity_logs SET status_changed_at = now() - interval '47 hours' WHERE id = $1`, [log.id]);
      expect((await companion.getCompanion(user.id, today())).stagnantCount).toBe(0);
      await dataSource.query(`UPDATE activity_logs SET status_changed_at = now() - interval '49 hours' WHERE id = $1`, [log.id]);
      expect(await companion.getCompanion(user.id, today())).toMatchObject({ mood: 'TIRED', stagnantCount: 1 });
    });

    it('duración inválida da 400; un segundo enfoque a la vez da 409 (también en carrera)', async () => {
      const user = await createUser('foco');
      await expect(companion.startFocus(user.id, 7)).rejects.toMatchObject({ status: 400 });
      await expect(companion.startFocus(user.id, 120)).rejects.toMatchObject({ status: 400 });

      const attempts = await Promise.allSettled([companion.startFocus(user.id, 25), companion.startFocus(user.id, 25)]);
      expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
      expect((attempts.find((a) => a.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
    });

    it('completar antes de tiempo da 400 y no paga ni cierra el enfoque', async () => {
      const user = await createUser('focoprisa');
      const f = await companion.startFocus(user.id, 25);
      await backdate(f.id, 10);

      await expect(companion.completeFocus(user.id, f.id, today())).rejects.toMatchObject({ status: 400 });

      expect((await companion.getFocus(user.id, f.id)).status).toBe('ACTIVE');
      expect((await ledger(user.id))[0]).toBe(0);
    });

    it('completar al terminar paga 2 monedas por bloque de 5 min, deja EARN_FOCUS y el libro cuadra', async () => {
      const user = await createUser('focook');
      const f = await companion.startFocus(user.id, 25);
      await backdate(f.id, 26);

      const done = await companion.completeFocus(user.id, f.id, today());

      expect(done).toMatchObject({ coinsEarned: 10, coinBalance: 10, session: { status: 'COMPLETED', rewardCoins: 10 } });
      const rows = (await dataSource.query(`SELECT amount, reference_id FROM coin_transactions WHERE user_id = $1 AND type = 'EARN_FOCUS'`, [user.id])) as { amount: number; reference_id: string }[];
      expect(rows).toEqual([{ amount: 10, reference_id: f.id }]);
      const [balance, sum] = await ledger(user.id);
      expect(balance).toBe(sum);
      // y ya se puede empezar otro
      await expect(companion.startFocus(user.id, 25)).resolves.toMatchObject({ status: 'ACTIVE' });
    });

    it('cerrar dos veces a la vez: uno cobra, el otro recibe 409, una sola fila EARN_FOCUS', async () => {
      const user = await createUser('focodoble');
      const f = await companion.startFocus(user.id, 25);
      await backdate(f.id, 30);

      const attempts = await Promise.allSettled([companion.completeFocus(user.id, f.id, today()), companion.completeFocus(user.id, f.id, today())]);

      expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
      expect((attempts.find((a) => a.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
      const n = (await dataSource.query(`SELECT COUNT(*)::int AS c FROM coin_transactions WHERE user_id = $1 AND type = 'EARN_FOCUS'`, [user.id])) as { c: number }[];
      expect(n[0].c).toBe(1);
    });

    it('el enfoque comparte el tope diario con las tareas: con el tope casi agotado paga solo lo que queda', async () => {
      const user = await createUser('focotope');
      await dataSource.query(`UPDATE gamification_settings SET daily_coin_cap = 60 WHERE id = 1`);
      try {
        await dataSource.transaction((m) => wallet.credit(m, user.id, 55, CoinTransactionType.EARN_TASK, null));
        const f = await companion.startFocus(user.id, 25);
        await backdate(f.id, 30);

        const done = await companion.completeFocus(user.id, f.id, today());

        expect(done.coinsEarned).toBe(5);
        const [balance, sum] = await ledger(user.id);
        expect([balance, sum]).toEqual([60, 60]);
      } finally {
        await dataSource.query(`UPDATE gamification_settings SET daily_coin_cap = 200 WHERE id = 1`);
      }
    });

    it('abandonar no paga; uno ajeno da 404; uno ya cerrado da 409', async () => {
      const user = await createUser('focoabandona');
      const other = await createUser('focoajeno');
      const f = await companion.startFocus(user.id, 25);

      await expect(companion.getFocus(other.id, f.id)).rejects.toMatchObject({ status: 404 });
      await expect(companion.abandonFocus(other.id, f.id)).rejects.toMatchObject({ status: 404 });
      await expect(companion.completeFocus(other.id, f.id, today())).rejects.toMatchObject({ status: 404 });

      expect(await companion.abandonFocus(user.id, f.id)).toMatchObject({ status: 'ABANDONED' });
      await expect(companion.abandonFocus(user.id, f.id)).rejects.toMatchObject({ status: 409 });
      await expect(companion.completeFocus(user.id, f.id, today())).rejects.toMatchObject({ status: 409 });
      expect((await ledger(user.id))[0]).toBe(0);
    });
  });

  describe('Cierre de jornada: día de descanso y resumen', () => {
    const today = (): string => utcDay(0);
    const itemId = async (code: string): Promise<string> => (await dataSource.getRepository(ShopItem).findOneByOrFail({ code })).id;
    const givePass = async (userId: string, qty: number): Promise<void> => {
      await dataSource.query(`INSERT INTO user_inventory (user_id, item_id, quantity) VALUES ($1, $2, $3)`, [userId, await itemId('REST_DAY'), qty]);
    };
    const passes = async (userId: string): Promise<number> =>
      Number(((await dataSource.query(`SELECT COALESCE(SUM(quantity),0)::int q FROM user_inventory WHERE user_id = $1`, [userId])) as { q: number }[])[0].q);

    it('programar el descanso gasta un pase y fija mañana; el resumen lo refleja', async () => {
      const user = await createUser('descanso');
      await givePass(user.id, 2);

      const result = await companion.scheduleRestDay(user.id, today());

      expect(result).toEqual({ restDayOn: utcDay(1), restDayAvailableCount: 1 });
      expect(await passes(user.id)).toBe(1);
      const wrap = (await companion.getCompanion(user.id, today())).dailyWrapUp;
      expect(wrap).toMatchObject({ restDayActiveTomorrow: true, restDayAvailableCount: 1 });
    });

    it('sin pase da 409 y no cambia nada; con uno ya programado también 409 y no gasta otro', async () => {
      const user = await createUser('sinpase');
      await expect(companion.scheduleRestDay(user.id, today())).rejects.toMatchObject({ status: 409 });
      expect((await dataSource.query(`SELECT rest_day_on FROM users WHERE id = $1`, [user.id]) as { rest_day_on: string | null }[])[0].rest_day_on).toBeNull();

      await givePass(user.id, 2);
      await companion.scheduleRestDay(user.id, today());
      await expect(companion.scheduleRestDay(user.id, today())).rejects.toMatchObject({ status: 409 });
      expect(await passes(user.id)).toBe(1);
    });

    it('dos programaciones simultáneas gastan un solo pase', async () => {
      const user = await createUser('descansodoble');
      await givePass(user.id, 3);
      const attempts = await Promise.allSettled([companion.scheduleRestDay(user.id, today()), companion.scheduleRestDay(user.id, today())]);
      expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
      expect((attempts.find((a) => a.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
      expect(await passes(user.id)).toBe(2);
    });

    it('un día de descanso activo hoy pone a Kibo a descansar y protege la racha', async () => {
      const user = await createUser('descansohoy');
      await dataSource.query(`UPDATE users SET rest_day_on = $2, current_streak = 4 WHERE id = $1`, [user.id, today()]);
      const summary = await companion.getCompanion(user.id, today());
      expect(summary).toMatchObject({ mood: 'RESTING', restDayActive: true });
      expect(summary.dailyWrapUp.streakProtected).toBe(true);
    });

    it('la racha sobrevive a un día de descanso: racha 6, descanso ayer, completo hoy → 7 sin gastar congeladores', async () => {
      const user = await createUser('rachadescanso');
      const project = await dataSource.getRepository(Project).save({ name: 'Descanso', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      const task = await dataSource.getRepository(Activity).save({
        projectId: project.id, assignedTo: null, title: 'Diaria', activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY }, xpReward: 50,
      });
      await dataSource.query(`UPDATE users SET current_streak = 6, last_completed_date = $2, rest_day_on = $3 WHERE id = $1`, [user.id, utcDay(-2), utcDay(-1)]);

      const done = await activities.completeActivity(project.id, task.id, user.id, {});

      expect(done.currentStreak).toBe(7);
      expect(done.streakFreezeUsed).toBe(0);
    });

    it('sin descanso programado la misma racha se reinicia en 1', async () => {
      const user = await createUser('sindescanso');
      const project = await dataSource.getRepository(Project).save({ name: 'Sin descanso', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      const task = await dataSource.getRepository(Activity).save({
        projectId: project.id, assignedTo: null, title: 'Diaria', activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY }, xpReward: 50,
      });
      await dataSource.query(`UPDATE users SET current_streak = 6, last_completed_date = $2 WHERE id = $1`, [user.id, utcDay(-2)]);
      expect((await activities.completeActivity(project.id, task.id, user.id, {})).currentStreak).toBe(1);
    });

    it('el resumen cuenta XP y monedas ganadas hoy y no cuenta los gastos ni los ajustes', async () => {
      const user = await createUser('resumen');
      const project = await dataSource.getRepository(Project).save({ name: 'Resumen', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      const task = await dataSource.getRepository(Activity).save({
        projectId: project.id, assignedTo: null, title: 'Diaria', activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY }, xpReward: 100,
      });
      await dataSource.transaction((m) => wallet.credit(m, user.id, 500, CoinTransactionType.ADMIN_ADJUST, null));
      const done = await activities.completeActivity(project.id, task.id, user.id, {});
      await dataSource.transaction((m) => wallet.debit(m, user.id, 100, CoinTransactionType.SPEND_SHOP, null));

      const wrap = (await companion.getCompanion(user.id, today())).dailyWrapUp;

      expect(wrap).toMatchObject({ completedToday: 1, xpEarnedToday: done.xpEarned, coinsEarnedToday: done.coinsEarned, streakProtected: true });
    });
  });

  describe('Ficha: maestrías y libro con nombres', () => {
    it('cuenta recurrentes, únicas y de equipo en una sola consulta, solo las completadas con recompensa', async () => {
      const user = await createUser('maestria');
      const mate = await createUser('compañero');
      const solo = await dataSource.getRepository(Project).save({ name: 'Solo', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: solo.id, userId: user.id, role: ProjectRole.OWNER });
      const team = await dataSource.getRepository(Project).save({ name: 'Equipo', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save([
        { projectId: team.id, userId: user.id, role: ProjectRole.OWNER },
        { projectId: team.id, userId: mate.id, role: ProjectRole.MEMBER },
      ]);
      const make = (projectId: string, type: ActivityType, title: string) =>
        dataSource.getRepository(Activity).save({
          projectId, assignedTo: null, title, activityType: type, xpReward: 50,
          ...(type === ActivityType.RECURRING ? { recurrencePattern: { freq: RecurrenceFrequency.DAILY } } : { dueDate: utcDay(-1) }),
        });
      const logFor = (activityId: string, day: string, status: LogStatus, xp: number) =>
        dataSource.query(`INSERT INTO activity_logs (activity_id, user_id, execution_date, status, xp_earned) VALUES ($1, $2, $3, $4, $5)`, [activityId, user.id, day, status, xp]);

      const rec = await make(solo.id, ActivityType.RECURRING, 'Diaria solo');
      const once = await make(solo.id, ActivityType.ONCE, 'Única solo');
      const teamRec = await make(team.id, ActivityType.RECURRING, 'Diaria equipo');
      await logFor(rec.id, utcDay(-3), LogStatus.COMPLETED, 50);
      await logFor(rec.id, utcDay(-2), LogStatus.COMPLETED, 50);
      await logFor(rec.id, utcDay(-1), LogStatus.COMPLETED, 0); // sin recompensa: no cuenta
      await logFor(rec.id, utcDay(0), LogStatus.PENDING, 0); // no completada: no cuenta
      await logFor(once.id, utcDay(-1), LogStatus.COMPLETED, 60);
      await logFor(teamRec.id, utcDay(-2), LogStatus.COMPLETED, 50);

      const summary = await profile.getSummary(user.id);

      expect(summary).toMatchObject({ recurringCompleted: 3, onceCompleted: 1, teamCompleted: 1 });
      expect(summary.masteries.map((m) => m.count)).toEqual([3, 1, 1]);
      expect(summary.masteries[0]).toMatchObject({ level: 1, progressPercent: 60, nextAt: 5 });
    });

    it('un usuario sin tareas tiene todo en nivel 1', async () => {
      const user = await createUser('sinmaestria');
      const summary = await profile.getSummary(user.id);
      expect(summary).toMatchObject({ recurringCompleted: 0, onceCompleted: 0, teamCompleted: 0 });
      expect(summary.masteries.every((m) => m.level === 1 && m.progressPercent === 0)).toBe(true);
    });

    it('el libro dice qué fue cada movimiento: la tarea ganada o el artículo comprado', async () => {
      const user = await createUser('libronombres');
      const project = await dataSource.getRepository(Project).save({ name: 'Libro', description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      const task = await dataSource.getRepository(Activity).save({
        projectId: project.id, assignedTo: null, title: 'Estudiar Angular', activityType: ActivityType.RECURRING,
        recurrencePattern: { freq: RecurrenceFrequency.DAILY }, xpReward: 100,
      });
      await activities.completeActivity(project.id, task.id, user.id, {});
      await dataSource.transaction((m) => wallet.credit(m, user.id, 100, CoinTransactionType.ADMIN_ADJUST, null));
      const freeze = await dataSource.getRepository(ShopItem).findOneByOrFail({ code: 'STREAK_FREEZE' });
      await shop.purchase(user.id, freeze.id);

      const { transactions } = await wallet.getWallet(user.id, 10);

      const byType = Object.fromEntries(transactions.map((t) => [t.type, t.label]));
      expect(byType).toMatchObject({ EARN_TASK: 'Estudiar Angular', SPEND_SHOP: 'Congelador de racha', ADMIN_ADJUST: null });
      // y el libro sigue cuadrando con el saldo
      const sum = transactions.reduce((a, t) => a + t.amount, 0);
      expect((await wallet.getWallet(user.id)).coinBalance).toBe(sum);
    });
  });

  describe('Pacto de enfoque diario', () => {
    const today = (): string => utcDay(0);
    const fund = (userId: string, amount: number) => dataSource.transaction((m) => wallet.credit(m, userId, amount, CoinTransactionType.ADMIN_ADJUST, null));
    const ledger = async (userId: string): Promise<[number, number]> => {
      const r = (await dataSource.query(
        `SELECT u.coin_balance::int AS b, COALESCE((SELECT SUM(amount) FROM coin_transactions WHERE user_id = u.id), 0)::int AS s FROM users u WHERE u.id = $1`,
        [userId],
      )) as { b: number; s: number }[];
      return [r[0].b, r[0].s];
    };
    const rowsOfType = async (userId: string, type: string): Promise<{ amount: number; reference_id: string }[]> =>
      (await dataSource.query(`SELECT amount, reference_id FROM coin_transactions WHERE user_id = $1 AND type = $2`, [userId, type])) as {
        amount: number;
        reference_id: string;
      }[];

    const world = async (name: string, habits: number) => {
      const user = await createUser(name);
      const project = await dataSource.getRepository(Project).save({ name: `Pacto ${name}`, description: null, ownerId: user.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: user.id, role: ProjectRole.OWNER });
      const tasks: Activity[] = [];
      for (let i = 0; i < habits; i += 1) {
        tasks.push(
          await dataSource.getRepository(Activity).save({
            projectId: project.id, assignedTo: null, title: `Hábito ${i}`, activityType: ActivityType.RECURRING,
            recurrencePattern: { freq: RecurrenceFrequency.DAILY }, xpReward: 40,
          }),
        );
      }
      return { user, project, tasks };
    };
    const done = (w: { user: User; project: Project }, task: Activity) => activities.completeActivity(w.project.id, task.id, w.user.id, {});

    it('sellar descuenta la apuesta, deja CONTRACT_STAKE con el id del pacto y el libro cuadra', async () => {
      const w = await world('pactouno', 0);
      await fund(w.user.id, 100);

      const { contract: view, coinBalance } = await contracts.create(w.user.id, 40, today());

      expect(coinBalance).toBe(60);
      expect(view).toMatchObject({ stakeCoins: 40, payoutCoins: 60, targetCompletions: 3, progress: 0, status: 'ACTIVE', claimable: false });
      expect(await rowsOfType(w.user.id, 'CONTRACT_STAKE')).toEqual([{ amount: -40, reference_id: view.id }]);
      const [balance, sum] = await ledger(w.user.id);
      expect([balance, sum]).toEqual([60, 60]);
    });

    it('doble apuesta, apuesta inválida y saldo insuficiente dan 409 y no dejan rastro', async () => {
      const w = await world('pactodos', 0);
      await fund(w.user.id, 100);
      await expect(contracts.create(w.user.id, 41, today())).rejects.toMatchObject({ status: 409 });
      await contracts.create(w.user.id, 40, today());
      await expect(contracts.create(w.user.id, 80, today())).rejects.toMatchObject({ status: 409 });
      expect((await rowsOfType(w.user.id, 'CONTRACT_STAKE')).length).toBe(1);

      const poor = await world('pactopobre', 0);
      await fund(poor.user.id, 30);
      await expect(contracts.create(poor.user.id, 40, today())).rejects.toMatchObject({ status: 409 });
      const n = (await dataSource.query(`SELECT COUNT(*)::int c FROM commitment_contracts WHERE user_id = $1`, [poor.user.id])) as { c: number }[];
      expect(n[0].c).toBe(0);
      expect((await ledger(poor.user.id))[0]).toBe(30);
    });

    it('dos pactos a la vez: uno entra y el otro recibe 409 (una sola apuesta descontada)', async () => {
      const w = await world('pactocarrera', 0);
      await fund(w.user.id, 200);
      const attempts = await Promise.allSettled([contracts.create(w.user.id, 40, today()), contracts.create(w.user.id, 80, today())]);
      expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
      expect((attempts.find((a) => a.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
      expect((await rowsOfType(w.user.id, 'CONTRACT_STAKE')).length).toBe(1);
    });

    it('solo cuentan las tareas completadas DESPUÉS de sellar; con 3, se cobra una vez y el libro cuadra', async () => {
      const w = await world('pactotres', 4);
      await fund(w.user.id, 100);
      await done(w, w.tasks[0]); // antes de sellar: no cuenta
      const { contract: view } = await contracts.create(w.user.id, 40, today());
      expect(view.progress).toBe(0);

      await done(w, w.tasks[1]);
      await done(w, w.tasks[2]);
      expect((await contracts.getToday(w.user.id, today())).contract).toMatchObject({ progress: 2, claimable: false });
      await expect(contracts.claim(w.user.id, today())).rejects.toMatchObject({ status: 409 });

      await done(w, w.tasks[3]);
      expect((await contracts.getToday(w.user.id, today())).contract).toMatchObject({ progress: 3, claimable: true });
      const paid = await contracts.claim(w.user.id, today());

      expect(paid.coinsEarned).toBe(60);
      expect(await rowsOfType(w.user.id, 'CONTRACT_PAYOUT')).toEqual([{ amount: 60, reference_id: view.id }]);
      expect((await contracts.getToday(w.user.id, today())).contract).toMatchObject({ status: 'WON', claimable: false });
      await expect(contracts.claim(w.user.id, today())).rejects.toMatchObject({ status: 409 });
      const [balance, sum] = await ledger(w.user.id);
      expect(balance).toBe(sum);
    });

    it('dos reclamos simultáneos: 200 y 409, una sola fila CONTRACT_PAYOUT', async () => {
      const w = await world('pactoreclamo', 3);
      await fund(w.user.id, 100);
      await contracts.create(w.user.id, 80, today());
      for (const t of w.tasks) await done(w, t);

      const attempts = await Promise.allSettled([contracts.claim(w.user.id, today()), contracts.claim(w.user.id, today())]);

      expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
      expect((attempts.find((a) => a.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
      const payouts = await rowsOfType(w.user.id, 'CONTRACT_PAYOUT');
      expect(payouts).toHaveLength(1);
      expect(payouts[0].amount).toBe(120);
    });

    it('las tareas recién creadas (sin recompensa) no avanzan el pacto', async () => {
      const w = await world('pactofalso', 0);
      await fund(w.user.id, 100);
      await contracts.create(w.user.id, 40, today());
      for (let i = 0; i < 3; i += 1) {
        const fresh = await dataSource.getRepository(Activity).save({
          projectId: w.project.id, assignedTo: null, title: `Recién ${i}`, activityType: ActivityType.ONCE, dueDate: today(), xpReward: 50,
        });
        const result = await activities.completeActivity(w.project.id, fresh.id, w.user.id, {});
        expect(result.rewardWithheld).toBe(true);
      }
      expect((await contracts.getToday(w.user.id, today())).contract).toMatchObject({ progress: 0, claimable: false });
      await expect(contracts.claim(w.user.id, today())).rejects.toMatchObject({ status: 409 });
    });

    it('un pacto de ayer sin reclamar vence (LOST) sin devolver la apuesta, y hoy se puede sellar otro', async () => {
      const w = await world('pactovencido', 0);
      await fund(w.user.id, 200);
      await dataSource.query(
        `INSERT INTO commitment_contracts (user_id, contract_date, stake_coins, payout_coins, target_completions) VALUES ($1, $2, 40, 60, 3)`,
        [w.user.id, utcDay(-1)],
      );
      await dataSource.transaction((m) => wallet.debit(m, w.user.id, 40, CoinTransactionType.CONTRACT_STAKE, null));

      const view = await contracts.getToday(w.user.id, today());

      expect(view.contract).toBeNull();
      const old = (await dataSource.query(`SELECT status, settled_at FROM commitment_contracts WHERE user_id = $1`, [w.user.id])) as { status: string; settled_at: Date | null }[];
      expect(old[0].status).toBe('LOST');
      expect(old[0].settled_at).not.toBeNull();
      expect((await ledger(w.user.id))[0]).toBe(160);
      await expect(contracts.create(w.user.id, 40, today())).resolves.toMatchObject({ contract: { status: 'ACTIVE' } });
    });

    it('cada usuario ve solo su pacto', async () => {
      const a = await world('pactoa', 0);
      const b = await world('pactob', 0);
      await fund(a.user.id, 100);
      await contracts.create(a.user.id, 40, today());
      expect((await contracts.getToday(b.user.id, today())).contract).toBeNull();
      await expect(contracts.claim(b.user.id, today())).rejects.toMatchObject({ status: 409 });
    });
  });

  describe('Avatar por capas', () => {
    const itemId = async (code: string): Promise<string> => (await dataSource.getRepository(ShopItem).findOneByOrFail({ code })).id;
    const setLevel = (userId: string, level: number) => dataSource.query(`UPDATE users SET current_level = $2 WHERE id = $1`, [userId, level]);
    const fund = (userId: string, amount: number) => dataSource.transaction((m) => wallet.credit(m, userId, amount, CoinTransactionType.ADMIN_ADJUST, null));

    it('un usuario nuevo tiene la configuración por defecto y ningún accesorio', async () => {
      const user = await createUser('avatarnuevo');
      expect(await avatar.get(user.id)).toEqual({
        avatarConfig: { skinTone: 's2', hairStyle: 'h1', hairColor: 'c1', accentKey: 'crimson' },
        avatarLoadout: { skinTone: 's2', hairStyle: 'h1', hairColor: 'c1', accentKey: 'crimson', headgear: null, eyewear: null, frame: null },
      });
    });

    it('cambiar preferencias base las guarda, es parcial y no toca nada más', async () => {
      const user = await createUser('avatarcambia');
      const view = await avatar.update(user.id, { hairColor: 'c3', accentKey: 'arcane' });
      expect(view.avatarConfig).toEqual({ skinTone: 's2', hairStyle: 'h1', hairColor: 'c3', accentKey: 'arcane' });
      const again = await avatar.update(user.id, { skinTone: 's4' });
      expect(again.avatarConfig).toEqual({ skinTone: 's4', hairStyle: 'h1', hairColor: 'c3', accentKey: 'arcane' });
      const xp = (await dataSource.query(`SELECT total_xp, coin_balance FROM users WHERE id = $1`, [user.id])) as { total_xp: number; coin_balance: number }[];
      expect(xp[0]).toEqual({ total_xp: 0, coin_balance: 0 });
    });

    it('valores fuera del catálogo que lleguen al servicio se ignoran y el guardado sigue siendo válido', async () => {
      const user = await createUser('avatarmalo');
      const view = await avatar.update(user.id, { hairColor: '#ff00ff', hairStyle: 'mohawk' } as never);
      expect(view.avatarConfig).toEqual({ skinTone: 's2', hairStyle: 'h1', hairColor: 'c1', accentKey: 'crimson' });
    });

    it('los accesorios salen solo del inventario EQUIPADO: comprar no basta, y desequipar los quita', async () => {
      const user = await createUser('avataraccesorios');
      await setLevel(user.id, 5);
      await fund(user.id, 1000);
      const hat = await itemId('HAT_WIZARD');
      const visor = await itemId('VISOR_TACTICAL');
      await shop.purchase(user.id, hat);
      await shop.purchase(user.id, visor);
      expect((await avatar.get(user.id)).avatarLoadout).toMatchObject({ headgear: null, eyewear: null });

      await shop.setEquipped(user.id, hat, true);
      await shop.setEquipped(user.id, visor, true);
      expect((await avatar.get(user.id)).avatarLoadout).toMatchObject({ headgear: 'wizard', eyewear: 'tactical', frame: null });

      await shop.setEquipped(user.id, hat, false);
      expect((await avatar.get(user.id)).avatarLoadout).toMatchObject({ headgear: null, eyewear: 'tactical' });
    });

    it('equipar uno del mismo tipo libera el anterior; la paleta o el título equipados no aparecen en el avatar', async () => {
      const user = await createUser('avatarcambiohat');
      await setLevel(user.id, 5);
      await fund(user.id, 2000);
      const [wizard, crown, palette, title] = [await itemId('HAT_WIZARD'), await itemId('HAT_CROWN'), await itemId('PALETTE_GOLD'), await itemId('TITLE_CHRONICLER')];
      for (const id of [wizard, crown, palette, title]) await shop.purchase(user.id, id);
      for (const id of [wizard, crown, palette, title]) await shop.setEquipped(user.id, id, true);

      const loadout = (await avatar.get(user.id)).avatarLoadout;

      expect(loadout.headgear).toBe('crown');
      expect(Object.values(loadout)).not.toContain('gold');
      expect(Object.values(loadout)).not.toContain('title');
    });

    it('no se puede equipar un accesorio que no se tiene (403) y los de otro usuario no se ven', async () => {
      const a = await createUser('avatardueno');
      const b = await createUser('avatarajeno');
      await setLevel(a.id, 5);
      await fund(a.id, 500);
      const frame = await itemId('FRAME_CRIMSON');
      await shop.purchase(a.id, frame);
      await shop.setEquipped(a.id, frame, true);

      await expect(shop.setEquipped(b.id, frame, true)).rejects.toMatchObject({ status: 403 });
      expect((await avatar.get(b.id)).avatarLoadout.frame).toBeNull();
      expect((await avatar.get(a.id)).avatarLoadout.frame).toBe('crimson');
    });
  });

  describe('Descanso en reportes y avatares de miembros', () => {
    const projects = (): ProjectsRepository => new ProjectsRepository(dataSource);
    const rest = (userId: string, date: string): Promise<unknown> =>
      dataSource.query(`INSERT INTO user_rest_days (user_id, rest_date) VALUES ($1, $2)`, [userId, date]);

    const setup = async (username: string) => {
      const owner = await createUser(username);
      const project = await dataSource.getRepository(Project).save({ name: `P ${username}`, description: null, ownerId: owner.id });
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: owner.id, role: ProjectRole.OWNER });
      const task = async (title: string, date: string, status: LogStatus, xp = 0) => {
        const activity = await dataSource.getRepository(Activity).save({
          projectId: project.id, assignedTo: owner.id, title, activityType: ActivityType.ONCE, dueDate: date, xpReward: 100,
        });
        await dataSource.getRepository(ActivityLog).save({ activityId: activity.id, userId: owner.id, executionDate: date, status, xpEarned: xp });
        return activity;
      };
      return { owner, project, task };
    };

    it('lo no completado en un día de descanso no cuenta: ni pendiente, ni programado, ni en el % de cumplimiento', async () => {
      const { owner, project, task } = await setup('descansorep');
      await task('Excusada', utcDay(-2), LogStatus.PENDING);
      await task('Pendiente real', utcDay(-1), LogStatus.PENDING);
      await task('Hecha en descanso', utcDay(-3), LogStatus.COMPLETED, 100);
      await rest(owner.id, utcDay(-2));
      await rest(owner.id, utcDay(-3));

      const summary = await reports.getProjectSummary(project.id);
      expect(summary).toMatchObject({ completedTasks: 1, pendingTasks: 1, restExcusedTasks: 1, completionPercentage: 50 });

      const progress = await reports.getActivityProgress(project.id);
      expect(progress.find((a) => a.title === 'Excusada')).toMatchObject({ scheduledCount: 0, pendingCount: 0, completionPercentage: 0 });
      expect(progress.find((a) => a.title === 'Hecha en descanso')).toMatchObject({ scheduledCount: 1, completedCount: 1 });

      const trends = await reports.getProjectTrends(project.id, { from: utcDay(-3), to: utcDay(-1) });
      expect(trends.series.map((p) => p.totalScheduledCount)).toEqual([1, 0, 1]);

      const members = await reports.getMemberContributions(project.id);
      expect(members[0]).toMatchObject({ assignedTasksCount: 2, completedTasksCount: 1, completionPercentage: 50 });

      const card = (await projects().getUserProjects(owner.id)).find((p) => p.id === project.id);
      expect(card).toMatchObject({ completedTasksCount: 1, totalTasksCount: 2 });
    });

    it('sin descanso todo queda como antes, y el descanso de otro miembro no excusa mis tareas', async () => {
      const { owner, project, task } = await setup('sinrestrep');
      const otro = await createUser('descansaotro');
      await task('Pendiente', utcDay(-2), LogStatus.PENDING);
      await rest(otro.id, utcDay(-2));

      const summary = await reports.getProjectSummary(project.id);
      expect(summary).toMatchObject({ pendingTasks: 1, restExcusedTasks: 0, completionPercentage: 0 });
      expect((await projects().getUserProjects(owner.id)).find((p) => p.id === project.id)?.totalTasksCount).toBe(1);
    });

    it('Kibo no cuenta como pendiente lo de hoy si hoy es día de descanso', async () => {
      const { owner, task } = await setup('kibodescanso');
      await task('Hoy', utcDay(0), LogStatus.PENDING);
      expect((await companion.getCompanion(owner.id, utcDay(0))).pendingToday).toBe(1);
      await rest(owner.id, utcDay(0));
      expect((await companion.getCompanion(owner.id, utcDay(0))).pendingToday).toBe(0);
    });

    it('programar descansos distintos deja cada día en el historial, sin duplicar', async () => {
      const user = await createUser('historial');
      const pass = (await dataSource.getRepository(ShopItem).findOneByOrFail({ code: 'REST_DAY' })).id;
      await dataSource.query(`INSERT INTO user_inventory (user_id, item_id, quantity) VALUES ($1, $2, 2)`, [user.id, pass]);

      await companion.scheduleRestDay(user.id, utcDay(-5));
      await companion.scheduleRestDay(user.id, utcDay(0));

      const rows = (await dataSource.query(`SELECT rest_date::text AS d FROM user_rest_days WHERE user_id = $1 ORDER BY rest_date`, [user.id])) as { d: string }[];
      expect(rows.map((r) => r.d)).toEqual([utcDay(-4), utcDay(1)]);
    });

    it('los miembros traen su avatar en una consulta: accesorio equipado sí, comprado sin equipar no', async () => {
      const { owner, project } = await setup('avatarequipo');
      const beto2 = await createUser('avatarbeto');
      await dataSource.getRepository(ProjectMember).save({ projectId: project.id, userId: beto2.id, role: ProjectRole.MEMBER });
      await dataSource.query(`UPDATE users SET current_level = 5 WHERE id = ANY($1)`, [[owner.id, beto2.id]]);
      await dataSource.transaction((m) => wallet.credit(m, owner.id, 500, CoinTransactionType.ADMIN_ADJUST, null));
      await dataSource.transaction((m) => wallet.credit(m, beto2.id, 500, CoinTransactionType.ADMIN_ADJUST, null));
      const visor = (await dataSource.getRepository(ShopItem).findOneByOrFail({ code: 'VISOR_TACTICAL' })).id;
      const hat = (await dataSource.getRepository(ShopItem).findOneByOrFail({ code: 'HAT_WIZARD' })).id;
      await shop.purchase(owner.id, visor);
      await shop.setEquipped(owner.id, visor, true);
      await shop.purchase(beto2.id, hat); // comprado, no equipado

      const detail = await projects().findProjectByIdWithMembers(project.id);
      const byName = new Map(detail?.members.map((m) => [m.user?.username, m.user?.avatarLoadout]));
      expect(byName.get('avatarequipo')).toMatchObject({ eyewear: 'tactical', headgear: null });
      expect(byName.get('avatarbeto')).toMatchObject({ eyewear: null, headgear: null, skinTone: 's2' });

      const contributions = await reports.getMemberContributions(project.id);
      expect(contributions.find((c) => c.username === 'avatarequipo')?.avatarLoadout.eyewear).toBe('tactical');
      expect(contributions.find((c) => c.username === 'avatarbeto')?.avatarLoadout.headgear).toBeNull();
    });
  });
});
