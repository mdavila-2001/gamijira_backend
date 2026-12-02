import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { IsInt } from 'class-validator';
import { GetUser } from '../../common/decorators/get-user.decorator.js';
import { CompanionService, CompanionSummary, FocusCompletion, FocusView } from './companion.service.js';

export class StartFocusDto {
  @IsInt()
  minutes: number;
}

const todayIso = (): string => new Date().toISOString().split('T')[0];

@Controller()
export class CompanionController {
  constructor(private readonly companion: CompanionService) {}

  @Get('me/companion')
  @HttpCode(HttpStatus.OK)
  getCompanion(@GetUser('userId') userId: string): Promise<CompanionSummary> {
    return this.companion.getCompanion(userId, todayIso());
  }

  @Post('me/rest-day')
  @HttpCode(HttpStatus.OK)
  scheduleRestDay(@GetUser('userId') userId: string): Promise<{ restDayOn: string; restDayAvailableCount: number }> {
    return this.companion.scheduleRestDay(userId, todayIso());
  }

  @Post('focus')
  @HttpCode(HttpStatus.CREATED)
  start(@GetUser('userId') userId: string, @Body() dto: StartFocusDto): Promise<FocusView> {
    return this.companion.startFocus(userId, dto.minutes);
  }

  @Get('focus/:id')
  @HttpCode(HttpStatus.OK)
  get(@GetUser('userId') userId: string, @Param('id', ParseUUIDPipe) id: string): Promise<FocusView> {
    return this.companion.getFocus(userId, id);
  }

  @Post('focus/:id/complete')
  @HttpCode(HttpStatus.OK)
  complete(@GetUser('userId') userId: string, @Param('id', ParseUUIDPipe) id: string): Promise<FocusCompletion> {
    return this.companion.completeFocus(userId, id, todayIso());
  }

  @Post('focus/:id/abandon')
  @HttpCode(HttpStatus.OK)
  abandon(@GetUser('userId') userId: string, @Param('id', ParseUUIDPipe) id: string): Promise<FocusView> {
    return this.companion.abandonFocus(userId, id);
  }
}
