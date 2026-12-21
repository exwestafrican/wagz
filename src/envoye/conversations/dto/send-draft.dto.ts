import { SendTextMessageDto } from '@/envoye/conversations/dto/send-message.dto';

// Inherits workspaceCode, conversationId, message (ArrayNotEmpty, MaxCharacterLimit),
// and the sentAt skew check from SendTextMessageDto.
export class SendDraftDto extends SendTextMessageDto {}
