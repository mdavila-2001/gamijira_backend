import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { getTypeOrmConfig } from './config/typeorm.config.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { ActivitiesModule } from './modules/activities/activities.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { EconomyModule } from './modules/economy/economy.module.js';
import { CompanionModule } from './modules/companion/companion.module.js';
import { AvatarModule } from './modules/avatar/avatar.module.js';
import { ShopModule } from './modules/shop/shop.module.js';
import { RewardsModule } from './modules/rewards/rewards.module.js';
import { GamificationModule } from './modules/gamification/gamification.module.js';
import { ProjectsModule } from './modules/projects/projects.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => getTypeOrmConfig(),
    }),
    UsersModule,
    AuthModule,
    ProjectsModule,
    ActivitiesModule,
    GamificationModule,
    EconomyModule,
    RewardsModule,
    ShopModule,
    AvatarModule,
    CompanionModule,
    ReportsModule,
    AdminModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule {}
