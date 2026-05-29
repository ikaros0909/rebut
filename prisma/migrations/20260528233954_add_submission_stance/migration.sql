-- CreateEnum
CREATE TYPE "Stance" AS ENUM ('FOR', 'AGAINST', 'NEUTRAL');

-- AlterTable
ALTER TABLE "Submission" ADD COLUMN     "stance" "Stance";
