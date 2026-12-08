-- CreateEnum
CREATE TYPE "LinkStatus" AS ENUM ('pending', 'accepted');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('pending', 'accepted', 'declined', 'cancelled');

-- CreateTable
CREATE TABLE "PersonLink" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "personId" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "inviteeId" UUID,
    "status" "LinkStatus" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PersonLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SettlementRequest" (
    "id" UUID NOT NULL,
    "linkId" UUID NOT NULL,
    "loanId" UUID NOT NULL,
    "fromUserId" UUID NOT NULL,
    "toUserId" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "date" DATE NOT NULL,
    "note" TEXT,
    "status" "SettlementStatus" NOT NULL DEFAULT 'pending',
    "repaymentId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "SettlementRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PersonLink_personId_key" ON "PersonLink"("personId");

-- CreateIndex
CREATE INDEX "PersonLink_email_status_idx" ON "PersonLink"("email", "status");

-- CreateIndex
CREATE INDEX "PersonLink_inviteeId_idx" ON "PersonLink"("inviteeId");

-- CreateIndex
CREATE INDEX "PersonLink_ownerId_idx" ON "PersonLink"("ownerId");

-- CreateIndex
CREATE INDEX "SettlementRequest_toUserId_status_idx" ON "SettlementRequest"("toUserId", "status");

-- CreateIndex
CREATE INDEX "SettlementRequest_fromUserId_status_idx" ON "SettlementRequest"("fromUserId", "status");

-- CreateIndex
CREATE INDEX "SettlementRequest_loanId_idx" ON "SettlementRequest"("loanId");

-- AddForeignKey
ALTER TABLE "PersonLink" ADD CONSTRAINT "PersonLink_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonLink" ADD CONSTRAINT "PersonLink_inviteeId_fkey" FOREIGN KEY ("inviteeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonLink" ADD CONSTRAINT "PersonLink_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SettlementRequest" ADD CONSTRAINT "SettlementRequest_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "PersonLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SettlementRequest" ADD CONSTRAINT "SettlementRequest_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SettlementRequest" ADD CONSTRAINT "SettlementRequest_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SettlementRequest" ADD CONSTRAINT "SettlementRequest_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
