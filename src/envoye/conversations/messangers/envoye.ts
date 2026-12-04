import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import Messenger from '@/envoye/conversations/messangers/messenger';
import { Conversation, Message, Teammate } from '@/generated/prisma/client';
import { isEmpty } from '@/common/utils';
import {
  type Message as DomainMessage,
  toDomainMessage,
} from '@/envoye/conversations/domain/message';
import { ConversationsService } from '@/envoye/conversations/conversations.service';
import { ConversationType } from '@/envoye/conversations/const';
import { ConversationStatus } from '@/generated/prisma/enums';
import { existsInDbError } from '@/common/error-type';
import NotFoundInDb from '@/common/exceptions/not-found';
import cleanWorkspaceName from '@/envoye/workspace/utils/CleanWorkspaceName';
import { buildWelcomeDraft } from '@/envoye/conversations/welcome-template';

export type WelcomeDraftResult =
  | {
      status: 'draft';
      conversationId: number;
      message: { id: number; content: string[] };
    }
  // A conversation already exists at the direct key; redirect to it.
  // The status is never 'DRAFT' here because drafts live under the draft key.
  | { status: Exclude<ConversationStatus, 'DRAFT'>; conversationId: number };

@Injectable()
export default class EnvoyeMessenger implements Messenger {
  logger = new Logger(EnvoyeMessenger.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly conversationsService: ConversationsService,
  ) {}

  async markAsRead(
    teammateId: number,
    conversationId: number,
    mostRecentMessageId: number,
  ) {
    await this.prisma.conversationParticipant.updateMany({
      where: {
        teammateId,
        conversationId,
        OR: [
          { lastReadMessage: null },
          { lastReadMessage: { lt: mostRecentMessageId } },
        ],
      },
      data: { lastReadMessage: mostRecentMessageId },
    });
  }

  async loadMessagesSince(
    conversationId: number,
    lastReadMessageId: number,
    limit = 100,
  ): Promise<DomainMessage[]> {
    const messages = await this.prisma.message.findMany({
      take: limit,
      orderBy: {
        sentAt: 'asc',
      },
      where: {
        conversationId,
        id: {
          gt: lastReadMessageId,
        },
      },
    });

    return messages.map((message) => toDomainMessage(message));
  }

  // TODO: add load previous messages.
  // TODO: add load most recent messages.
  // TODO: remove chat history.

  async chatHistory(
    conversationId: number,
    limit: number,
    lastMessageSentAt?: number,
  ): Promise<DomainMessage[]> {
    // maximum permissible limit here is 100 please do not exceed.
    //TODO: add a way of validating limit, or use min(100, numberUserProvided)
    const messages = await this.prisma.message.findMany({
      take: limit,
      orderBy: {
        sentAt: 'desc',
      },
      where: {
        conversationId,
        ...(lastMessageSentAt != null && {
          sentAt: {
            lt: new Date(lastMessageSentAt).toISOString(),
          },
        }),
      },
    });
    return messages.map((message) => toDomainMessage(message)).reverse();
  }

  private async enforceNoOngoingConversation(
    workspaceCode: string,
    senderId: number,
    participantIds: number[],
  ) {
    const signature = this.conversationsService.participantSignature(
      workspaceCode,
      participantIds,
    );

    const conversationExists = await this.prisma.conversation.findFirst({
      where: { participantSignature: signature },
    });

    if (conversationExists) {
      this.logger.warn(
        `attempt to start new conversation when ongoing exists; workspaceCode=${workspaceCode}, senderId=${senderId}, participantIds=${participantIds.join(',')} `,
      );
      throw new ConflictException('Ongoing conversation exists');
    }
  }

  async sendOpeningTextMessage(
    senderId: number,
    recipientTeammateIds: number[],
    workspaceCode: string,
    openingMessage: string[],
    sentAt: Date,
  ): Promise<Conversation> {
    const participantIds = Array.from(
      new Set([senderId, ...recipientTeammateIds]),
    );
    //TODO: check that participants are less
    if (participantIds.length <= 2) {
      await this.enforceNoOngoingConversation(
        workspaceCode,
        senderId,
        participantIds,
      );
    }
    const participantSignature =
      participantIds.length <= 2
        ? this.conversationsService.participantSignature(
            workspaceCode,
            participantIds,
          )
        : null;
    let conversation: Conversation;
    try {
      conversation = await this.prisma.conversation.create({
        data: {
          workspaceCode: workspaceCode,
          participantSignature: participantSignature,
        },
      });
    } catch (error) {
      // The unique index turns the find-then-create race into a P2002 instead of
      // a silent duplicate row. Map it to the same 409 the caller already throws.
      if (existsInDbError(error)) {
        throw new ConflictException('Ongoing conversation exists');
      }
      throw error;
    }

    if (participantIds.length === 1) {
      // if only one participant, then participant is owner
      await this.prisma.conversationParticipant.create({
        data: {
          workspaceCode,
          conversationId: conversation.id,
          teammateId: senderId,
          isOwner: true,
        },
      });
    } else {
      const counterParties = participantIds
        .map((participantId) => {
          if (participantId !== senderId) {
            return {
              workspaceCode: workspaceCode,
              conversationId: conversation.id,
              teammateId: participantId,
            };
          }
        })
        .filter((c) => c !== undefined);

      await this.prisma.conversationParticipant.createMany({
        data: [
          {
            workspaceCode: workspaceCode,
            conversationId: conversation.id,
            teammateId: senderId,
            isOwner: true,
          },
          ...counterParties,
        ],
      });
    }

    if (!isEmpty(openingMessage)) {
      await this.sendTextMessageWithConversation(
        conversation,
        senderId,
        openingMessage,
        sentAt,
      );
    }

    return conversation;
  }

