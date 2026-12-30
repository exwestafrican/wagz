import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { TeammateStatus, WorkspaceStatus } from '@/generated/prisma/enums';
import { Teammate } from '@/generated/prisma/client';
import { TeammatesNotInSameWorkspace } from '@/common/exceptions/teammates-not-in-same-workspace';
import NotFoundInDb from '@/common/exceptions/not-found';
import normalizeUsername from '@/common/normalize-username';

@Injectable()
export class TeammatesService {
  logger = new Logger(TeammatesService.name);

  constructor(private readonly prismaService: PrismaService) {}

  async getTeammates(
    workspaceCode: string,
    status: TeammateStatus,
  ): Promise<Teammate[]> {
    return this.prismaService.teammate.findMany({
      where: { workspaceCode, status },
    });
  }

  async getMyTeammateProfile(
    workspaceCode: string,
    email: string,
  ): Promise<Teammate> {
    return this.prismaService.teammate.findUniqueOrThrow({
      where: {
        workspaceCode_email: { workspaceCode, email },
      },
    });
  }

  async countActiveWorkspaces(email: string): Promise<number> {
    return this.prismaService.workspace.count({
      where: {
        status: WorkspaceStatus.ACTIVE,
        teammates: { some: { email, status: TeammateStatus.ACTIVE } },
      },
    });
  }

  async primaryWorkspace(email: string) {
    // primary workspace for now is the oldest active workspace
    return this.prismaService.workspace.findFirstOrThrow({
      where: {
        teammates: {
          some: {
            email,
            status: TeammateStatus.ACTIVE,
          },
        },
      },
      orderBy: {
        createdAt: 'asc', //from oldest to newest
      },
    });
  }

  async usernameAlreadyExistsInWorkspace(
    workspaceCode: string,
    username: string,
  ) {
    const exists = await this.prismaService.teammate.findFirst({
      where: {
        workspaceCode,
        normalizedUsername: normalizeUsername(username),
      },
      select: { id: true },
    });
    return !!exists;
  }

  async runIfTeammatesInSameWorkspace<T>(
    anchorTeammateId: number,
    teammateIds: number[],
    action: (
      anchorTeammateId: number,
      teammateIds: number[],
      workspaceCode: string,
    ) => Promise<T>,
  ): Promise<T> {
    const ids = [anchorTeammateId, ...teammateIds];
    const mapping = await this.prismaService.teammate.findMany({
      where: {
        id: {
          in: ids,
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        workspaceCode: true,
        id: true,
      },
    });

    const foundTeammateIds = mapping.map((teammate) => teammate.id);

    if (foundTeammateIds.length !== new Set(ids).size) {
      const missingTeammateIds = ids.filter(
        (id) => !foundTeammateIds.includes(id),
      );
      throw new NotFoundInDb(
        `Teammate not found; missingTeammateIds=[${missingTeammateIds.join(', ')}]`,
      );
    }

    const distinctWorkspaceCodes = [
      ...new Set(mapping.map((teammate) => teammate.workspaceCode)),
    ];

    if (distinctWorkspaceCodes.length > 1) {
      throw new TeammatesNotInSameWorkspace(
        `Teammates span multiple workspaces; anchorTeammateId=${anchorTeammateId} teammateIds=[${teammateIds.join(', ')}]`,
      );
    }

    return await action(
      anchorTeammateId,
      teammateIds,
      distinctWorkspaceCodes[0],
    );
  }
}
