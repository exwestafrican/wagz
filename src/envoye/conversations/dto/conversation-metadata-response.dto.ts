import { ApiProperty } from '@nestjs/swagger';
import { ConversationStatus } from '@/generated/prisma/enums';

export class ConversationMetadataResponseDto {
  @ApiProperty({ description: 'Conversation ID', example: 123 })
  id: number;

  @ApiProperty({ description: 'author teammate ID', example: 10 })
  authorId: number;

  @ApiProperty({
    description: 'Other participant teammate IDs in the conversation',
    example: [12],
    type: [Number],
  })
  participantIds: number[];

  @ApiProperty({
    enum: ConversationStatus,
    description:
      'Current status of the conversation. A "draft" row is only returned to the inviter (owner); the new teammate never sees it.',
  })
  status: ConversationStatus;
}