  async sendTextMessage(
    conversationId: number,
    senderId: number,
    content: string[],
    sentAt: Date,
  ): Promise<Message> {
    const conversation = await this.prisma.conversation.findUniqueOrThrow({
      where: {
        id: conversationId,
      },
    });
    return await this.sendTextMessageWithConversation(
      conversation,
      senderId,
      content,
      sentAt,
    );
  }

  private async sendTextMessageWithConversation(
    conversation: Conversation,
    senderId: number,
    content: string[],
    sentAt: Date,
  ) {
    const messageContent = content.join('\n');
    return this.prisma.message.create({
      data: {
        workspaceCode: conversation.workspaceCode,
        conversationId: conversation.id,
        authorId: senderId,
        content: messageContent,
        sentAt,
      },
    });
  }

  private participantSignatureQuery(conversationType: string) {
    switch (conversationType) {
      case ConversationType.COLLABORATIVE:
        return {
          participantSignature: {
            in: null,
          },
        };

      case ConversationType.PRIVATE:
        return {
          participantSignature: {
            not: null,
          },
        };
      case ConversationType.ALL:
        return {};
    }
  }

  async conversations(
    workspaceCode: string,
    teammateId: number,
    conversationType: string,
    limit = 7,
  ) {
    const conversations = await this.prisma.conversation.findMany({
      where: {
        workspaceCode,
        ...this.participantSignatureQuery(conversationType),
        conversationParticipants: {
          some: {
            teammateId: teammateId,
          },
        },
        // A draft is listed only for its owner (the inviter).
        // The new teammate never sees it.
        OR: [
          { status: { not: ConversationStatus.DRAFT } },
          {
            status: ConversationStatus.DRAFT,
            conversationParticipants: { some: { teammateId, isOwner: true } },
          },
        ],
      },
      include: {
        conversationParticipants: true,
      },
      orderBy: {
        updatedAt: 'desc', //TODO: this is temporary and we should be depending on lastMessageAt
      },
      take: limit,
    });
    return conversations.map(
      ({
        id: conversationId,
        status,
        conversationParticipants: participants,
      }) => {
        const owner = participants.find((participant) => participant.isOwner);
        const otherParticipants = participants.filter(
          (participant) => !participant.isOwner,
        );

        if (!owner) {
          throw Error(
            `Malformed conversation participants for conversation; id=${conversationId}`,
          );
        }

        return {
          id: conversationId,
          authorId: owner.teammateId,
          status, // drives the sidebar "Draft" row and routing
          participantIds: otherParticipants.map(
            (participant) => participant.teammateId,
          ),
        };
      },
    );
  }

  /**
   * Entry point called by the controller. Looks up the workspace and the
   * accepter, builds the template text, then delegates to createOrGetWelcomeDraft.
   */
  async createWelcomeDraft(
    workspaceCode: string,
    inviter: Teammate,
    accepterId: number,
  ): Promise<WelcomeDraftResult> {
    const [workspace, accepter] = await Promise.all([
      this.prisma.workspace.findFirstOrThrow({
        where: { code: workspaceCode },
      }),
      this.prisma.teammate.findFirst({
        where: { id: accepterId, workspaceCode },
      }),
    ]);

    if (!accepter) {
      throw new NotFoundInDb(`teammate not found; id=${accepterId}`);
    }

    const content = buildWelcomeDraft({
      accepterName: accepter.firstName,
      workspaceName: cleanWorkspaceName(workspace),
    });

    return this.createOrGetWelcomeDraft(
      inviter.id,
      accepter.id,
      workspaceCode,
      content,
    );
  }

