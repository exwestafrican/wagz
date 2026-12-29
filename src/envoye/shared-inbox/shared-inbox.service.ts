import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { SharedInbox, Teammate } from '@/generated/prisma/client';
import { existsInDbError } from '@/common/error-type';

@Injectable()
export class SharedInboxService {
  logger = new Logger(SharedInboxService.name);

  constructor(private readonly prismaService: PrismaService) {}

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
          createdByTeammateId: creator.id,
        },
      });
      this.logger.log(
        `Created shared inbox; sharedInboxId=${createdSharedInbox.id} workspaceCode=${creator.workspaceCode} createdByTeammateId=${creator.id}`,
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
