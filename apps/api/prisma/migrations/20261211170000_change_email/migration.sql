-- Change email (T-061): a link sent to the new address, kept in the existing EmailToken table.
-- Additive only: one enum value and one nullable column.

-- AlterEnum
ALTER TYPE "EmailTokenType" ADD VALUE 'CHANGE_EMAIL';

-- AlterTable
ALTER TABLE "EmailToken" ADD COLUMN "newEmail" TEXT;
