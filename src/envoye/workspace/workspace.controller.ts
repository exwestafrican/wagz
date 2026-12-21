import {
  Body,
  NotFoundException,
  ConflictException,
  Controller,
  Get,
  HttpStatus,
  Logger,
  Post,
  Query,
  UseGuards,
  HttpCode,
  ForbiddenException,
  Inject,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import ApiBadRequestResponse from '@/common/decorators/bad-response';
import { WorkspaceManager } from '@/envoye/workspace/workspace-manager.service';
import SetupWorkspaceDto from '@/envoye/workspace/dto/setup-workspace.dto';
import InviteTeammatesDto from '@/envoye/workspace/dto/invite-teammates.dto';
import InviteTeammatesQueryDto from '@/envoye/workspace/dto/invite-teammates-query.dto';
import WorkspaceDetailsResponseDto, {
  toWorkspaceDetailsResponse,
} from '@/envoye/workspace/dto/workspace-details-response.dto';
import WorkspaceResponseDto from '@/envoye/workspace/dto/workspace-response.dto';
import MyWorkspaceResponseDto from '@/envoye/workspace/dto/my-workspace-response.dto';
import { SupabaseAuthGuard } from '@/auth/guard/supabase.guard';
import { User } from '@/auth/decorator/user.decorator';
import RequestUser from '@/auth/domain/request-user';
import { InvalidState } from '@/common/exceptions/invalid-state';
import NotFoundInDb from '@/common/exceptions/not-found';
import { PermissionService } from '@/permission/permission.service';
import { PERMISSIONS } from '@/permission/types';
import ApiForbiddenResponse from '@/common/decorators/forbidden-response';
import { WorkspaceInviteService } from '@/envoye/workspace/workspace-invite-service';
import DecodedInviteDto, {
  toDecodedInviteDto,
} from '@/envoye/workspace/dto/decoded-invite.dto';
import { InvalidInviteCode } from '@/common/exceptions/invalid-code';
import VerifyInviteCodeQueryDto from '@/envoye/workspace/dto/verify-invite-code-query.dto';
import AcceptWorkspaceInviteDto from '@/envoye/workspace/dto/accept-workspace-invite.dto';
import DebounceService, { DEBOUNCE_SERVICE } from '@/common/debounce.service';
import { Time } from '@/common/utils';
import { WorkspaceDetails } from '@/envoye/workspace/domain/workspace-details';
import { PrismaService } from '@/prisma/prisma.service';
import { PointOfContact } from '@/envoye/workspace/domain/point-of-contact';
import DebounceException from '@/common/exceptions/debounce';

@Controller('workspace')
export class WorkspaceController {
  logger = new Logger(WorkspaceController.name);

  constructor(
    private readonly workspaceManager: WorkspaceManager,
    private readonly permissionService: PermissionService,
    private readonly workspaceInviteService: WorkspaceInviteService,
    @Inject(DEBOUNCE_SERVICE) private readonly debounceService: DebounceService,
    private readonly prismaService: PrismaService,
  ) {}

  @Post('/setup')
  @ApiOperation({ summary: 'Setup workspace and workspace dependencies' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Workspace and dependencies have been created',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User not authorized to setup',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Preverification not found or auth user is not the owner',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'Preverification already verified or invalid state',
  })
  @ApiBadRequestResponse()
  @UseGuards(SupabaseAuthGuard)
  async setup(
    @User() requestUser: RequestUser,
    @Body() dto: SetupWorkspaceDto,
  ): Promise<WorkspaceDetailsResponseDto> {
    try {
      const workspaceDetails = await this.debounceService.runOrThrow(
        dto.id,
        Time.durationInSeconds.minutes(1),
        () => {
          return this.workspaceManager.setup(requestUser.email, dto.id);
        },
      );

      return toWorkspaceDetailsResponse(workspaceDetails);
    } catch (error) {
      if (error instanceof InvalidState) {
        throw new ConflictException();
      } else if (error instanceof NotFoundInDb) {
        throw new NotFoundException();
      } else if (error instanceof DebounceException) {
        // because one preverification can point to many company profiles and many company profiles can point to many workspaces
        // we assume that on error the latest is what the user wants.
        // i'm begging to question this DB relational model, but there's no reason to change it now
        // what does it mean for an admin to own multiple workspaces , maybe a better relation is for the admin to have multiple pre verifications.
        // which is what happens in app
        const preverification =
          await this.prismaService.preVerification.findFirstOrThrow({
            where: { id: dto.id },
            include: {
              companyProfiles: {
                orderBy: { createdAt: 'desc' },
                take: 1,
                include: {
                  workspaces: {
                    orderBy: { createdAt: 'desc' },
                    take: 1,
                  },
                },
              },
            },
          });

        const companyProfile = preverification.companyProfiles.at(0);
        const workspace = companyProfile?.workspaces.at(0);
        if (!workspace) {
          this.logger.error(
            `Cannot find workspace for debounce fallback preverificationId=${dto.id}`,
          );
          throw new NotFoundException();
        }

        const workspaceDetails = WorkspaceDetails.from(
          workspace,
          PointOfContact.from(preverification),
        );

        return toWorkspaceDetailsResponse(workspaceDetails);
      }
      throw error;
    }
  }

  @Get('/mine')
  @ApiOperation({ summary: 'List workspaces the current user belongs to' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Active workspaces where the user is an active teammate',
    type: [MyWorkspaceResponseDto],
  })
  @UseGuards(SupabaseAuthGuard)
  async listMine(
    @User() requestUser: RequestUser,
  ): Promise<MyWorkspaceResponseDto[]> {
    return this.workspaceManager.listForMember(requestUser.email);
  }

  @Get()
  @ApiOperation({ summary: 'Get workspace details by code' })
  @ApiQuery({
    name: 'code',
    required: true,
    type: String,
    description: 'Workspace invite code',
    example: 't8tmd7',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Workspace details',
    type: WorkspaceResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Workspace not found',
  })
  @UseGuards(SupabaseAuthGuard)
  async getByCode(
    @User() requestUser: RequestUser,
    @Query('code') code: string,
  ): Promise<WorkspaceResponseDto> {
    try {
      return await this.permissionService.runIfActiveWorkspaceMember(
        requestUser,
        code,
        async () => await this.workspaceManager.details(code),
      );
    } catch (error) {
      if (error instanceof NotFoundInDb) {
        throw new NotFoundException();
      }
      throw error;
    }
  }

  @Post('/invite-teammates')
  @ApiOperation({ summary: 'Invite teammates by email' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Workspace teammate invites processed',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User not authorized',
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Auth user teammate record not found',
  })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  @ApiQuery({
    name: 'workspaceCode',
    description: 'Workspace code of company',
    example: 'ex45po',
    required: true,
  })
  @UseGuards(SupabaseAuthGuard)
  @HttpCode(HttpStatus.OK)
  async inviteTeammates(
    @User() requestUser: RequestUser,
    @Query() query: InviteTeammatesQueryDto,
    @Body() dto: InviteTeammatesDto,
  ) {
    await this.permissionService.runIfPermitted(
      requestUser,
      query.workspaceCode,
      PERMISSIONS.MANAGE_TEAMMATES,
      async (admin) => {
        await this.workspaceManager.inviteEligibleTeammates(
          admin,
          dto.emails,
          dto.role,
        );
      },
    );
  }

  @Get('/verify-invite')
  @ApiOperation({ summary: "Decode's and verify invite code" })
  @ApiResponse({ status: HttpStatus.OK, description: 'Decoded invite' })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  @HttpCode(HttpStatus.OK)
  async decodeInviteCode(
    @Query() query: VerifyInviteCodeQueryDto,
  ): Promise<DecodedInviteDto> {
    try {
      const decodedInvite =
        await this.workspaceInviteService.decodeAndVerifyOrThrow(
          query.inviteCode,
        );
      return toDecodedInviteDto(decodedInvite);
    } catch (e) {
      if (e instanceof InvalidInviteCode) {
        throw new ForbiddenException();
      }
      throw e;
    }
  }

  @Post('/accept-invite')
  @ApiOperation({
    summary: 'Accept workspace invite, creates teammate and logs teammate in',
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Invite accepted and teammate created',
  })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  async acceptInviteAndLogUserIn(
    @Body() dto: AcceptWorkspaceInviteDto,
  ): Promise<void> {
    try {
      await this.workspaceInviteService.tryAcceptInviteAndRequestMagicLink(
        dto.workspaceCode,
        dto.inviteCode,
        {
          email: dto.teammateEmail,
          firstName: dto.firstName,
          lastName: dto.lastName,
          username: dto.username,
        },
      );
    } catch (e) {
      if (e instanceof InvalidInviteCode) {
        throw new ForbiddenException();
      }
      throw e;
    }
  }
}
