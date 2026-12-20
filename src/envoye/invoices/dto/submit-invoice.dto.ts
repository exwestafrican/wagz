import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { MAX_ATTACHMENTS_PER_INVOICE } from '@/envoye/invoices/const';
import { cleanText } from '@/envoye/invoices/normalize';

const clean = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? cleanText(value) : value;

export class SubmitInvoiceDto {
  @ApiProperty({ example: 'March consulting — Westp', maxLength: 150 })
  @Transform(clean)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title: string;

  @ApiProperty({
    description: "The submitter's own invoice number",
    example: 'INV-1042',
    maxLength: 50,
  })
  @Transform(clean)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  invoiceNumber: string;

  @ApiProperty({
    description: 'Amount in Naira, written with at most two decimal places',
    example: '1850.50',
  })
  @IsString()
  @Matches(/^\d{1,12}(\.\d{1,2})?$/, {
    message: 'amount must be a number with at most two decimal places',
  })
  amount: string;

  @ApiProperty({
    description: 'Date the invoice is due',
    example: '2027-04-15',
  })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dueDate must be a date in the format YYYY-MM-DD',
  })
  @IsISO8601({ strict: true })
  dueDate: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiProperty({
    description: 'Ids of files already uploaded for this invoice',
    type: [String],
    minItems: 1,
    maxItems: MAX_ATTACHMENTS_PER_INVOICE,
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'An invoice needs at least one attachment' })
  @ArrayMaxSize(MAX_ATTACHMENTS_PER_INVOICE)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  attachmentIds: string[];
}
