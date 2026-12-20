import { Injectable } from '@nestjs/common';
import { Invoice, Teammate } from '@/generated/prisma/client';
import { RoleService } from '@/permission/role/role.service';
import { PERMISSIONS } from '@/permission/types';

/**
 * The one place that decides who can see and act on invoices.
 * Change the rules here and every invoice endpoint follows.
 */
@Injectable()
export class InvoiceAccessPolicy {
  // Holding this permission makes a teammate an invoice reviewer.
  readonly reviewPermission = PERMISSIONS.MANAGE_TEAMMATES;

  constructor(private readonly roleService: RoleService) {}

  // Reviewers see every invoice in the workspace and can approve, reject and mark as paid.
  isReviewer(teammate: Teammate): boolean {
    return this.roleService.hasPermission(
      teammate.groups,
      this.reviewPermission,
    );
  }

  canViewInvoice(teammate: Teammate, invoice: Invoice): boolean {
    return invoice.submittedById === teammate.id || this.isReviewer(teammate);
  }

  // Only reviewers get to know which teammate approved, rejected or paid an invoice.
  canSeeWhoDecided(teammate: Teammate): boolean {
    return this.isReviewer(teammate);
  }

  // Nobody decides on an invoice they submitted themselves.
  canDecideOn(teammate: Teammate, invoice: Invoice): boolean {
    return this.isReviewer(teammate) && invoice.submittedById !== teammate.id;
  }
}
