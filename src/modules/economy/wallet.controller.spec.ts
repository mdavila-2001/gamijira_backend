import { describe, expect, it, vi } from 'vitest';
import { WalletController } from './wallet.controller.js';
import { WalletService } from './wallet.service.js';

describe('WalletController', () => {
  it('devuelve la billetera del usuario autenticado con el límite pedido', async () => {
    const summary = { coinBalance: 95, transactions: [] };
    const service = { getWallet: vi.fn().mockResolvedValue(summary) };
    const controller = new WalletController(service as unknown as WalletService);

    await expect(controller.getWallet('user-1', 10)).resolves.toEqual(summary);
    expect(service.getWallet).toHaveBeenCalledWith('user-1', 10);
  });
});
