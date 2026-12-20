import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { InvoiceStatus } from '@/generated/prisma/enums';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@/envoye/invoices/const';

export class PagedInvoicesQueryDto {
  @ApiProperty({ example: '12er56' })
  @IsString()
  workspaceCode: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    default: DEFAULT_PAGE_SIZE,
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize: number = DEFAULT_PAGE_SIZE;
}

export class ListAllInvoicesQueryDto extends PagedInvoicesQueryDto {
  @ApiPropertyOptional({
    enum: InvoiceStatus,
    description: 'Only return invoices in this status',
  })
  @IsOptional()
  @IsEnum(InvoiceStatus)
  status?: InvoiceStatus;
}
