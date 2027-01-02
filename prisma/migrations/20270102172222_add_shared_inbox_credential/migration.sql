-- CreateTable
CREATE TABLE "shared_inbox_credential" (
    "id" SERIAL NOT NULL,
    "sharedInboxId" INTEGER NOT NULL,
    "encryptedRefreshToken" TEXT NOT NULL,
    "encryptionKeyVersion" INTEGER NOT NULL,
    "grantedScopes" TEXT NOT NULL,
    "connectedById" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shared_inbox_credential_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shared_inbox_credential_sharedInboxId_key" ON "shared_inbox_credential"("sharedInboxId");

-- AddForeignKey
ALTER TABLE "shared_inbox_credential" ADD CONSTRAINT "shared_inbox_credential_sharedInboxId_fkey" FOREIGN KEY ("sharedInboxId") REFERENCES "shared_inbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_inbox_credential" ADD CONSTRAINT "shared_inbox_credential_connectedById_fkey" FOREIGN KEY ("connectedById") REFERENCES "teammate"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
