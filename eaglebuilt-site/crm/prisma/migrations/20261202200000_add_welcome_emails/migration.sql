-- CreateTable
CREATE TABLE "WelcomeEmail" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "leadId" TEXT,
    "variant" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WelcomeEmail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WelcomeEmail_email_key" ON "WelcomeEmail"("email");
