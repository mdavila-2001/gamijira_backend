import { Entity, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from 'typeorm';
import { User } from '../../users/entities/user.entity.js';

/** Historial de días de descanso: `users.rest_day_on` solo guarda el próximo y se sobrescribe. */
@Entity({ name: 'user_rest_days' })
export class UserRestDay {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @PrimaryColumn({ name: 'rest_date', type: 'date' })
  restDate: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;
}
