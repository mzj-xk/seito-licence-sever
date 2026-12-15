-- 三层模型：Chain → Client（服務主體）→ Shop（門店）
-- 旧版 li_client 用 type=Office/Shop + office_code 表达，这里拆成两张表。

-- CreateTable
CREATE TABLE "li_chain" (
    "code" VARCHAR(16) NOT NULL,
    "nameZh" VARCHAR(200) NOT NULL,
    "nameEn" VARCHAR(200),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "li_chain_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "li_client" (
    "clientCode" VARCHAR(32) NOT NULL,
    "chainCode" VARCHAR(16),
    "nameZh" VARCHAR(200) NOT NULL,
    "nameEn" VARCHAR(200),
    "billName" VARCHAR(200),
    "maName" VARCHAR(200),
    "tel" TEXT,
    "fax" VARCHAR(30),
    "email" VARCHAR(100),
    "address" TEXT,
    "region" "Region" NOT NULL DEFAULT 'HK',
    "maActive" BOOLEAN NOT NULL DEFAULT true,
    "warrantyStart" TIMESTAMP(3),
    "warrantyEnd" TIMESTAMP(3),
    "remark" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "li_client_pkey" PRIMARY KEY ("clientCode")
);

-- 用现有门店的 company / chainCode 回填连锁与客户（开发库数据）
INSERT INTO "li_chain" ("code", "nameZh", "updatedAt")
SELECT DISTINCT "chainCode", COALESCE("company", "chainCode"), now()
FROM "li_shop"
WHERE "chainCode" IS NOT NULL
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "li_client" (
    "clientCode", "chainCode", "nameZh", "tel", "fax", "email", "address", "region",
    "maActive", "warrantyStart", "warrantyEnd", "updatedAt"
)
SELECT
    'CL-' || substr(md5(COALESCE("company", "name")), 1, 6),
    MIN("chainCode"),
    COALESCE("company", "name"),
    MIN("tel"),
    MIN("fax"),
    MIN("email"),
    MIN("address"),
    MIN("region"::text)::"Region",
    BOOL_OR("maActive"),
    MIN("warrantyStart"),
    MAX("warrantyEnd"),
    now()
FROM "li_shop"
GROUP BY COALESCE("company", "name");

-- AlterTable：门店主键改名 + 挂客户
ALTER TABLE "li_shop" RENAME COLUMN "clientCode" TO "shopCode";
ALTER TABLE "li_shop" ADD COLUMN "clientCode" VARCHAR(32);

UPDATE "li_shop" s
SET "clientCode" = c."clientCode"
FROM "li_client" c
WHERE c."nameZh" = COALESCE(s."company", s."name");

ALTER TABLE "li_shop" ALTER COLUMN "clientCode" SET NOT NULL;

ALTER TABLE "li_shop"
    DROP COLUMN "company",
    DROP COLUMN "chainCode",
    DROP COLUMN "fax",
    DROP COLUMN "email",
    DROP COLUMN "warrantyStart",
    DROP COLUMN "warrantyEnd";

-- CreateIndex / AddForeignKey
CREATE INDEX "li_client_chainCode_idx" ON "li_client"("chainCode");
ALTER TABLE "li_client" ADD CONSTRAINT "li_client_chainCode_fkey"
    FOREIGN KEY ("chainCode") REFERENCES "li_chain"("code") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "li_shop_clientCode_idx" ON "li_shop"("clientCode");
ALTER TABLE "li_shop" ADD CONSTRAINT "li_shop_clientCode_fkey"
    FOREIGN KEY ("clientCode") REFERENCES "li_client"("clientCode") ON DELETE RESTRICT ON UPDATE CASCADE;
