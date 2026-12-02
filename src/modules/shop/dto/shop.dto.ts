import { IsBoolean, IsUUID } from 'class-validator';

export class PurchaseDto {
  @IsUUID()
  itemId: string;
}

export class EquipDto {
  @IsUUID()
  itemId: string;

  @IsBoolean()
  equipped: boolean;
}
