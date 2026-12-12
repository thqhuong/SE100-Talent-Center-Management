UPDATE "ActionTask" AS task
SET "referenceCode" = right_record."id"
FROM "MakeupRight" AS right_record
JOIN "Enrollment" AS enrollment ON enrollment."id" = right_record."enrollmentId"
JOIN "Student" AS student ON student."id" = enrollment."studentId"
JOIN "CourseClass" AS class ON class."id" = enrollment."classId"
JOIN "ClassSession" AS session ON session."id" = right_record."originalSessionId"
WHERE task."referenceCode" = 'BU-K12-02'
  AND task."taskType" = 'MAKEUP_EXPIRING_SOON'
  AND task."studentId" = student."id"
  AND student."studentCode" = 'HV-01'
  AND class."classCode" = 'PN-CB1-K12'
  AND session."sessionNumber" = 2;
