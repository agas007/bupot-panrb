-- Strip leading/trailing whitespace and trailing hyphens from existing recipient/vendor names
UPDATE "SPMRecord"
SET "recipient" = NULLIF(TRIM(REGEXP_REPLACE(TRIM("recipient"), '[[:space:]-]+$', '')), '')
WHERE "recipient" IS NOT NULL
  AND ("recipient" ~ '^[[:space:]]+' OR "recipient" ~ '[[:space:]-]+$');

UPDATE "BpuRecipient"
SET "name" = TRIM(REGEXP_REPLACE(TRIM("name"), '[[:space:]-]+$', ''))
WHERE ("name" ~ '^[[:space:]]+' OR "name" ~ '[[:space:]-]+$')
  AND TRIM(REGEXP_REPLACE(TRIM("name"), '[[:space:]-]+$', '')) <> '';

UPDATE "BpuWithholding"
SET "recipientName" = TRIM(REGEXP_REPLACE(TRIM("recipientName"), '[[:space:]-]+$', ''))
WHERE ("recipientName" ~ '^[[:space:]]+' OR "recipientName" ~ '[[:space:]-]+$')
  AND TRIM(REGEXP_REPLACE(TRIM("recipientName"), '[[:space:]-]+$', '')) <> '';
