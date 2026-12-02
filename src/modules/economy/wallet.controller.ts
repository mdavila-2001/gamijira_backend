import { Controller, DefaultValuePipe, Get, HttpCode, HttpStatus, ParseIntPipe, Query } from '@nestjs/common';
import { GetUser } from '../../common/decorators/get-user.decorator.js';
import { WalletService, WalletSummary } from './wallet.service.js';

@Controller('me')
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  /** Saldo de monedas del usuario autenticado y sus últimos movimientos (por defecto 20, máximo 100). */
  @Get('wallet')
  @HttpCode(HttpStatus.OK)
  async getWallet(
    @GetUser('userId') userId: string,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ): Promise<WalletSummary> {
    return this.wallet.getWallet(userId, limit);
  }
}
