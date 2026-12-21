import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString } from 'class-validator';

export class CreateWelcomeDraftDto {
  @ApiProperty({ example: '12er56' })
  @IsString()
  @IsNotEmpty()
  workspaceCode: string;

  @ApiProperty({ example: 42, description: 'Teammate who accepted the invite' })
  @IsInt()
  @IsNotEmpty()
  teammateId: number;
}
