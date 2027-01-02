import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';

export class StartSharedInboxConnectDto {
  @ApiProperty({ description: 'Shared inbox ID', example: 1 })
  @IsInt()
  @Min(1)
  sharedInboxId: number;
}
