import { ConflictException, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { CoinTransactionType } from './entities/coin-transaction.entity.js';

export interface WalletMovement {
  id: string;
  amount: number;
  type: CoinTransactionType;
  referenceId: string | null;
  balanceAfter: number;
  createdAt: Date;
  /** Qué fue: el nombre del artículo comprado o el título de la tarea; null si no aplica (misión, cofre, enfoque). */
  label: string | null;
}

export interface WalletSummary {
  coinBalance: number;
  transactions: WalletMovement[];
}

export const INSUFFICIENT_COINS_MESSAGE = 'No tienes monedas suficientes para esta compra.';

/** Tipos que cuentan para el tope diario: lo ganado por tareas y por enfoque. */
const DAILY_CAP_TYPES = [CoinTransactionType.EARN_TASK, CoinTransactionType.EARN_FOCUS];

/**
 * Único punto por el que cambia el saldo de monedas. Cada variación hace dos cosas
 * en la misma transacción del llamador: actualiza `users.coin_balance` y deja una fila
 * en el libro `coin_transactions`. El `CHECK (coin_balance >= 0)` de la base impide el
 * saldo negativo aunque dos gastos lleguen a la vez.
 */
@Injectable()
export class WalletService {
  constructor(private readonly dataSource: DataSource) {}

  /** Suma monedas al saldo y deja el movimiento. `amount` debe ser positivo. */
  async credit(
    manager: EntityManager,
    userId: string,
    amount: number,
    type: CoinTransactionType,
    referenceId: string | null,
  ): Promise<number> {
    return this.move(manager, userId, Math.abs(amount), type, referenceId);
  }

  /**
   * Resta monedas del saldo y deja el movimiento. Si no alcanza, lanza 409 y no
   * se escribe nada (la transacción del llamador se revierte).
   */
  async debit(
    manager: EntityManager,
    userId: string,
    amount: number,
    type: CoinTransactionType,
    referenceId: string | null,
  ): Promise<number> {
    return this.move(manager, userId, -Math.abs(amount), type, referenceId);
  }

  /** Monedas ganadas hoy (día UTC) por tareas y enfoque, calculadas en SQL. */
  async earnedToday(manager: EntityManager, userId: string, dayIso: string): Promise<number> {
    const rows = (await manager.query(
      `
      SELECT COALESCE(SUM(amount), 0)::int AS total
      FROM coin_transactions
      WHERE user_id = $1
        AND type = ANY($2::coin_transaction_type[])
        AND created_at >= $3::date
        AND created_at <  $3::date + 1;
      `,
      [userId, DAILY_CAP_TYPES, dayIso],
    )) as { total: number }[];
    return Number(rows[0]?.total ?? 0);
  }

  async getWallet(userId: string, limit = 20): Promise<WalletSummary> {
    const [balanceRows, movements] = await Promise.all([
      this.dataSource.query(`SELECT coin_balance AS "coinBalance" FROM users WHERE id = $1;`, [userId]) as Promise<
        { coinBalance: number }[]
      >,
      this.dataSource.query(
        `
        SELECT t.id, t.amount, t.type, t.reference_id AS "referenceId",
               t.balance_after AS "balanceAfter", t.created_at AS "createdAt",
               COALESCE(s.name, a.title) AS "label"
        FROM coin_transactions t
        LEFT JOIN shop_items s ON t.type = 'SPEND_SHOP' AND s.id = t.reference_id
        LEFT JOIN activity_logs l ON t.type = 'EARN_TASK' AND l.id = t.reference_id
        LEFT JOIN activities a ON a.id = l.activity_id
        WHERE t.user_id = $1
        ORDER BY t.created_at DESC, t.id DESC
        LIMIT $2;
        `,
        [userId, Math.min(Math.max(limit, 1), 100)],
      ) as Promise<WalletMovement[]>,
    ]);
    return { coinBalance: Number(balanceRows[0]?.coinBalance ?? 0), transactions: movements };
  }

  private async move(
    manager: EntityManager,
    userId: string,
    signedAmount: number,
    type: CoinTransactionType,
    referenceId: string | null,
  ): Promise<number> {
    if (signedAmount === 0) {
      throw new Error('Un movimiento de monedas no puede ser de 0.');
    }

    let balanceAfter: number;
    try {
      const updated = (await manager.query(
        `UPDATE users SET coin_balance = coin_balance + $1 WHERE id = $2 RETURNING coin_balance;`,
        [signedAmount, userId],
      )) as unknown;
      // El driver de postgres devuelve [filas, cantidad] en los UPDATE ... RETURNING.
      const rows = Array.isArray(updated) && Array.isArray(updated[0]) ? updated[0] : updated;
      balanceAfter = Number((rows as { coin_balance: number }[])[0]?.coin_balance);
    } catch (error) {
      if ((error as { code?: string }).code === '23514') {
        throw new ConflictException(INSUFFICIENT_COINS_MESSAGE);
      }
      throw error;
    }

    await manager.query(
      `
      -- clock_timestamp() y no now(): dos movimientos de una misma transacción deben ordenarse.
      INSERT INTO coin_transactions (user_id, amount, type, reference_id, balance_after, created_at)
      VALUES ($1, $2, $3, $4, $5, clock_timestamp());
      `,
      [userId, signedAmount, type, referenceId, balanceAfter],
    );
    return balanceAfter;
  }
}
