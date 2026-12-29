import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { IsValidEmail } from '@/common/validators/is-valid-email';

export class CreateSharedInboxDto {
  @ApiProperty({ description: 'Workspace code', example: '12er56' })
  @IsString()
  @IsNotEmpty()
  workspaceCode: string;

  @ApiProperty({
    description: 'Email address of the shared inbox',
    example: 'support@kobomart.com',
  })
  @IsValidEmail()
  email: string;

  @ApiProperty({
    description: 'Name the workspace calls this shared inbox',
    example: 'Support',
    maxLength: 100,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
}
