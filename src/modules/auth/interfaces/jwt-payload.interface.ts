import { SystemRole } from '../../../common/enums/system-role.enum.js';

export interface JwtPayload {
  sub: string;
  email: string;
  systemRole: SystemRole;
}

