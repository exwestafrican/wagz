import { ApiProperty } from '@nestjs/swagger';
import { ConversationStatus } from '@/generated/prisma/enums';

export class DraftMessageDto {
  @ApiProperty({ description: 'Message ID', example: 1 })
  id: number;

  @ApiProperty({ description: 'Message lines', type: [String] })
  content: string[];
}

export class WelcomeDraftResponseDto {
  @ApiProperty({
    enum: ConversationStatus,
    description:
      '"draft" means the welcome draft was created or resumed. Any other status means the two teammates already have a direct conversation; the page should redirect to it.',
  })
  status: ConversationStatus;

  @ApiProperty({ description: 'Conversation ID', example: 7 })
  conversationId: number;

  @ApiProperty({
    type: () => DraftMessageDto,
    required: false,
    description: 'Present only when status is "draft". Pre-fills the welcome composer.',
  })
  message?: DraftMessageDto;
}
