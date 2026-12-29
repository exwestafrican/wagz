-- CreateTable
CREATE TABLE "shared_inbox" (
    "id" SERIAL NOT NULL,
    "workspaceCode" VARCHAR(6) NOT NULL,
    "emailAddress" VARCHAR(255) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "createdByTeammateId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shared_inbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "shared_inbox_createdByTeammateId_idx" ON "shared_inbox"("createdByTeammateId");

-- CreateIndex
CREATE UNIQUE INDEX "shared_inbox_workspaceCode_emailAddress_key" ON "shared_inbox"("workspaceCode", "emailAddress");

-- AddForeignKey
ALTER TABLE "shared_inbox" ADD CONSTRAINT "shared_inbox_workspaceCode_fkey" FOREIGN KEY ("workspaceCode") REFERENCES "workspace"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_inbox" ADD CONSTRAINT "shared_inbox_createdByTeammateId_fkey" FOREIGN KEY ("createdByTeammateId") REFERENCES "teammate"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

