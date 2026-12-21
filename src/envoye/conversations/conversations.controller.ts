import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  NotFoundException,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { SupabaseAuthGuard } from '@/auth/guard/supabase.guard';
import { User } from '@/auth/decorator/user.decorator';
import RequestUser from '@/auth/domain/request-user';
import { PermissionService } from '@/permission/permission.service';
import { PERMISSIONS } from '@/permission/types';
import { TeammatesService } from '@/envoye/teammates/teammates.service';
import { ConversationsService } from '@/envoye/conversations/conversations.service';
import { CreateConversationDto } from '@/envoye/conversations/dto/create-conversation.dto';
import {
  ConversationResponseDto,
  toConversationResponse,
} from '@/envoye/conversations/dto/conversation-response.dto';
import { TeammatesNotInSameWorkspace } from '@/common/exceptions/teammates-not-in-same-workspace';
import NotFoundInDb from '@/common/exceptions/not-found';
import ApiBadRequestResponse from '@/common/decorators/bad-response';
import ApiForbiddenResponse from '@/common/decorators/forbidden-response';
import EnvoyeMessenger from '@/envoye/conversations/messangers/envoye';
import { SendTextMessageDto } from '@/envoye/conversations/dto/send-message.dto';
import { ListConversationsQueryDto } from '@/envoye/conversations/dto/list-conversations-query.dto';
import { ConversationMetadataResponseDto } from '@/envoye/conversations/dto/conversation-metadata-response.dto';
import { Conversation, Teammate } from '@/generated/prisma/client';
import { ChatHistoryQueryDto } from '@/envoye/conversations/dto/chat-history-query.dto';
import {
  ChatHistoryDto,
  toChatHistoryDto,
} from '@/envoye/conversations/dto/chat-history.dto';
import { isSame } from '@/common/utils';
import { MessagesSinceQueryDto } from '@/envoye/conversations/dto/messages-since-query.dto';
import { MarkAsReadDto } from '@/envoye/conversations/dto/mark-as-read.dto';
import { ConversationType } from '@/envoye/conversations/const';
import { CreateWelcomeDraftDto } from '@/envoye/conversations/dto/create-welcome-draft.dto';
import { WelcomeDraftResponseDto } from '@/envoye/conversations/dto/welcome-draft-response.dto';
import { SendDraftDto } from '@/envoye/conversations/dto/send-draft.dto';
import { DiscardDraftDto } from '@/envoye/conversations/dto/discard-draft.dto';

@Controller('conversations')
export class ConversationsController {
  logger = new Logger(ConversationsController.name);

  constructor(
    private readonly conversationsService: ConversationsService,
    private readonly teammatesService: TeammatesService,
    private readonly permissionService: PermissionService,
    private readonly messenger: EnvoyeMessenger,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List user conversations in a workspace' })
  @ApiQuery({
    name: 'workspaceCode',
    required: true,
    type: String,
    description: 'Workspace code',
    example: '12er56',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'User conversations in the workspace',
    type: ConversationMetadataResponseDto,
    isArray: true,
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User is unauthorized to make this request',
  })
  @ApiForbiddenResponse()
  @UseGuards(SupabaseAuthGuard)
  async listConversations(
    @User() requestUser: RequestUser,
    @Query() query: ListConversationsQueryDto,
  ): Promise<ConversationMetadataResponseDto[]> {
    return this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
      requestUser,
      query.workspaceCode,
      PERMISSIONS.MESSAGE_TEAMMATES,
      (teammate) =>
        this.messenger.conversations(
          query.workspaceCode,
          teammate.id,
          query.conversationType || ConversationType.ALL,
          100,
        ),
    );
  }

