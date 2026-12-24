-- Each staff member's own working hours (in-time and out-time), set by the master admin.
ALTER TABLE "User" ADD COLUMN "workStart" TEXT, ADD COLUMN "workEnd" TEXT;
