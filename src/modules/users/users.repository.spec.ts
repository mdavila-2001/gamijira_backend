import { describe, beforeEach, it, expect, vi } from 'vitest';
import { DataSource } from 'typeorm';
import { SystemRole } from '../../common/enums/system-role.enum.js';
import {
  CreateUserData,
  UserDbRecord,
  AuthenticatedUserDbRecord,
  UsersRepository,
} from './users.repository.js';

describe('UsersRepository', () => {
  let repository: UsersRepository;
  let dataSource: {
    query: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    dataSource = {
      query: vi.fn(),
    };
    repository = new UsersRepository(dataSource as unknown as DataSource);
  });

  describe('createUserWithPgcrypto', () => {
    it('should execute parameterized SQL using crypt and gen_salt bf cost 10', async () => {
      const data: CreateUserData = {
        email: 'danny@test.com',
        username: 'dannydav',
        password: 'Password123!',
        firstName: 'Danny',
        middleName: 'Marcelo',
        paternalSurname: 'Dávila',
        maternalSurname: 'Barrancos',
      };

      const mockDbRow: UserDbRecord = {
        id: 'user-uuid',
        email: 'danny@test.com',
        username: 'dannydav',
        first_name: 'Danny',
        middle_name: 'Marcelo',
        paternal_surname: 'Dávila',
        maternal_surname: 'Barrancos',
        system_role: SystemRole.USER,
        total_xp: 0,
        current_level: 1,
        created_at: new Date(),
      };

      dataSource.query.mockResolvedValue([mockDbRow]);

      const result = await repository.createUserWithPgcrypto(data);

      expect(dataSource.query).toHaveBeenCalledTimes(1);
      const [sql, params] = dataSource.query.mock.calls[0] as [string, (string | null)[]];

      expect(sql).toContain("crypt($3, gen_salt('bf', 10))");
      expect(sql).toContain('RETURNING id, email, username');
      expect(params).toEqual([
        'danny@test.com',
        'dannydav',
        'Password123!',
        'Danny',
        'Marcelo',
        'Dávila',
        'Barrancos',
      ]);
      expect(result).toEqual(mockDbRow);
    });
  });

  describe('validateUserCredentials', () => {
    it('should query with crypt($2, password_hash) and is_active = TRUE', async () => {
      const mockRecord: AuthenticatedUserDbRecord = {
        id: 'user-uuid',
        email: 'danny@test.com',
        username: 'dannydav',
        first_name: 'Ana',
        middle_name: null,
        paternal_surname: 'Lopez',
        maternal_surname: null,
        system_role: SystemRole.USER,
        total_xp: 0,
        current_level: 1,
        current_streak: 0,
        coin_balance: 25,
        is_active: true,
      };

      dataSource.query.mockResolvedValue([mockRecord]);

      const result = await repository.validateUserCredentials('danny@test.com', 'Password123!');

      expect(dataSource.query).toHaveBeenCalledTimes(1);
      const [sql, params] = dataSource.query.mock.calls[0] as [string, string[]];

      expect(sql).toContain('password_hash = crypt($2, password_hash)');
      expect(sql).toContain('is_active = TRUE');
      expect(params).toEqual(['danny@test.com', 'Password123!']);
      expect(result).toEqual(mockRecord);
    });

    it('should return null when no record is matched', async () => {
      dataSource.query.mockResolvedValue([]);

      const result = await repository.validateUserCredentials('notfound@test.com', 'wrong');

      expect(result).toBeNull();
    });
  });
});

