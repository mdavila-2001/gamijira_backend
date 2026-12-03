import { ConflictException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CoinTransactionType } from '../economy/entities/coin-transaction.entity.js';
import { WalletService } from '../economy/wallet.service.js';
import {
  calculateContractPayout,
  CONTRACT_DENIAL_MESSAGES,
  CONTRACT_STAKES,
  CONTRACT_TARGET,
  canCreateContract,
  evaluateContractStatus,
} from './contract.rules.js';

export interface ContractView {
  id: string;
  stakeCoins: number;
  payoutCoins: number;
  targetCompletions: number;
  /** Tareas con recompensa completadas hoy DESPUÉS de sellar el pacto (sin pasar de la meta). */
  progress: number;
  /** `ACTIVE`, `WON` (ya reclamado) o `LOST`. */
  status: 'ACTIVE' | 'WON' | 'LOST';
  claimable: boolean;
}

export interface ContractToday {
  contract: ContractView | null;
  stakes: { stakeCoins: number; payoutCoins: number }[];
  targetCompletions: number;
}

export const CONTRACT_NOT_CLAIMABLE_MESSAGE = 'Aún no cumples el pacto de hoy o ya lo reclamaste.';

interface ContractRow {
  id: string;
  stakeCoins: number;
  payoutCoins: number;
  targetCompletions: number;
  status: 'ACTIVE' | 'WON' | 'LOST';
  contractDate: string;
  createdAt: Date;
}

const COLUMNS = `id, stake_coins AS "stakeCoins", payout_coins AS "payoutCoins", target_completions AS "targetCompletions",
  status, contract_date::text AS "contractDate", created_at AS "createdAt"`;

