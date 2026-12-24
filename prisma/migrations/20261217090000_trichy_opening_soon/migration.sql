-- Showrooms can be "opening soon": set up ahead, hidden from customers until opened.
ALTER TABLE "Branch" ADD COLUMN "opened" BOOLEAN NOT NULL DEFAULT true;

-- Trichy showroom, opening in 2027. The owner fills in the address and opens it from Showrooms.
INSERT INTO "Branch" ("id", "name", "city", "address", "invoiceCode", "attendanceRadius", "opened", "createdAt")
SELECT 'branch_trichy', 'Trichy', 'Trichy', 'Trichy', 'TRY', 150, false, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "Branch" WHERE lower("name") IN ('trichy', 'tiruchirappalli'))
  AND NOT EXISTS (SELECT 1 FROM "Branch" WHERE "invoiceCode" = 'TRY');
