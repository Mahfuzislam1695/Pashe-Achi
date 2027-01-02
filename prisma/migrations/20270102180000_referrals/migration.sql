-- Refer & share (owner's request: "১০ জনকে রেফার বা শেয়ার করলে, ২ ডেলিভারি ফ্রি"). Every customer has a code;
-- a friend who signs up with it is a Referral, which counts once their first order is delivered (or what the
-- program in Setting "referral.program" says); every ten make a ReferralReward of two FreeDelivery rows,
-- and an order with a delivery charge takes one.

-- CreateEnum
CREATE TYPE "ReferralStatus" AS ENUM ('PENDING', 'QUALIFIED');

-- CreateEnum
CREATE TYPE "FreeDeliverySource" AS ENUM ('REFERRAL_REWARD', 'WELCOME', 'STAFF');

-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'REFERRAL_SETTINGS_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'REFERRAL_JOINED';
ALTER TYPE "AuditAction" ADD VALUE 'REFERRAL_QUALIFIED';
ALTER TYPE "AuditAction" ADD VALUE 'REFERRAL_REWARDED';
ALTER TYPE "AuditAction" ADD VALUE 'FREE_DELIVERY_GRANTED';
ALTER TYPE "AuditAction" ADD VALUE 'FREE_DELIVERY_REVOKED';

-- AlterEnum
ALTER TYPE "AuditEntity" ADD VALUE 'REFERRAL';

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'REFERRAL';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "deliveryDiscount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "referralCode" TEXT;

-- Every customer there already is gets a code: six of the 32 letters and digits in REFERRAL_ALPHABET
-- (src/shared/referral.ts), tried again on the rare clash.
DO $$
DECLARE
  alphabet CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  customer RECORD;
  code TEXT;
BEGIN
  FOR customer IN SELECT "id" FROM "User" LOOP
    LOOP
      code := '';
      FOR i IN 1..6 LOOP
        code := code || substr(alphabet, 1 + floor(random() * 32)::int, 1);
      END LOOP;
      EXIT WHEN NOT EXISTS (SELECT 1 FROM "User" WHERE "referralCode" = code);
    END LOOP;
    UPDATE "User" SET "referralCode" = code WHERE "id" = customer."id";
  END LOOP;
END $$;

ALTER TABLE "User" ALTER COLUMN "referralCode" SET NOT NULL;

-- CreateTable
CREATE TABLE "Referral" (
    "id" TEXT NOT NULL,
    "referrerId" TEXT NOT NULL,
    "refereeId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" "ReferralStatus" NOT NULL DEFAULT 'PENDING',
    "qualifiedAt" TIMESTAMP(3),
    "qualifyingOrderId" TEXT,
    "rewardId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Referral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferralReward" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "referrals" INTEGER NOT NULL,
    "deliveries" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReferralReward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FreeDelivery" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" "FreeDeliverySource" NOT NULL,
    "rewardId" TEXT,
    "referralId" TEXT,
    "adminId" TEXT,
    "note" TEXT,
    "expiresAt" TIMESTAMP(3),
    "orderId" TEXT,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FreeDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Referral_refereeId_key" ON "Referral"("refereeId");

-- CreateIndex
CREATE UNIQUE INDEX "Referral_qualifyingOrderId_key" ON "Referral"("qualifyingOrderId");

-- CreateIndex
CREATE INDEX "Referral_referrerId_status_createdAt_idx" ON "Referral"("referrerId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Referral_status_createdAt_idx" ON "Referral"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Referral_createdAt_idx" ON "Referral"("createdAt");

-- CreateIndex
CREATE INDEX "Referral_rewardId_idx" ON "Referral"("rewardId");

-- CreateIndex
CREATE INDEX "ReferralReward_userId_createdAt_idx" ON "ReferralReward"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FreeDelivery_orderId_key" ON "FreeDelivery"("orderId");

-- CreateIndex
CREATE INDEX "FreeDelivery_userId_orderId_expiresAt_idx" ON "FreeDelivery"("userId", "orderId", "expiresAt");

-- CreateIndex
CREATE INDEX "FreeDelivery_rewardId_idx" ON "FreeDelivery"("rewardId");

-- CreateIndex
CREATE INDEX "FreeDelivery_referralId_idx" ON "FreeDelivery"("referralId");

-- CreateIndex
CREATE INDEX "FreeDelivery_adminId_idx" ON "FreeDelivery"("adminId");

-- CreateIndex
CREATE UNIQUE INDEX "User_referralCode_key" ON "User"("referralCode");

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_refereeId_fkey" FOREIGN KEY ("refereeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_qualifyingOrderId_fkey" FOREIGN KEY ("qualifyingOrderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_rewardId_fkey" FOREIGN KEY ("rewardId") REFERENCES "ReferralReward"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReferralReward" ADD CONSTRAINT "ReferralReward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FreeDelivery" ADD CONSTRAINT "FreeDelivery_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FreeDelivery" ADD CONSTRAINT "FreeDelivery_rewardId_fkey" FOREIGN KEY ("rewardId") REFERENCES "ReferralReward"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FreeDelivery" ADD CONSTRAINT "FreeDelivery_referralId_fkey" FOREIGN KEY ("referralId") REFERENCES "Referral"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FreeDelivery" ADD CONSTRAINT "FreeDelivery_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FreeDelivery" ADD CONSTRAINT "FreeDelivery_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddCheck
ALTER TABLE "Order" ADD CONSTRAINT "Order_deliveryDiscount_check" CHECK ("deliveryDiscount" >= 0);

-- Nobody refers themselves, and only a counted friend has a date, an order or a reward.
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_self_check" CHECK ("referrerId" <> "refereeId");
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_qualified_check" CHECK (("status" = 'QUALIFIED') = ("qualifiedAt" IS NOT NULL));
ALTER TABLE "Referral" ADD CONSTRAINT "Referral_pending_check" CHECK ("status" = 'QUALIFIED' OR ("qualifyingOrderId" IS NULL AND "rewardId" IS NULL));

ALTER TABLE "ReferralReward" ADD CONSTRAINT "ReferralReward_counts_check" CHECK ("referrals" > 0 AND "deliveries" > 0);

-- A used free delivery has both its order and the time, and the source matches what it links to.
ALTER TABLE "FreeDelivery" ADD CONSTRAINT "FreeDelivery_used_check" CHECK (("orderId" IS NULL) = ("usedAt" IS NULL));
ALTER TABLE "FreeDelivery" ADD CONSTRAINT "FreeDelivery_source_check" CHECK (
  ("source" = 'REFERRAL_REWARD') = ("rewardId" IS NOT NULL)
  AND ("referralId" IS NULL OR "source" = 'WELCOME')
  AND ("adminId" IS NULL OR "source" = 'STAFF')
);
