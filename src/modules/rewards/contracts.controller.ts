import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { IsInt } from 'class-validator';
import { GetUser } from '../../common/decorators/get-user.decorator.js';
import { ContractsService, ContractToday, ContractView } from './contracts.service.js';

export class CreateContractDto {
  @IsInt()
  stakeCoins: number;
}

const todayIso = (): string => new Date().toISOString().split('T')[0];

@Controller('me/contract')
export class ContractsController {
  constructor(private readonly contracts: ContractsService) {}

  @Get('today')
  @HttpCode(HttpStatus.OK)
  getToday(@GetUser('userId') userId: string): Promise<ContractToday> {
    return this.contracts.getToday(userId, todayIso());
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@GetUser('userId') userId: string, @Body() dto: CreateContractDto): Promise<{ contract: ContractView; coinBalance: number }> {
    return this.contracts.create(userId, dto.stakeCoins, todayIso());
  }

  @Post('today/claim')
  @HttpCode(HttpStatus.OK)
  claim(@GetUser('userId') userId: string): Promise<{ coinsEarned: number; coinBalance: number }> {
    return this.contracts.claim(userId, todayIso());
  }
}
