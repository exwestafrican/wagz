import { ApiProperty } from '@nestjs/swagger';
import {
  SharedInbox,
  SharedInboxConnectionStatus,
} from '@/generated/prisma/client';

export class SharedInboxResponseDto {
  @ApiProperty({ description: 'Shared inbox ID', example: 1 })
  id: number;

  @ApiProperty({ description: 'Workspace code', example: '12er56' })
  workspaceCode: string;

  @ApiProperty({
    description: 'Email address of the shared inbox',
    example: 'support@kobomart.com',
  })
  email: string;

  @ApiProperty({ description: 'Name of the shared inbox', example: 'Support' })
  name: string;

  @ApiProperty({
    description: 'ID of the teammate who created the shared inbox',
    example: 3,
  })
  createdById: number;

  @ApiProperty({ description: 'When the shared inbox was created' })
  createdAt: Date;

  @ApiProperty({
    description: 'Whether the shared inbox is connected to Gmail',
    enum: SharedInboxConnectionStatus,
  })
  connectionStatus: SharedInboxConnectionStatus;
}

export function toSharedInboxResponse(
  sharedInbox: SharedInbox,
): SharedInboxResponseDto {
  return {
    id: sharedInbox.id,
    workspaceCode: sharedInbox.workspaceCode,
    email: sharedInbox.email,
    name: sharedInbox.name,
    createdById: sharedInbox.createdById,
    createdAt: sharedInbox.createdAt,
    connectionStatus: sharedInbox.connectionStatus,
  };
}
