import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ActivityLog } from '../modules/activities/entities/activity-log.entity.js';
import { Activity } from '../modules/activities/entities/activity.entity.js';
import { FocusSession } from '../modules/companion/entities/focus-session.entity.js';
import { ShopItem } from '../modules/shop/entities/shop-item.entity.js';
import { UserInventory } from '../modules/shop/entities/user-inventory.entity.js';
import { CommitmentContract } from '../modules/rewards/entities/commitment-contract.entity.js';
import { RewardClaim } from '../modules/rewards/entities/reward-claim.entity.js';
import { CoinTransaction } from '../modules/economy/entities/coin-transaction.entity.js';
import { GamificationSettingsRecord } from '../modules/gamification/entities/gamification-settings.entity.js';
import { XpAdjustment } from '../modules/gamification/entities/xp-adjustment.entity.js';
import { ProjectMember } from '../modules/projects/entities/project-member.entity.js';
import { Project } from '../modules/projects/entities/project.entity.js';
import { UserRestDay } from '../modules/companion/entities/user-rest-day.entity.js';
import { User } from '../modules/users/entities/user.entity.js';

export const getTypeOrmConfig = (): TypeOrmModuleOptions => {
  const isSslEnabled =
    process.env.DB_SSL === 'true' ||
    process.env.DB_HOST?.includes('neon.tech') ||
    Boolean(process.env.DATABASE_URL?.includes('sslmode=require'));

  const sslOption = isSslEnabled ? { rejectUnauthorized: false } : false;

  const baseConfig = {
    type: 'postgres' as const,
    entities: [
      User,
      Project,
      ProjectMember,
      Activity,
      ActivityLog,
      GamificationSettingsRecord,
      XpAdjustment,
      CoinTransaction,
      RewardClaim,
      CommitmentContract,
      ShopItem,
      FocusSession,
      UserInventory,
      UserRestDay,
    ],
    synchronize: process.env.NODE_ENV !== 'production',
    logging: process.env.NODE_ENV === 'development',
    ssl: sslOption,
  };

  if (process.env.DATABASE_URL) {
    return {
      ...baseConfig,
      url: process.env.DATABASE_URL,
    };
  }

  return {
    ...baseConfig,
    host: process.env.DB_HOST || 'localhost',
    port: Number.parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || 'gamijira',
  };
};
