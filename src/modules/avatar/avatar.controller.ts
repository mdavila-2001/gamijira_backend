import { Body, Controller, Get, HttpCode, HttpStatus, Patch } from '@nestjs/common';
import { GetUser } from '../../common/decorators/get-user.decorator.js';
import { AvatarService, AvatarView } from './avatar.service.js';
import { UpdateAvatarDto } from './dto/update-avatar.dto.js';

@Controller('me/avatar')
export class AvatarController {
  constructor(private readonly avatar: AvatarService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  get(@GetUser('userId') userId: string): Promise<AvatarView> {
    return this.avatar.get(userId);
  }

  @Patch()
  @HttpCode(HttpStatus.OK)
  update(@GetUser('userId') userId: string, @Body() dto: UpdateAvatarDto): Promise<AvatarView> {
    return this.avatar.update(userId, dto);
  }
}
