import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { User } from '@/auth/decorator/user.decorator';
import RequestUser from '@/auth/domain/request-user';
import { SupabaseAuthGuard } from '@/auth/guard/supabase.guard';
import ApiBadRequestResponse from '@/common/decorators/bad-response';
import { notInDbError } from '@/common/error-type';
import FeatureFlagManager from '@/envoye/feature-flag/manager';
import { Teammate } from '@/generated/prisma/client';
import { PermissionService } from '@/permission/permission.service';
import { MAX_DOCUMENT_BYTES } from '@/storage/file-manager';
import {
  INVOICE_CURRENCY,
  INVOICES_FEATURE_KEY,
} from '@/envoye/invoices/const';
import { InvoiceAccessPolicy } from '@/envoye/invoices/invoice-access.policy';
import { InvoiceAttachmentsService } from '@/envoye/invoices/invoice-attachments.service';
import { InvoicesService } from '@/envoye/invoices/invoices.service';
import {
  ListAllInvoicesQueryDto,
  PagedInvoicesQueryDto,
} from '@/envoye/invoices/dto/list-invoices-query.dto';
import {
  InvoiceAttachmentResponseDto,
  InvoiceResponseDto,
  InvoiceSummaryResponseDto,
  InvoiceWithDetails,
  PagedInvoicesResponseDto,
  toAttachmentResponse,
  toInvoiceResponse,
} from '@/envoye/invoices/dto/invoice-response.dto';
import { SubmitInvoiceDto } from '@/envoye/invoices/dto/submit-invoice.dto';
import { PageOfInvoices } from '@/envoye/invoices/invoices.service';

type UploadedInvoiceFile = {
  buffer: Buffer;
  originalname: string;
};

const WorkspaceCodeQuery = () =>
  ApiQuery({
    name: 'workspaceCode',
    required: true,
    type: String,
    description: 'Workspace Code',
    example: '12er56',
  });

@Controller('invoices')
@ApiTags('invoices')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
export class InvoicesController {
  constructor(
    private readonly invoicesService: InvoicesService,
    private readonly attachmentsService: InvoiceAttachmentsService,
    private readonly permissionService: PermissionService,
    private readonly featureFlagManager: FeatureFlagManager,
    private readonly accessPolicy: InvoiceAccessPolicy,
  ) {}

