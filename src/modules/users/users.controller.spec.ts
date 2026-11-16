import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { UsersController } from './users.controller.js';
import { UserSummaryResponse, UsersService } from './users.service.js';

describe('UsersController', () => {
  let controller: UsersController;
  let service: {
    searchUsers: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    service = {
      searchUsers: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: service,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('should delegate searchUsers to UsersService', async () => {
    const mockUsers: UserSummaryResponse[] = [
      {
        id: 'u-1',
        email: 'alice@example.com',
        username: 'alice',
        firstName: 'Alice',
        paternalSurname: 'Smith',
      },
    ];

    service.searchUsers.mockResolvedValue(mockUsers);

    const result = await controller.searchUsers('ali');
    expect(service.searchUsers).toHaveBeenCalledWith('ali');
    expect(result).toEqual(mockUsers);
  });
});
