-- CreateTable
CREATE TABLE "shared_inbox_oauth_attempt" (
    "id" SERIAL NOT NULL,
    "sharedInboxId" INTEGER NOT NULL,
    "startedById" INTEGER NOT NULL,
    "stateHash" VARCHAR(64) NOT NULL,
    "encryptedCodeVerifier" TEXT NOT NULL,
    "encryptionKeyVersion" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shared_inbox_oauth_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shared_inbox_oauth_attempt_stateHash_key" ON "shared_inbox_oauth_attempt"("stateHash");

-- CreateIndex
CREATE INDEX "shared_inbox_oauth_attempt_sharedInboxId_idx" ON "shared_inbox_oauth_attempt"("sharedInboxId");

-- AddForeignKey
ALTER TABLE "shared_inbox_oauth_attempt" ADD CONSTRAINT "shared_inbox_oauth_attempt_sharedInboxId_fkey" FOREIGN KEY ("sharedInboxId") REFERENCES "shared_inbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_inbox_oauth_attempt" ADD CONSTRAINT "shared_inbox_oauth_attempt_startedById_fkey" FOREIGN KEY ("startedById") REFERENCES "teammate"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