  /**
   *  1. If a welcome draft already exists, return it (resume).
   *  2. If the two teammates already have a real direct conversation, return it
   *     so the page can redirect there.
   *  3. Otherwise create a new draft under the draft key.
   */
  async createOrGetWelcomeDraft(
    inviterId: number,
    accepterId: number,
    workspaceCode: string,
    content: string[],
  ): Promise<WelcomeDraftResult> {
    const draftKey = this.conversationsService.welcomeDraftSignature(
      workspaceCode,
      [inviterId, accepterId],
    );
    const directKey = this.conversationsService.participantSignature(
      workspaceCode,
      [inviterId, accepterId],
    );

    // 1. Resume: a welcome draft already exists for these two teammates.
    const existingDraft = await this.findDraftByKey(draftKey);
    if (existingDraft) return existingDraft;

    // 2. Redirect: the two teammates already have a real direct conversation.
    const activeConversation = await this.prisma.conversation.findUnique({
      where: { participantSignature: directKey },
      select: { id: true, status: true },
    });
    if (activeConversation) {
      return {
        status: activeConversation.status as Exclude<
          ConversationStatus,
          'DRAFT'
        >,
        conversationId: activeConversation.id,
      };
    }

    // 3. Create a new draft under the draft key.
    try {
      return await this.prisma.$transaction(async (tx) => {
        const conversation = await tx.conversation.create({
          data: {
            workspaceCode,
            participantSignature: draftKey,
            status: ConversationStatus.DRAFT,
          },
        });

        await tx.conversationParticipant.createMany({
          data: [
            {
              workspaceCode,
              conversationId: conversation.id,
              teammateId: inviterId,
              isOwner: true,
            },
            {
              workspaceCode,
              conversationId: conversation.id,
              teammateId: accepterId,
            },
          ],
        });

        const message = await tx.message.create({
          data: {
            workspaceCode,
            conversationId: conversation.id,
            authorId: inviterId,
            content: content.join('\n'),
            sentAt: new Date(),
          },
        });

        return {
          status: 'draft' as const,
          conversationId: conversation.id,
          message: { id: message.id, content },
        };
      });
    } catch (error) {
      // Two requests created the draft at once (e.g. React Strict Mode double mount).
      // The unique draft key rejects the second insert; re-read and return the winner.
      if (existsInDbError(error)) {
        const winner = await this.findDraftByKey(draftKey);
        if (winner) return winner;
      }
      throw error;
    }
  }

  private async findDraftByKey(
    draftKey: string,
  ): Promise<Extract<WelcomeDraftResult, { status: 'draft' }> | null> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { participantSignature: draftKey },
      include: { messages: { orderBy: { id: 'asc' }, take: 1 } },
    });

    if (!conversation) return null;

    const [message] = conversation.messages;
    if (!message) {
      // Creation is transactional, so a draft always has its template message.
      throw new Error(
        `draft conversation has no template message; id=${conversation.id}`,
      );
    }

    return {
      status: 'draft',
      conversationId: conversation.id,
      message: { id: message.id, content: message.content.split('\n') },
    };
  }

  /**
   * Flips the draft to OPEN and takes over the direct key in a single transaction,
   * then updates the template message with the inviter's final text.
   * Returns the updated message so the controller can notify the new teammate.
   */
  async sendDraft(
    conversationId: number,
    content: string[],
    sentAt: Date,
  ): Promise<Message> {
    return this.prisma.$transaction(async (tx) => {
      const conversation = await tx.conversation.findUniqueOrThrow({
        where: { id: conversationId },
        select: { status: true, workspaceCode: true },
      });

      if (conversation.status !== ConversationStatus.DRAFT) {
        throw new ConflictException('Conversation is not a draft');
      }

      const participants = await tx.conversationParticipant.findMany({
        where: { conversationId },
        select: { teammateId: true },
      });

      const directKey = this.conversationsService.participantSignature(
        conversation.workspaceCode,
        participants.map((p) => p.teammateId),
      );

      // Flip DRAFT->OPEN and take over the direct key in one step, but only
      // while the row is still a draft. updateMany returns a count instead of
      // throwing on a no-match, so a lost race becomes a clean 409.
      let flipped: { count: number };
      try {
        flipped = await tx.conversation.updateMany({
          where: { id: conversationId, status: ConversationStatus.DRAFT },
          data: {
            status: ConversationStatus.OPEN,
            participantSignature: directKey,
          },
        });
      } catch (error) {
        // The new teammate already created the direct conversation: direct key taken.
        if (existsInDbError(error)) {
          throw new ConflictException(
            'A direct conversation with this teammate already exists',
          );
        }
        throw error;
      }

      if (flipped.count === 0) {
        throw new ConflictException('Conversation is not a draft');
      }

      const template = await tx.message.findFirstOrThrow({
        where: { conversationId },
        orderBy: { id: 'asc' },
      });

      return tx.message.update({
        where: { id: template.id },
        data: { content: content.join('\n'), sentAt },
      });
    });
  }

  /**
   * Deletes the draft conversation. The status predicate means a live
   * conversation can never be deleted through this path. Participants and
   * messages cascade (onDelete: Cascade).
   */
  async discardDraft(conversationId: number): Promise<void> {
    const deleted = await this.prisma.conversation.deleteMany({
      where: { id: conversationId, status: ConversationStatus.DRAFT },
    });

    if (deleted.count === 0) {
      throw new ConflictException('Conversation is not a draft');
    }
  }
}
