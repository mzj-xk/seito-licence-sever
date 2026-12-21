-- 补齐旧版 li_item / li_client_hardware 的设备字段
CREATE TYPE "DeviceStatus" AS ENUM ('IN_USE', 'IDLE', 'UNDER_REPAIR', 'WRITTEN_OFF', 'ON_LOAN');

ALTER TABLE "li_device" RENAME COLUMN "installedAt" TO "startUseDate";

ALTER TABLE "li_device"
    ADD COLUMN "status" "DeviceStatus" NOT NULL DEFAULT 'IN_USE',
    ADD COLUMN "currentWarrantyScope" "WarrantyScope",
    ADD COLUMN "currentWarrantyStart" TIMESTAMP(3),
    ADD COLUMN "currentWarrantyEnd" TIMESTAMP(3),
    ADD COLUMN "locationAdditional" VARCHAR(100),
    ADD COLUMN "deliveredAt" TIMESTAMP(3);
