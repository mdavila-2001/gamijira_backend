import { SystemRole } from '../../../common/enums/system-role.enum.js';

export interface AuthUserResponse {
  id: string;
  email: string;
  username: string;
  systemRole: SystemRole;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUserResponse;
}