  @Post('direct-message')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Start a direct message conversation' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Direct message conversation created',
    type: ConversationResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User is unauthorized to make this request',
  })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Recipient teammate not found',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description:
      'An ongoing conversation with these participants already exists',
  })
  @UseGuards(SupabaseAuthGuard)
  async createDirectMessage(
    @User() requestUser: RequestUser,
    @Body() dto: CreateConversationDto,
  ): Promise<ConversationResponseDto> {
    return this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
      requestUser,
      dto.workspaceCode,
      PERMISSIONS.MESSAGE_TEAMMATES,
      async (senderTeammate) => {
        try {
          const conversation: Conversation =
            await this.teammatesService.runIfTeammatesInSameWorkspace(
              senderTeammate.id,
              dto.recipientTeammateIds,
              async (anchorTeammateId, teammateIds, workspaceCode) => {
                // send text or open message
                return await this.messenger.sendOpeningTextMessage(
                  anchorTeammateId,
                  teammateIds,
                  workspaceCode,
                  dto.openingMessage,
                  dto.sentAt,
                );
              },
            );

          await this.notifyRecipients(
            dto.workspaceCode,
            conversation.id,
            senderTeammate,
            dto.recipientTeammateIds,
            dto.openingMessage[0],
          );

          return toConversationResponse(conversation);
        } catch (error) {
          this.logger.error(`Error for workspace=${dto.workspaceCode}`);
          if (error instanceof TeammatesNotInSameWorkspace) {
            throw new BadRequestException();
          }
          if (error instanceof NotFoundInDb) {
            throw new NotFoundException();
          }
          throw error;
        }
      },
    );
  }

  private async notifyRecipients(
    workspaceCode: string,
    conversationId: number,
    senderTeammate: Teammate,
    recipientTeammateIds: number[],
    openingMessage: string,
  ) {
    const senderTeammateId = senderTeammate.id;
    if (
      recipientTeammateIds.length === 1 &&
      isSame(senderTeammateId, recipientTeammateIds[0])
    ) {
      return;
    }

    await this.conversationsService.notifyRecipients(
      workspaceCode,
      conversationId,
      senderTeammate,
      openingMessage,
    );
  }

  @Post('send-text')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Send text message to conversation' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Create Text for Conversation',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User is unauthorized to make this request',
  })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Conversation not found',
  })
  @UseGuards(SupabaseAuthGuard)
  async sendTextMessage(
    @User() requestUser: RequestUser,
    @Body() dto: SendTextMessageDto,
  ) {
    await this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
      requestUser,
      dto.workspaceCode,
      PERMISSIONS.MESSAGE_TEAMMATES,
      async (senderTeammate) => {
        await this.conversationsService.runIfConversationParticipant(
          dto.conversationId,
          senderTeammate.id,
          async () => {
            await this.messenger.sendTextMessage(
              dto.conversationId,
              senderTeammate.id,
              dto.message,
              dto.sentAt,
            );
            await this.conversationsService.notifyRecipients(
              dto.workspaceCode,
              dto.conversationId,
              senderTeammate,
              dto.message[0],
            );
          },
        );
      },
    );
  }

  @Post('mark-as-read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Mark conversation messages as read up to a message id',
    description:
      'Advances the participant lastReadMessage cursor to mostRecentMessageId only when it is greater than the stored value (or the cursor is null).',
  })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
    description:
      'Read cursor updated or already at or past mostRecentMessageId',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'User is unauthorized to make this request',
  })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Conversation not found or requester is not a participant',
  })
  @UseGuards(SupabaseAuthGuard)
  async markAsRead(
    @User() requestUser: RequestUser,
    @Body() dto: MarkAsReadDto,
  ) {
    await this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
      requestUser,
      dto.workspaceCode,
      PERMISSIONS.MESSAGE_TEAMMATES,
      async (requestTeammate) => {
        await this.conversationsService.runIfConversationParticipant(
          dto.conversationId,
          requestTeammate.id,
          async () => {
            await this.messenger.markAsRead(
              requestTeammate.id,
              dto.conversationId,
              dto.mostRecentMessageId,
            );
          },
        );
      },
    );
  }

  @Get('chat-history')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Fetch paginated chat history for a conversation',
    description:
      'Returns up to 20 messages per request, ordered oldest to newest within each page. ' +
      'Omit lastMessageSentAt on the first request to load the most recent messages. ' +
      'To load older messages, pass lastMessageSentAt as the sentAt (milliseconds) of the first message in the current page. ' +
      'When fewer than 20 messages are returned, there is no more history.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Messages in chronological order within the page',
    type: ChatHistoryDto,
    isArray: true,
  })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Conversation not found or requester is not a participant',
  })
  @UseGuards(SupabaseAuthGuard)
  async chatHistory(
    @User() requestUser: RequestUser,
    @Query() query: ChatHistoryQueryDto,
  ): Promise<ChatHistoryDto[]> {
    const history =
      await this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
        requestUser,
        query.workspaceCode,
        PERMISSIONS.MESSAGE_TEAMMATES,
        async (requestTeammate) => {
          return this.conversationsService.runIfConversationParticipant(
            query.conversationId,
            requestTeammate.id,
            async () =>
              await this.messenger.chatHistory(
                query.conversationId,
                1000,
                query.lastMessageSentAt,
              ),
          );
        },
      ); //TODO: make chat history scrollable
    return history.map((msg) => toChatHistoryDto(msg));
  }

  @Get('messages-since')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Fetch messages since a client-owned cursor',
    description:
      'Returns up to 100 messages with id greater than lastReadMessageId, ordered oldest to newest. ' +
      'Does not mark messages as read. Each client should track its own lastReadMessageId. ' +
      'Bootstrap via chat-history first, then poll with the max message id.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Messages since the cursor in chronological order',
    type: ChatHistoryDto,
    isArray: true,
  })
  @ApiBadRequestResponse()
  @ApiForbiddenResponse()
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Conversation not found or requester is not a participant',
  })
  @UseGuards(SupabaseAuthGuard)
  async messagesSince(
    @User() requestUser: RequestUser,
    @Query() query: MessagesSinceQueryDto,
  ): Promise<ChatHistoryDto[]> {
    const messagesSinceCursor =
      await this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
        requestUser,
        query.workspaceCode,
        PERMISSIONS.MESSAGE_TEAMMATES,
        async (requestTeammate) => {
          return this.conversationsService.runIfConversationParticipant(
            query.conversationId,
            requestTeammate.id,
            async () =>
              await this.messenger.loadMessagesSince(
                query.conversationId,
                query.lastReadMessageId,
              ),
          );
        },
      );
    return messagesSinceCursor.map((msg) => toChatHistoryDto(msg));
  }

  @Post('welcome-draft')
  @HttpCode(HttpStatus.OK) // may return an existing conversation, so not CREATED
  @ApiOperation({ summary: 'Create or resume a welcome draft for a new teammate' })
  @ApiResponse({
    status: HttpStatus.OK,
    description:
      'Draft created or resumed. If status is not "draft", the two teammates already have a direct conversation and the page should redirect to it.',
    type: WelcomeDraftResponseDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Teammate not found in the workspace',
  })
  @ApiForbiddenResponse()
  @UseGuards(SupabaseAuthGuard)
  async createWelcomeDraft(
    @User() requestUser: RequestUser,
    @Body() dto: CreateWelcomeDraftDto,
  ): Promise<WelcomeDraftResponseDto> {
    return this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
      requestUser,
      dto.workspaceCode,
      PERMISSIONS.MESSAGE_TEAMMATES,
      async (inviter) => {
        try {
          return await this.messenger.createWelcomeDraft(
            dto.workspaceCode,
            inviter,
            dto.teammateId,
          );
        } catch (error) {
          if (error instanceof NotFoundInDb) throw new NotFoundException();
          throw error;
        }
      },
    );
  }

  @Post('send-draft')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Publish a welcome draft as the first message in a direct conversation' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Draft published. The new teammate can now see the conversation.',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description:
      'Conversation is not a draft, or the new teammate already started a direct conversation (direct key taken).',
  })
  @ApiForbiddenResponse()
  @UseGuards(SupabaseAuthGuard)
  async sendDraft(
    @User() requestUser: RequestUser,
    @Body() dto: SendDraftDto,
  ) {
    await this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
      requestUser,
      dto.workspaceCode,
      PERMISSIONS.MESSAGE_TEAMMATES,
      (sender) =>
        this.conversationsService.runIfConversationParticipant(
          dto.conversationId,
          sender.id,
          async () => {
            // sendDraft commits DRAFT->OPEN and the key takeover, or throws 409.
            // Only notify the new teammate after the transaction commits.
            await this.messenger.sendDraft(
              dto.conversationId,
              dto.message,
              dto.sentAt,
            );
            await this.conversationsService.notifyRecipients(
              dto.workspaceCode,
              dto.conversationId,
              sender,
              dto.message[0],
            );
          },
          { allowDraftOwner: true },
        ),
    );
  }

  @Post('discard-draft')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Discard a welcome draft without sending it' })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
    description: 'Draft deleted.',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'Conversation is not a draft.',
  })
  @ApiForbiddenResponse()
  @UseGuards(SupabaseAuthGuard)
  async discardDraft(
    @User() requestUser: RequestUser,
    @Body() dto: DiscardDraftDto,
  ) {
    await this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
      requestUser,
      dto.workspaceCode,
      PERMISSIONS.MESSAGE_TEAMMATES,
      (owner) =>
        this.conversationsService.runIfConversationParticipant(
          dto.conversationId,
          owner.id,
          async () => this.messenger.discardDraft(dto.conversationId),
          { allowDraftOwner: true },
        ),
    );
  }
}