  @Post('attachments')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_DOCUMENT_BYTES } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Upload a file (PDF, PNG or JPG) to attach to an invoice later',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @WorkspaceCodeQuery()
  @ApiResponse({
    status: HttpStatus.CREATED,
    type: InvoiceAttachmentResponseDto,
  })
  @ApiBadRequestResponse()
  async uploadAttachment(
    @User() requestUser: RequestUser,
    @Query('workspaceCode') workspaceCode: string,
    @UploadedFile() file: UploadedInvoiceFile | undefined,
  ): Promise<InvoiceAttachmentResponseDto> {
    if (!file?.buffer) throw new BadRequestException('File is required');

    return this.asWorkspaceMember(
      requestUser,
      workspaceCode,
      async (teammate) =>
        toAttachmentResponse(
          await this.attachmentsService.uploadDraft(
            teammate,
            file.buffer,
            file.originalname,
          ),
        ),
    );
  }

  @Delete('attachments/:attachmentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a file that has not been submitted yet' })
  @WorkspaceCodeQuery()
  async deleteAttachment(
    @User() requestUser: RequestUser,
    @Query('workspaceCode') workspaceCode: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ): Promise<void> {
    await this.asWorkspaceMember(requestUser, workspaceCode, (teammate) =>
      this.attachmentsService.deleteDraft(teammate, attachmentId),
    );
  }

  @Get('attachments/:attachmentId/content')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'Open an attached file' })
  @WorkspaceCodeQuery()
  async attachmentContent(
    @User() requestUser: RequestUser,
    @Query('workspaceCode') workspaceCode: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { attachment, bytes } = await this.asWorkspaceMember(
      requestUser,
      workspaceCode,
      (teammate) =>
        this.attachmentsService.contentVisibleTo(teammate, attachmentId),
    );
    response.set({
      'Content-Type': attachment.contentType,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`,
    });
    return new StreamableFile(bytes);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit an invoice for review' })
  @WorkspaceCodeQuery()
  @ApiResponse({ status: HttpStatus.CREATED, type: InvoiceResponseDto })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'An invoice with this title and invoice number exists',
  })
  @ApiBadRequestResponse()
  async submit(
    @User() requestUser: RequestUser,
    @Query('workspaceCode') workspaceCode: string,
    @Body() submission: SubmitInvoiceDto,
  ): Promise<InvoiceResponseDto> {
    return this.asWorkspaceMember(
      requestUser,
      workspaceCode,
      async (teammate) =>
        this.toResponse(
          teammate,
          await this.invoicesService.submit(teammate, submission),
        ),
    );
  }

  @Get('mine')
  @ApiOperation({ summary: 'Invoices I submitted, newest first' })
  @ApiResponse({ status: HttpStatus.OK, type: PagedInvoicesResponseDto })
  @ApiBadRequestResponse()
  async myInvoices(
    @User() requestUser: RequestUser,
    @Query() query: PagedInvoicesQueryDto,
  ): Promise<PagedInvoicesResponseDto> {
    return this.asWorkspaceMember(
      requestUser,
      query.workspaceCode,
      async (teammate) =>
        this.toPagedResponse(
          teammate,
          await this.invoicesService.submittedBy(
            teammate,
            query.page,
            query.pageSize,
          ),
        ),
    );
  }

  @Get('pending')
  @ApiOperation({ summary: 'Every invoice waiting for a decision (reviewers)' })
  @WorkspaceCodeQuery()
  @ApiResponse({ status: HttpStatus.OK, type: [InvoiceResponseDto] })
  async pendingInvoices(
    @User() requestUser: RequestUser,
    @Query('workspaceCode') workspaceCode: string,
  ): Promise<InvoiceResponseDto[]> {
    return this.asReviewer(requestUser, workspaceCode, async (reviewer) => {
      const invoices = await this.invoicesService.pending(workspaceCode);
      return invoices.map((invoice) => this.toResponse(reviewer, invoice));
    });
  }

  @Get('summary')
  @ApiOperation({ summary: 'Totals for the reviewer summary cards' })
  @WorkspaceCodeQuery()
  @ApiResponse({ status: HttpStatus.OK, type: InvoiceSummaryResponseDto })
  async summary(
    @User() requestUser: RequestUser,
    @Query('workspaceCode') workspaceCode: string,
  ): Promise<InvoiceSummaryResponseDto> {
    return this.asReviewer(requestUser, workspaceCode, async () => {
      const summary = await this.invoicesService.summary(workspaceCode);
      return {
        pendingCount: summary.pendingCount,
        approvedThisMonth: summary.approvedThisMonth.toFixed(2),
        paidThisMonth: summary.paidThisMonth.toFixed(2),
        currency: INVOICE_CURRENCY,
      };
    });
  }

  @Get()
  @ApiOperation({ summary: 'Every invoice in the workspace (reviewers)' })
  @ApiResponse({ status: HttpStatus.OK, type: PagedInvoicesResponseDto })
  @ApiBadRequestResponse()
  async allInvoices(
    @User() requestUser: RequestUser,
    @Query() query: ListAllInvoicesQueryDto,
  ): Promise<PagedInvoicesResponseDto> {
    return this.asReviewer(requestUser, query.workspaceCode, async (reviewer) =>
      this.toPagedResponse(
        reviewer,
        await this.invoicesService.inWorkspace(
          query.workspaceCode,
          query.status,
          query.page,
          query.pageSize,
        ),
      ),
    );
  }

  @Get(':invoiceId')
  @ApiOperation({ summary: 'One invoice with its notes and attachments' })
  @WorkspaceCodeQuery()
  @ApiResponse({ status: HttpStatus.OK, type: InvoiceResponseDto })
  async invoice(
    @User() requestUser: RequestUser,
    @Query('workspaceCode') workspaceCode: string,
    @Param('invoiceId', ParseIntPipe) invoiceId: number,
  ): Promise<InvoiceResponseDto> {
    return this.asWorkspaceMember(
      requestUser,
      workspaceCode,
      async (teammate) =>
        this.toResponse(
          teammate,
          await this.invoicesService.visibleTo(teammate, invoiceId),
        ),
    );
  }

  @Post(':invoiceId/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a pending invoice (reviewers)' })
  @WorkspaceCodeQuery()
  @ApiResponse({ status: HttpStatus.OK, type: InvoiceResponseDto })
  async approve(
    @User() requestUser: RequestUser,
    @Query('workspaceCode') workspaceCode: string,
    @Param('invoiceId', ParseIntPipe) invoiceId: number,
  ): Promise<InvoiceResponseDto> {
    return this.asReviewer(requestUser, workspaceCode, async (reviewer) =>
      this.toResponse(
        reviewer,
        await this.invoicesService.approve(reviewer, invoiceId),
      ),
    );
  }

  @Post(':invoiceId/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a pending invoice (reviewers)' })
  @WorkspaceCodeQuery()
  @ApiResponse({ status: HttpStatus.OK, type: InvoiceResponseDto })
  async reject(
    @User() requestUser: RequestUser,
    @Query('workspaceCode') workspaceCode: string,
    @Param('invoiceId', ParseIntPipe) invoiceId: number,
  ): Promise<InvoiceResponseDto> {
    return this.asReviewer(requestUser, workspaceCode, async (reviewer) =>
      this.toResponse(
        reviewer,
        await this.invoicesService.reject(reviewer, invoiceId),
      ),
    );
  }

  @Post(':invoiceId/mark-paid')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record an approved invoice as paid (reviewers)' })
  @WorkspaceCodeQuery()
  @ApiResponse({ status: HttpStatus.OK, type: InvoiceResponseDto })
  async markPaid(
    @User() requestUser: RequestUser,
    @Query('workspaceCode') workspaceCode: string,
    @Param('invoiceId', ParseIntPipe) invoiceId: number,
  ): Promise<InvoiceResponseDto> {
    return this.asReviewer(requestUser, workspaceCode, async (reviewer) =>
      this.toResponse(
        reviewer,
        await this.invoicesService.markPaid(reviewer, invoiceId),
      ),
    );
  }

  private async asWorkspaceMember<T>(
    requestUser: RequestUser,
    workspaceCode: string,
    action: (teammate: Teammate) => Promise<T>,
  ): Promise<T> {
    return await this.permissionService.runIfActiveWorkspaceMember(
      requestUser,
      workspaceCode,
      async (teammate) => {
        await this.assertInvoicesEnabled(workspaceCode);
        return action(teammate);
      },
    );
  }

  private async asReviewer<T>(
    requestUser: RequestUser,
    workspaceCode: string,
    action: (reviewer: Teammate) => Promise<T>,
  ): Promise<T> {
    return await this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
      requestUser,
      workspaceCode,
      this.accessPolicy.reviewPermission,
      async (reviewer) => {
        await this.assertInvoicesEnabled(workspaceCode);
        return action(reviewer);
      },
    );
  }

  private async assertInvoicesEnabled(workspaceCode: string): Promise<void> {
    let enabled = false;
    try {
      enabled = await this.featureFlagManager.enabled(
        workspaceCode,
        INVOICES_FEATURE_KEY,
      );
    } catch (error) {
      // A flag that was never created is the same as a flag that is off.
      if (!notInDbError(error)) throw error;
    }
    if (!enabled)
      throw new ForbiddenException(
        'Invoices are not enabled for this workspace',
      );
  }

  private toResponse(
    viewer: Teammate,
    invoice: InvoiceWithDetails,
  ): InvoiceResponseDto {
    return toInvoiceResponse(invoice, {
      includeWhoDecided: this.accessPolicy.canSeeWhoDecided(viewer),
    });
  }

  private toPagedResponse(
    viewer: Teammate,
    page: PageOfInvoices,
  ): PagedInvoicesResponseDto {
    return {
      ...page,
      items: page.items.map((invoice) => this.toResponse(viewer, invoice)),
    };
  }
}
