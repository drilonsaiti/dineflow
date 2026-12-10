ALTER TABLE "OrderItem" ADD COLUMN "reservedStock" INTEGER NOT NULL DEFAULT 0 CHECK ("reservedStock" >= 0);