@Injectable()
export class ContractsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly wallet: WalletService,
  ) {}

  async getToday(userId: string, todayIso: string): Promise<ContractToday> {
    await this.settleExpired(this.dataSource, userId, todayIso);
    const row = await this.findToday(this.dataSource, userId, todayIso);
    return {
      contract: row ? await this.toView(this.dataSource, userId, row, todayIso) : null,
      stakes: CONTRACT_STAKES.map((stakeCoins) => ({ stakeCoins, payoutCoins: calculateContractPayout(stakeCoins) })),
      targetCompletions: CONTRACT_TARGET,
    };
  }

  /** Sella el pacto: crea la fila (la restricción única impide dos por día) y descuenta la apuesta, todo junto. */
  async create(userId: string, stakeCoins: number, todayIso: string): Promise<{ contract: ContractView; coinBalance: number }> {
    return this.dataSource.transaction(async (manager) => {
      const users = (await manager.query(`SELECT coin_balance AS "coinBalance" FROM users WHERE id = $1 FOR UPDATE;`, [userId])) as {
        coinBalance: number;
      }[];
      await this.settleExpired(manager, userId, todayIso);
      const existing = await this.findToday(manager, userId, todayIso);
      const decision = canCreateContract({
        existingToday: existing !== null,
        stakeCoins,
        coinBalance: Number(users[0]?.coinBalance ?? 0),
      });
      if (!decision.ok) throw new ConflictException(CONTRACT_DENIAL_MESSAGES[decision.reason]);

      const rows = (await manager.query(
        `INSERT INTO commitment_contracts (user_id, contract_date, stake_coins, payout_coins, target_completions)
         VALUES ($1, $2::date, $3, $4, $5) RETURNING ${COLUMNS};`,
        [userId, todayIso, stakeCoins, calculateContractPayout(stakeCoins), CONTRACT_TARGET],
      )) as ContractRow[];
      const coinBalance = await this.wallet.debit(manager, userId, stakeCoins, CoinTransactionType.CONTRACT_STAKE, rows[0].id);
      return { contract: await this.toView(manager, userId, rows[0], todayIso), coinBalance };
    });
  }

  /** Cobra el pago. `UPDATE … WHERE status = 'ACTIVE'` garantiza un solo cobro aunque lleguen dos peticiones. */
  async claim(userId: string, todayIso: string): Promise<{ coinsEarned: number; coinBalance: number }> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query(`SELECT id FROM users WHERE id = $1 FOR UPDATE;`, [userId]);
      await this.settleExpired(manager, userId, todayIso);
      const row = await this.findToday(manager, userId, todayIso);
      if (!row) throw new ConflictException(CONTRACT_NOT_CLAIMABLE_MESSAGE);
      const progress = await this.progressOf(manager, userId, row, todayIso);
      const status = evaluateContractStatus({ contract: row, completedTodayCount: progress, currentDate: todayIso });
      if (status !== 'WON' || row.status !== 'ACTIVE') throw new ConflictException(CONTRACT_NOT_CLAIMABLE_MESSAGE);

      const updated = (await manager.query(
        `UPDATE commitment_contracts SET status = 'WON', settled_at = now()
         WHERE id = $1 AND status = 'ACTIVE' RETURNING id;`,
        [row.id],
      )) as unknown;
      const claimed = (Array.isArray(updated) && Array.isArray(updated[0]) ? updated[0] : updated) as { id: string }[];
      if (!claimed[0]) throw new ConflictException(CONTRACT_NOT_CLAIMABLE_MESSAGE);
      const coinBalance = await this.wallet.credit(manager, userId, row.payoutCoins, CoinTransactionType.CONTRACT_PAYOUT, row.id);
      return { coinsEarned: row.payoutCoins, coinBalance };
    });
  }

  /** Liquidación perezosa: un pacto de un día anterior que sigue activo venció (una sola sentencia). */
  private async settleExpired(runner: Pick<DataSource, 'query'>, userId: string, todayIso: string): Promise<void> {
    await runner.query(
      `UPDATE commitment_contracts SET status = 'LOST', settled_at = now()
       WHERE user_id = $1 AND status = 'ACTIVE' AND contract_date < $2::date;`,
      [userId, todayIso],
    );
  }

  private async findToday(runner: Pick<DataSource, 'query'>, userId: string, todayIso: string): Promise<ContractRow | null> {
    const rows = (await runner.query(`SELECT ${COLUMNS} FROM commitment_contracts WHERE user_id = $1 AND contract_date = $2::date;`, [
      userId,
      todayIso,
    ])) as ContractRow[];
    return rows[0] ?? null;
  }

  /**
   * Tareas con recompensa completadas hoy después de sellar el pacto: así completar antes y apostar después
   * no sirve, y las tareas recién creadas (sin recompensa, `xp_earned = 0`) tampoco avanzan el pacto.
   */
  private async progressOf(runner: Pick<DataSource, 'query'>, userId: string, row: ContractRow, todayIso: string): Promise<number> {
    const rows = (await runner.query(
      `SELECT COUNT(*)::int AS n FROM activity_logs
       WHERE user_id = $1 AND status = 'COMPLETED' AND xp_earned > 0
         AND completed_at >= $2::timestamptz AND completed_at >= $3::date AND completed_at < $3::date + 1;`,
      [userId, row.createdAt, todayIso],
    )) as { n: number }[];
    return Number(rows[0]?.n ?? 0);
  }

  private async toView(runner: Pick<DataSource, 'query'>, userId: string, row: ContractRow, todayIso: string): Promise<ContractView> {
    const progress = await this.progressOf(runner, userId, row, todayIso);
    const status = evaluateContractStatus({ contract: row, completedTodayCount: progress, currentDate: todayIso });
    return {
      id: row.id,
      stakeCoins: row.stakeCoins,
      payoutCoins: row.payoutCoins,
      targetCompletions: row.targetCompletions,
      progress: Math.min(progress, row.targetCompletions),
      status: row.status === 'ACTIVE' ? 'ACTIVE' : row.status,
      claimable: row.status === 'ACTIVE' && status === 'WON',
    };
  }
}
