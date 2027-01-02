import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class CompleteSharedInboxOAuthDto {
  @ApiProperty({
    description: 'Authorization code returned by Google after sign-in',
  })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({
    description: 'OAuth state returned by Google, matching the connect attempt',
  })
  @IsString()
  @IsNotEmpty()
  state: string;
}
