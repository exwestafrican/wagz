-- CreateEnum
CREATE TYPE "SharedInboxConnectionStatus" AS ENUM ('PENDING_CONNECTION', 'CONNECTED');

-- AlterTable
ALTER TABLE "shared_inbox" ADD COLUMN     "connectedAt" TIMESTAMP(3),
ADD COLUMN     "connectedById" INTEGER,
ADD COLUMN     "connectionStatus" "SharedInboxConnectionStatus" NOT NULL DEFAULT 'PENDING_CONNECTION';

-- AddForeignKey
ALTER TABLE "shared_inbox" ADD CONSTRAINT "shared_inbox_connectedById_fkey" FOREIGN KEY ("connectedById") REFERENCES "teammate"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
