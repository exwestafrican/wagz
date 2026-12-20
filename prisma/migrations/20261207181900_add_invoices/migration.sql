-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'PAID');

-- CreateTable
CREATE TABLE "invoice" (
    "id" SERIAL NOT NULL,
    "workspaceCode" VARCHAR(6) NOT NULL,
    "submittedById" INTEGER NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "normalizedTitle" VARCHAR(150) NOT NULL,
    "invoiceNumber" VARCHAR(50) NOT NULL,
    "normalizedInvoiceNumber" VARCHAR(50) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'NGN',
    "dueDate" DATE NOT NULL,
    "notes" VARCHAR(2000),
    "status" "InvoiceStatus" NOT NULL DEFAULT 'PENDING',
    "approvedById" INTEGER,
    "approvedAt" TIMESTAMP(3),
    "rejectedById" INTEGER,
    "rejectedAt" TIMESTAMP(3),
    "paidById" INTEGER,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_attachment" (
    "id" UUID NOT NULL,
    "workspaceCode" VARCHAR(6) NOT NULL,
    "uploadedById" INTEGER NOT NULL,
    "invoiceId" INTEGER,
    "fileName" VARCHAR(255) NOT NULL,
    "contentType" VARCHAR(100) NOT NULL,
    "sizeInBytes" INTEGER NOT NULL,
    "storagePath" VARCHAR(600) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "invoice_workspaceCode_status_createdAt_idx" ON "invoice"("workspaceCode", "status", "createdAt");

-- CreateIndex
CREATE INDEX "invoice_workspaceCode_submittedById_createdAt_idx" ON "invoice"("workspaceCode", "submittedById", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_workspaceCode_normalizedInvoiceNumber_normalizedTit_key" ON "invoice"("workspaceCode", "normalizedInvoiceNumber", "normalizedTitle");

-- CreateIndex
CREATE INDEX "invoice_attachment_invoiceId_idx" ON "invoice_attachment"("invoiceId");

-- CreateIndex
CREATE INDEX "invoice_attachment_createdAt_idx" ON "invoice_attachment"("createdAt");

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_workspaceCode_fkey" FOREIGN KEY ("workspaceCode") REFERENCES "workspace"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "teammate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "teammate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_rejectedById_fkey" FOREIGN KEY ("rejectedById") REFERENCES "teammate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "teammate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_attachment" ADD CONSTRAINT "invoice_attachment_workspaceCode_fkey" FOREIGN KEY ("workspaceCode") REFERENCES "workspace"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_attachment" ADD CONSTRAINT "invoice_attachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "teammate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_attachment" ADD CONSTRAINT "invoice_attachment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
