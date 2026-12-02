import { IsBoolean, IsInt, IsString, IsUUID, Max, Min } from 'class-validator';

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

export class CreateCustomRewardDto {
  /** La longitud se valida en la regla pura (`canCreateCustomReward`) tras recortar espacios. */
  @IsString()
  title: string;

  @IsInt()
  @Min(1)
  @Max(1_000_000)
  price: number;
}
