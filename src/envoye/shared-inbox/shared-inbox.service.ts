import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { SharedInbox, Teammate } from '@/generated/prisma/client';
import { existsInDbError } from '@/common/error-type';

@Injectable()
export class SharedInboxService {
  logger = new Logger(SharedInboxService.name);

  constructor(private readonly prismaService: PrismaService) {}

  async findById(sharedInboxId: number): Promise<SharedInbox | null> {
    return this.prismaService.sharedInbox.findUnique({
      where: { id: sharedInboxId },
    });
  }

  async list(workspaceCode: string): Promise<SharedInbox[]> {
    return this.prismaService.sharedInbox.findMany({
      where: { workspaceCode },
      orderBy: { id: 'asc' },
    });
  }

  async create(
    creator: Teammate,
    email: string,
    name: string,
  ): Promise<SharedInbox> {
    try {
      const createdSharedInbox = await this.prismaService.sharedInbox.create({
        data: {
          workspaceCode: creator.workspaceCode,
          email: email.trim().toLowerCase(),
          name: name.trim(),
          createdById: creator.id,
        },
      });
      this.logger.log(
        `Created shared inbox; sharedInboxId=${createdSharedInbox.id} workspaceCode=${creator.workspaceCode} createdById=${creator.id}`,
      );
      return createdSharedInbox;
    } catch (error) {
      if (existsInDbError(error)) {
        throw new ConflictException(
          'A shared inbox with this email already exists in this workspace',
        );
      }
      throw error;
    }
  }
}
