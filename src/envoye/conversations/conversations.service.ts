import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { notInDbError } from '@/common/error-type';
import { ConversationStatus } from '@/generated/prisma/enums';
import { Teammate } from '@/generated/prisma/client';
import { render } from '@react-email/render';
import NewMessageNotificationTemplate from '@/emails/templates/envoye/new-message-notification.template';
import React from 'react';
import { fullName } from '@/envoye/teammates/utils/full-name';
import { EMAIL_CLIENT, type EmailClient } from '@/messaging/email/email-client';
import { faker } from '@faker-js/faker';
import { quotes } from '@/envoye/conversations/messangers/quotes';
import { LinkService } from '@/common/link-service';
import cleanWorkspaceName from '@/envoye/workspace/utils/CleanWorkspaceName';

@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(EMAIL_CLIENT) private readonly emailClient: EmailClient,
    private readonly linkService: LinkService,
  ) {}

  async runIfConversationParticipant<T>(
    conversationId: number,
    teammateId: number,
    action: () => Promise<T>,
    options?: { allowDraftOwner?: boolean },
  ): Promise<T> {
    try {
      const participant = await this.prisma.conversationParticipant.findFirstOrThrow({
        where: { conversationId, teammateId },
        select: {
          isOwner: true,
          conversation: { select: { status: true } },
        },
      });

      // A draft is invisible on every generic endpoint (chat-history, send-text, etc.).
      // Only send-draft and discard-draft opt in with { allowDraftOwner: true },
      // and only the owner (the inviter) is allowed through even then.
      if (participant.conversation.status === ConversationStatus.DRAFT) {
        const ownerMayProceed =
          options?.allowDraftOwner === true && participant.isOwner;
        if (!ownerMayProceed) {
          throw new NotFoundException();
        }
      }

      return action();
    } catch (error) {
      if (notInDbError(error)) {
        throw new NotFoundException();
      }
      throw error;
    }
  }

  async notifyRecipients(
    workspaceCode: string,
    conversationId: number,
    sender: Teammate,
    message: string,
  ) {
    //TODO: debounce notification for 5 minutes
    const randomNumber = faker.number.int({ min: 0, max: 1 });
    const workspace = await this.prisma.workspace.findFirstOrThrow({
      where: {
        code: workspaceCode,
      },
    });
    const recipients = await this.prisma.conversationParticipant.findMany({
      include: { teammate: true },
      where: {
        conversationId,
        teammateId: {
          not: sender.id,
        },
      },
    });

    const conversationUrl = this.linkService.conversationUrl(
      workspaceCode,
      conversationId,
    );

    const workspaceName = cleanWorkspaceName(workspace);

    for (const recipient of recipients) {
      const emailHtml = await render(
        React.createElement(NewMessageNotificationTemplate, {
          workspaceName: workspaceName,
          senderName: sender.firstName,
          message: message,
          url: conversationUrl,
          quote: quotes[randomNumber],
        }),
      );

      await this.emailClient.send({
        from: {
          email: `${workspaceName.toLowerCase()}+notifications@envoye.co`,
          name: fullName(sender),
        },
        to: {
          email: recipient.teammate.email,
          name: fullName(recipient.teammate),
        },
        subject: `${sender.firstName} envoyed you 📬`,
        html: emailHtml,
      });
    }
  }

  participantSignature(workspaceCode: string, teammateIds: number[]) {
    const sorted = [...teammateIds].sort((a, b) => a - b); // ascending, non-mutating
    return [workspaceCode, ...sorted].join(':'); // e.g. acme:4:9
  }

  welcomeDraftSignature(workspaceCode: string, teammateIds: number[]) {
    return `draft:${this.participantSignature(workspaceCode, teammateIds)}`; // e.g. draft:acme:4:9
  }
}
