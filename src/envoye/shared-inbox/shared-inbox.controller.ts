import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
