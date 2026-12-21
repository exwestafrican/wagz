import { ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Validate,
} from 'class-validator';
import { IsValidIANATimezoneConstraint } from '@/common/validators/is-valid-iana-timezone';
import { IsRideDateTimeConstraint } from '@/fahari/booking/validators/is-ride-date-time';

export class CalculateRideFareQueryDto {
  @ApiProperty({ description: 'Client code', example: 'araiye' })
  @IsString()
  @IsNotEmpty()
  clientCode: string;

  @ApiProperty({
    description:
      'When to pick the guest up. Send the picked local date-time without an offset, and it is read in timezone. A UTC instant with Z or an offset is still accepted.',
    type: String,
    format: 'date-time',
    example: '2026-12-26T00:00:00',
  })
  @IsString()
  @IsNotEmpty()
  @Validate(IsRideDateTimeConstraint)
  pickupDateTime: string;

  @ApiProperty({
    description:
      'When the guest is brought back from the meetup. Same date-time format as pickupDateTime.',
    type: String,
    format: 'date-time',
    example: '2026-12-26T14:00:00',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Validate(IsRideDateTimeConstraint)
  returnDateTime?: string;

  @ApiProperty({
    description:
      'IANA timezone used to read local date-times and to count calendar days. Defaults to Africa/Lagos when omitted.',
    example: 'Africa/Lagos',
    required: false,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  @Validate(IsValidIANATimezoneConstraint)
  timezone?: string;
}
