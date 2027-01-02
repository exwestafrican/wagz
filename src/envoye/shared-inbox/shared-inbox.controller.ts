import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { SupabaseAuthGuard } from '@/auth/guard/supabase.guard';
import { User } from '@/auth/decorator/user.decorator';
import RequestUser from '@/auth/domain/request-user';
import { PermissionService } from '@/permission/permission.service';
import { PERMISSIONS } from '@/permission/types';
import ApiBadRequestResponse from '@/common/decorators/bad-response';
import ApiForbiddenResponse from '@/common/decorators/forbidden-response';
import { SharedInboxService } from '@/envoye/shared-inbox/shared-inbox.service';
import { SharedInboxConnectService } from '@/envoye/shared-inbox/shared-inbox-connect.service';
import { CompleteSharedInboxOAuthDto } from '@/envoye/shared-inbox/dto/complete-shared-inbox-oauth.dto';
import { StartSharedInboxConnectDto } from '@/envoye/shared-inbox/dto/start-shared-inbox-connect.dto';
import { StartSharedInboxConnectResponseDto } from '@/envoye/shared-inbox/dto/start-shared-inbox-connect-response.dto';
import { CreateSharedInboxDto } from '@/envoye/shared-inbox/dto/create-shared-inbox.dto';
import { ListSharedInboxesQueryDto } from '@/envoye/shared-inbox/dto/list-shared-inboxes-query.dto';
import {
  SharedInboxResponseDto,
  toSharedInboxResponse,
} from '@/envoye/shared-inbox/dto/shared-inbox-response.dto';

@Controller('shared-inboxes')
export class SharedInboxController {
  constructor(
    private readonly sharedInboxService: SharedInboxService,
    private readonly sharedInboxConnectService: SharedInboxConnectService,
    private readonly permissionService: PermissionService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List the shared inboxes in a workspace' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Shared inboxes in the workspace, oldest first',
    type: SharedInboxResponseDto,
    isArray: true,
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User is unauthorized to make this request',
  })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  @UseGuards(SupabaseAuthGuard)
  async listSharedInboxes(
    @User() requestUser: RequestUser,
    @Query() query: ListSharedInboxesQueryDto,
  ): Promise<SharedInboxResponseDto[]> {
    return this.permissionService.runIfActiveWorkspaceMember(
      requestUser,
      query.workspaceCode,
      async (teammate) => {
        const sharedInboxes = await this.sharedInboxService.list(
          teammate.workspaceCode,
        );
        return sharedInboxes.map(toSharedInboxResponse);
      },
    );
  }

  @Post('oauth/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Finish connecting Gmail after the Google OAuth redirect',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Shared inbox connected to Gmail',
    type: SharedInboxResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User is unauthorized to make this request',
  })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  @ApiResponse({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    description: 'Gmail connection is not configured on this server',
  })
  @UseGuards(SupabaseAuthGuard)
  async completeSharedInboxOAuth(
    @User() requestUser: RequestUser,
    @Body() dto: CompleteSharedInboxOAuthDto,
  ): Promise<SharedInboxResponseDto> {
    const connectAttempt =
      await this.sharedInboxConnectService.findConnectAttemptByState(dto.state);
    if (!connectAttempt) {
      throw new BadRequestException(
        'This Gmail connect attempt is invalid or has already finished',
      );
    }

    return toSharedInboxResponse(
      await this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
        requestUser,
        connectAttempt.sharedInbox.workspaceCode,
        PERMISSIONS.MANAGE_CHANNELS,
        (admin) =>
          this.sharedInboxConnectService.completeConnect(
            admin,
            connectAttempt,
            dto.code,
          ),
      ),
    );
  }

  @Post('connect')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Start connecting Gmail for a shared inbox' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Google authorization URL for this connect attempt',
    type: StartSharedInboxConnectResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User is unauthorized to make this request',
  })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Shared inbox was not found',
  })
  @ApiResponse({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    description: 'Gmail connection is not configured on this server',
  })
  @UseGuards(SupabaseAuthGuard)
  async startSharedInboxConnect(
    @User() requestUser: RequestUser,
    @Body() dto: StartSharedInboxConnectDto,
  ): Promise<StartSharedInboxConnectResponseDto> {
    const sharedInbox = await this.sharedInboxService.findById(
      dto.sharedInboxId,
    );
    if (!sharedInbox) {
      throw new NotFoundException();
    }

    return this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
      requestUser,
      sharedInbox.workspaceCode,
      PERMISSIONS.MANAGE_CHANNELS,
      (admin) =>
        this.sharedInboxConnectService.startConnect(admin, sharedInbox),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add a shared inbox to a workspace' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Shared inbox created',
    type: SharedInboxResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User is unauthorized to make this request',
  })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description:
      'A shared inbox with this email already exists in the workspace',
  })
  @UseGuards(SupabaseAuthGuard)
  async createSharedInbox(
    @User() requestUser: RequestUser,
    @Body() dto: CreateSharedInboxDto,
  ): Promise<SharedInboxResponseDto> {
    return this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
      requestUser,
      dto.workspaceCode,
      PERMISSIONS.MANAGE_CHANNELS,
      async (admin) =>
        toSharedInboxResponse(
          await this.sharedInboxService.create(admin, dto.email, dto.name),
        ),
    );
  }
}
