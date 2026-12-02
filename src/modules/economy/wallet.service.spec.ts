import { ConflictException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { CoinTransactionType } from './entities/coin-transaction.entity.js';
import { INSUFFICIENT_COINS_MESSAGE, WalletService } from './wallet.service.js';

describe('WalletService', () => {
  const build = (queryImpl: (sql: string, params?: unknown[]) => unknown) => {
    const manager = { query: vi.fn(async (sql: string, params?: unknown[]) => queryImpl(sql, params)) };
    const service = new WalletService({} as DataSource);
    return { service, manager, asManager: manager as unknown as EntityManager };
  };

  it('credit suma al saldo y deja el movimiento con el saldo resultante', async () => {
    const { service, manager, asManager } = build((sql) =>
      sql.includes('UPDATE users') ? [[{ coin_balance: 90 }], 1] : [],
    );

    const balance = await service.credit(asManager, 'u1', 50, CoinTransactionType.EARN_TASK, 'log-1');

    expect(balance).toBe(90);
    expect(manager.query).toHaveBeenNthCalledWith(1, expect.stringContaining('coin_balance + $1'), [50, 'u1']);
    expect(manager.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO coin_transactions'),
      ['u1', 50, 'EARN_TASK', 'log-1', 90],
    );
  });

  it('acepta las dos formas en que el driver devuelve un UPDATE ... RETURNING', async () => {
    const plain = build((sql) => (sql.includes('UPDATE users') ? [{ coin_balance: 7 }] : []));

    expect(await plain.service.credit(plain.asManager, 'u1', 7, CoinTransactionType.EARN_QUEST, null)).toBe(7);
  });

  it('debit resta con signo negativo en el libro', async () => {
    const { service, manager, asManager } = build((sql) =>
      sql.includes('UPDATE users') ? [[{ coin_balance: 50 }], 1] : [],
    );

    await service.debit(asManager, 'u1', 150, CoinTransactionType.SPEND_SHOP, 'item-1');

    expect(manager.query).toHaveBeenNthCalledWith(1, expect.anything(), [-150, 'u1']);
    expect(manager.query).toHaveBeenNthCalledWith(2, expect.anything(), ['u1', -150, 'SPEND_SHOP', 'item-1', 50]);
  });

  it('un gasto sin saldo suficiente responde 409 y no escribe en el libro', async () => {
    const { service, manager, asManager } = build((sql) => {
      if (sql.includes('UPDATE users')) throw Object.assign(new Error('check violation'), { code: '23514' });
      return [];
    });

    await expect(service.debit(asManager, 'u1', 999, CoinTransactionType.SPEND_SHOP, null)).rejects.toThrow(
      new ConflictException(INSUFFICIENT_COINS_MESSAGE),
    );
    expect(manager.query).toHaveBeenCalledTimes(1);
  });

  it('otros errores de la base no se disfrazan de saldo insuficiente', async () => {
    const { service, asManager } = build(() => {
      throw Object.assign(new Error('conexión caída'), { code: '08006' });
    });

    await expect(service.credit(asManager, 'u1', 5, CoinTransactionType.EARN_TASK, null)).rejects.toThrow('conexión caída');
  });

  it('un movimiento de 0 monedas es un error de programación', async () => {
    const { service, asManager } = build(() => []);

    await expect(service.credit(asManager, 'u1', 0, CoinTransactionType.EARN_TASK, null)).rejects.toThrow();
  });

  it('earnedToday suma en SQL los tipos que cuentan para el tope, dentro del día UTC', async () => {
    const { service, manager, asManager } = build(() => [{ total: 130 }]);

    const total = await service.earnedToday(asManager, 'u1', '2026-12-02');

    expect(total).toBe(130);
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('SUM(amount)'),
      ['u1', ['EARN_TASK', 'EARN_FOCUS'], '2026-12-02'],
    );
  });

  it('getWallet acota el límite entre 1 y 100', async () => {
    const calls: unknown[][] = [];
    const dataSource = {
      query: vi.fn(async (sql: string, params: unknown[]) => {
        calls.push(params);
        return sql.includes('FROM users') ? [{ coinBalance: 12 }] : [];
      }),
    } as unknown as DataSource;
    const service = new WalletService(dataSource);

    const wallet = await service.getWallet('u1', 5000);
    await service.getWallet('u1', 0);

    expect(wallet).toEqual({ coinBalance: 12, transactions: [] });
    expect(calls.filter((p) => p.length === 2).map((p) => p[1])).toEqual([100, 1]);
  });
});
