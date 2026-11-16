import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { SystemRole } from '../../../common/enums/system-role.enum.js';
import { JwtPayload } from '../interfaces/jwt-payload.interface.js';
import { getJwtSecret } from '../jwt-secret.js';

export interface ValidatedUser {
  userId: string;
  email: string;
  systemRole: SystemRole;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
    });
  }

  validate(payload: JwtPayload): ValidatedUser {
    return {
      userId: payload.sub,
      email: payload.email,
      systemRole: payload.systemRole,
    };
  }
}

