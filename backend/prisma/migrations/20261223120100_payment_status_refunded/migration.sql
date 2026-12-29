-- AlterEnum (one value per migration so it also works on PostgreSQL <= 11)
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'REFUNDED';
