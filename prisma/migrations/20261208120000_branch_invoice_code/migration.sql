-- AlterTable
ALTER TABLE "Branch" ADD COLUMN     "invoiceCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Branch_invoiceCode_key" ON "Branch"("invoiceCode");


-- Give each showroom a code from the first three letters of its name (ONG, ARA…); a repeat gets a number added.
UPDATE "Branch" b
SET "invoiceCode" = c.code || CASE WHEN c.rn > 1 THEN c.rn::text ELSE '' END
FROM (
  SELECT id,
         COALESCE(NULLIF(upper(left(regexp_replace(name, '[^A-Za-z]', '', 'g'), 3)), ''), 'SR') AS code,
         row_number() OVER (PARTITION BY upper(left(regexp_replace(name, '[^A-Za-z]', '', 'g'), 3)) ORDER BY "createdAt") AS rn
  FROM "Branch"
) c
WHERE b.id = c.id AND b."invoiceCode" IS NULL;
