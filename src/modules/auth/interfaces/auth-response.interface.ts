import { SystemRole } from '../../../common/enums/system-role.enum.js';

export interface AuthUserResponse {
  id: string;
  email: string;
  username: string;
  firstName: string;
  middleName: string | null;
  paternalSurname: string;
  maternalSurname: string | null;
  systemRole: SystemRole;
  totalXp: number;
  currentLevel: number;
  currentStreak: number;
  coinBalance: number;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUserResponse;
}

