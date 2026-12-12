UPDATE "ActionTask" AS task
SET "status" = 'RESOLVED',
    "latestContactResult" = COALESCE(
      NULLIF(task."latestContactResult", ''),
      CASE WHEN fund."status" = 'REFUNDED' THEN 'Khoản tiền đã được ghi nhận hoàn trả.'
           ELSE 'Khoản tiền đã được phân bổ hết.' END
    )
FROM "PendingFund" AS fund
JOIN "Receipt" AS receipt ON receipt."id" = fund."receiptId"
WHERE task."taskType" = 'PENDING_FUND_FOLLOWUP'
  AND task."status" IN ('OPEN', 'IN_PROGRESS')
  AND task."referenceCode" = receipt."receiptCode"
  AND task."studentId" = fund."studentId"
  AND fund."remainingBalance" = 0
  AND fund."status" IN ('ALLOCATED', 'REFUNDED');
