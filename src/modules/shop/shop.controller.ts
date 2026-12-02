import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { GetUser } from '../../common/decorators/get-user.decorator.js';
import { CreateCustomRewardDto, EquipDto, PurchaseDto } from './dto/shop.dto.js';
import { InventoryEntry, PurchaseResult, ShopItemView, ShopService, ShopSnapshot } from './shop.service.js';

@Controller('shop')
export class ShopController {
  constructor(private readonly shop: ShopService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  getShop(@GetUser('userId') userId: string): Promise<ShopSnapshot> {
    return this.shop.getShop(userId);
  }

  @Post('purchase')
  @HttpCode(HttpStatus.OK)
  purchase(@GetUser('userId') userId: string, @Body() dto: PurchaseDto): Promise<PurchaseResult> {
    return this.shop.purchase(userId, dto.itemId);
  }

  @Post('equip')
  @HttpCode(HttpStatus.OK)
  equip(@GetUser('userId') userId: string, @Body() dto: EquipDto): Promise<InventoryEntry[]> {
    return this.shop.setEquipped(userId, dto.itemId, dto.equipped);
  }

  @Post('custom-rewards')
  @HttpCode(HttpStatus.CREATED)
  createCustomReward(@GetUser('userId') userId: string, @Body() dto: CreateCustomRewardDto): Promise<ShopItemView> {
    return this.shop.createCustomReward(userId, dto.title, dto.price);
  }

  @Delete('custom-rewards/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteCustomReward(@GetUser('userId') userId: string, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.shop.deleteCustomReward(userId, id);
  }
}
