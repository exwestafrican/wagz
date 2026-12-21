import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  Validate,
  ValidateNested,
} from 'class-validator';
import { IsNotDisposableEmail } from '@/common/validators/is-not-disposable-email.decorator';
import { IsValidIANATimezoneConstraint } from '@/common/validators/is-valid-iana-timezone';
import { IsValidPhoneNumberConstraint } from '@/common/validators/is-valid-phone-number';
import { IsRideDateTimeConstraint } from '@/fahari/booking/validators/is-ride-date-time';

export class RideRequestPhoneNumberDto {
  @ApiProperty({
    description: 'Country calling code, including the leading +',
    example: '+234',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(8)
  countryCallingCode: string;

  @ApiProperty({
    description: 'National phone number',
    example: '8031234567',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  nationalNumber: string;
}

export class CreateRideRequestDto {
  @ApiProperty({
    description: 'Experience code for the resort',
    example: 'araiye',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  experienceCode: string;

  @ApiProperty({ description: 'Number of passengers', example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  numberOfPassengers: number;

  @ApiProperty({
    description: 'Where to pick the guest up',
    example: '12 Admiralty Way, Lekki',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  pickupLocation: string;

  @ApiProperty({
    description: 'Landmark closest to the pickup location',
    example: 'Opposite Shoprite',
    required: false,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  nearestLandmark?: string;

  @ApiProperty({
    description:
      'When to pick the guest up. Send the picked local date-time without an offset, such as 2026-12-26T00:00:00, and it is read in timezone. A UTC instant with Z or an offset is still accepted.',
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
      'When to leave the resort. Omit for a one-way trip. Same date-time format as pickupDateTime.',
    type: String,
    format: 'date-time',
    example: '2026-12-26T14:00:00',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Validate(IsRideDateTimeConstraint)
  departureDateTime?: string;

  @ApiProperty({ description: 'Guest first name', example: 'Amara' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  @ApiProperty({ description: 'Guest last name', example: 'Okafor' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName: string;

  @ApiProperty({
    description: 'Guest email',
    example: 'guest@example.com',
  })
  @IsEmail()
  @IsNotDisposableEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ type: RideRequestPhoneNumberDto })
  @ValidateNested()
  @Type(() => RideRequestPhoneNumberDto)
  @Validate(IsValidPhoneNumberConstraint)
  phoneNumber: RideRequestPhoneNumberDto;

  @ApiProperty({
    description:
      'IANA timezone used to read picked local date-times and to count calendar days. Defaults to Africa/Lagos when omitted.',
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
