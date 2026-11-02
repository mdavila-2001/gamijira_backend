import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ProjectMember } from '../modules/projects/entities/project-member.entity.js';
import { Project } from '../modules/projects/entities/project.entity.js';
import { User } from '../modules/users/entities/user.entity.js';

export const getTypeOrmConfig = (): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: Number.parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'gamijira',
  entities: [User, Project, ProjectMember],
  synchronize: process.env.NODE_ENV !== 'production',
  logging: process.env.NODE_ENV === 'development',
});
