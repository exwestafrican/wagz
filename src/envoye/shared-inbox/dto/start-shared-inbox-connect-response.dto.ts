import { ApiProperty } from '@nestjs/swagger';

export class StartSharedInboxConnectResponseDto {
  @ApiProperty({
    description: 'Google authorization URL to open in the browser',
  })
  authorizationUrl: string;
}
