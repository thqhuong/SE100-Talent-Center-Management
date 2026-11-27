import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RoomCapacityService } from '../catalog/room-capacity.service';
import { EnrollmentBillingService } from '../enrollment-billing/enrollment-billing.service';
import { MusicProgressService, type SkillAssessmentRecord } from '../attendance-progress/music-progress.service';
import {
  MakeupAssistantService,
  type CandidateMakeupSession,
  type MakeupRightContext,
} from '../makeup-assistant/makeup-assistant.service';

describe('RoomCapacityService (Sức chứa phòng & nhạc cụ)', () => {
  const svc = new RoomCapacityService();

  it('1. Tính min(trần lớp, phòng, đàn tốt) cho bộ môn nhạc cụ cá nhân', () => {
    const res = svc.calculateSessionAvailability({
      classMaxCapacity: 5,
      roomMaxHumanCapacity: 6,
      requiresIndividualInstrument: true,
      goodInstrumentCount: 5,
      hasWorkingSharedAudioAndMics: true,
      activeRegularEnrollmentsCount: 3,
      confirmedMakeupBookingsCount: 1,
    });
    assert.equal(res.effectiveCapacity, 5);
    assert.equal(res.occupiedSeats, 4);
    assert.equal(res.remainingSeats, 1);
    assert.equal(res.isEquipmentQualified, true);
  });

  it('2. Giảm sức chứa hiệu dụng khi đàn bị hỏng bớt', () => {
    const res = svc.calculateSessionAvailability({
      classMaxCapacity: 5,
      roomMaxHumanCapacity: 5,
      requiresIndividualInstrument: true,
      goodInstrumentCount: 3,
      hasWorkingSharedAudioAndMics: true,
      activeRegularEnrollmentsCount: 3,
      confirmedMakeupBookingsCount: 0,
    });
    assert.equal(res.effectiveCapacity, 3);
    assert.equal(res.remainingSeats, 0);
  });

  it('3. Thanh nhạc xét theo sức chứa người, không quy đổi số micro thành sĩ số', () => {
    const res = svc.calculateSessionAvailability({
      classMaxCapacity: 5,
      roomMaxHumanCapacity: 4,
      requiresIndividualInstrument: false,
      goodInstrumentCount: 1,
      hasWorkingSharedAudioAndMics: true,
      activeRegularEnrollmentsCount: 2,
      confirmedMakeupBookingsCount: 1,
    });
    assert.equal(res.effectiveCapacity, 4);
    assert.equal(res.remainingSeats, 1);
    assert.equal(res.isEquipmentQualified, true);
  });

  it('4. Thanh nhạc trả 0 chỗ khi thiếu thiết bị âm thanh dùng chung', () => {
    const res = svc.calculateSessionAvailability({
      classMaxCapacity: 5,
      roomMaxHumanCapacity: 5,
      requiresIndividualInstrument: false,
      goodInstrumentCount: 0,
      hasWorkingSharedAudioAndMics: false,
      activeRegularEnrollmentsCount: 1,
      confirmedMakeupBookingsCount: 0,
    });
    assert.equal(res.effectiveCapacity, 0);
    assert.equal(res.remainingSeats, 0);
    assert.equal(res.isEquipmentQualified, false);
  });

  it('5. Báo nghỉ của học viên chính thức không giải phóng chỗ trống', () => {
    const res = svc.calculateSessionAvailability({
      classMaxCapacity: 5,
      roomMaxHumanCapacity: 5,
      requiresIndividualInstrument: true,
      goodInstrumentCount: 5,
      hasWorkingSharedAudioAndMics: true,
      activeRegularEnrollmentsCount: 4,
      confirmedMakeupBookingsCount: 1,
      notifiedLeaveCount: 2,
    });
    assert.equal(res.occupiedSeats, 5);
    assert.equal(res.remainingSeats, 0);
  });

  it('6. Không trả số chỗ âm khi số lượng vượt sức chứa sau khi hỏng thiết bị', () => {
    const res = svc.calculateSessionAvailability({
      classMaxCapacity: 5,
      roomMaxHumanCapacity: 5,
      requiresIndividualInstrument: true,
      goodInstrumentCount: 2,
      hasWorkingSharedAudioAndMics: true,
      activeRegularEnrollmentsCount: 4,
      confirmedMakeupBookingsCount: 1,
    });
    assert.equal(res.effectiveCapacity, 2);
    assert.equal(res.remainingSeats, 0);
  });
});

describe('EnrollmentBillingService (Ghi danh & Thu học phí nguyên tử)', () => {
  const svc = new EnrollmentBillingService();

  const baseCmd = {
    idempotencyKey: 'idemp-1',
    studentId: 'stu-1',
    classId: 'cls-1',
    payerName: 'Nguyễn Văn An',
    receivedAmount: 2400000,
    paymentMethod: 'BANK_TRANSFER' as const,
    bankReference: 'VCB-20261128-01',
    staffId: 'staff-1',
  };

  it('7. Ghi danh hợp lệ trả ENROLLED_AND_RECEIPT_ISSUED với snapshot 24h / 30 ngày', () => {
    const out = svc.evaluateEnrollmentConfirmation(baseCmd, {
      classStatus: 'ENROLLING',
      committedTuitionFee: 2400000,
      minRemainingSeatsAcrossAll24Sessions: 2,
      hasScheduleConflictForStudent: false,
    });
    assert.equal(out.outcomeType, 'ENROLLED_AND_RECEIPT_ISSUED');
    if (out.outcomeType === 'ENROLLED_AND_RECEIPT_ISSUED') {
      assert.equal(out.appliedMinLeaveNoticeHours, 24);
      assert.equal(out.appliedMakeupExpiryDays, 30);
    }
  });

  it('8. Trùng idempotencyKey trả IDEMPOTENT_REPLAY với mã phiếu cũ', () => {
    const out = svc.evaluateEnrollmentConfirmation(baseCmd, {
      classStatus: 'ENROLLING',
      committedTuitionFee: 2400000,
      minRemainingSeatsAcrossAll24Sessions: 2,
      hasScheduleConflictForStudent: false,
      existingReceiptByIdempotencyKey: { receiptCode: 'PT-2026-0009', enrollmentCode: 'GD-2026-0009' },
    });
    assert.equal(out.outcomeType, 'IDEMPOTENT_REPLAY');
    if (out.outcomeType === 'IDEMPOTENT_REPLAY') {
      assert.equal(out.receiptCode, 'PT-2026-0009');
    }
  });

  it('9. Trùng mã giao dịch ngân hàng trả DUPLICATE_BANK_REFERENCE_REJECTED', () => {
    const out = svc.evaluateEnrollmentConfirmation(baseCmd, {
      classStatus: 'ENROLLING',
      committedTuitionFee: 2400000,
      minRemainingSeatsAcrossAll24Sessions: 2,
      hasScheduleConflictForStudent: false,
      existingReceiptByBankReference: { receiptCode: 'PT-2026-0001' },
    });
    assert.equal(out.outcomeType, 'DUPLICATE_BANK_REFERENCE_REJECTED');
    if (out.outcomeType === 'DUPLICATE_BANK_REFERENCE_REJECTED') {
      assert.equal(out.targetScreen, 'SC-26');
    }
  });

  it('10. Tranh chấp chỗ cuối (0 chỗ trống) chuyển tiền vào PendingFund (SC-25)', () => {
    const out = svc.evaluateEnrollmentConfirmation(baseCmd, {
      classStatus: 'ENROLLING',
      committedTuitionFee: 2400000,
      minRemainingSeatsAcrossAll24Sessions: 0,
      hasScheduleConflictForStudent: false,
    });
    assert.equal(out.outcomeType, 'MOVED_TO_PENDING_FUND');
    if (out.outcomeType === 'MOVED_TO_PENDING_FUND') {
      assert.equal(out.targetScreen, 'SC-25');
    }
  });

  it('11. Lệch số tiền thu trọn khóa chuyển vào PendingFund (SC-14)', () => {
    const out = svc.evaluateEnrollmentConfirmation(
      { ...baseCmd, receivedAmount: 1200000 },
      {
        classStatus: 'ENROLLING',
        committedTuitionFee: 2400000,
        minRemainingSeatsAcrossAll24Sessions: 3,
        hasScheduleConflictForStudent: false,
      },
    );
    assert.equal(out.outcomeType, 'MOVED_TO_PENDING_FUND');
    if (out.outcomeType === 'MOVED_TO_PENDING_FUND') {
      assert.equal(out.targetScreen, 'SC-14');
    }
  });

  it('12. Lớp không ở trạng thái ENROLLING chuyển khoản tiền vào PendingFund', () => {
    const out = svc.evaluateEnrollmentConfirmation(baseCmd, {
      classStatus: 'ONGOING',
      committedTuitionFee: 2400000,
      minRemainingSeatsAcrossAll24Sessions: 3,
      hasScheduleConflictForStudent: false,
    });
    assert.equal(out.outcomeType, 'MOVED_TO_PENDING_FUND');
  });
});

describe('MusicProgressService (Điểm danh & Hồ sơ tiến bộ âm nhạc)', () => {
  const svc = new MusicProgressService();

  it('13. Chặn Giáo vụ sửa đánh giá chuyên môn', () => {
    const check = svc.validateCanAssessStudent({
      actorRole: 'ACADEMIC_STAFF',
      actorTeacherId: 'gv-1',
      assignedSessionTeacherId: 'gv-1',
      attendanceStatus: 'PRESENT',
    });
    assert.equal(check.allowed, false);
  });

  it('14. Chặn Giảng viên không được phân công buổi học', () => {
    const check = svc.validateCanAssessStudent({
      actorRole: 'TEACHER',
      actorTeacherId: 'gv-2',
      assignedSessionTeacherId: 'gv-1',
      attendanceStatus: 'PRESENT',
    });
    assert.equal(check.allowed, false);
  });

  it('15. Chặn lưu đánh giá khi học viên Vắng mặt', () => {
    const check = svc.validateCanAssessStudent({
      actorRole: 'TEACHER',
      actorTeacherId: 'gv-1',
      assignedSessionTeacherId: 'gv-1',
      attendanceStatus: 'ABSENT',
    });
    assert.equal(check.allowed, false);
  });

  it('16. Cho phép Giảng viên được phân công đánh giá học viên Có mặt', () => {
    const check = svc.validateCanAssessStudent({
      actorRole: 'TEACHER',
      actorTeacherId: 'gv-1',
      assignedSessionTeacherId: 'gv-1',
      attendanceStatus: 'PRESENT',
    });
    assert.equal(check.allowed, true);
  });

  it('17. Tổng hợp tiến bộ chọn bản ghi theo NGÀY BUỔI HỌC THỰC TẾ gần nhất (không theo thứ tự mảng)', () => {
    const records: SkillAssessmentRecord[] = [
      {
        assessmentId: 'a-old',
        enrollmentId: 'enr-1',
        actualSessionId: 's-1',
        actualSessionStartTime: new Date('2026-11-01T10:00:00Z'),
        isSessionLocked: true,
        attendanceStatusAtSession: 'PRESENT',
        skillReferenceId: 'sk-1',
        skillName: 'Đọc nốt',
        practiceSegment: 'Bài 1',
        level: 'ACHIEVED',
        comment: 'Cũ nhưng bị đẩy lên đầu mảng',
        assessedByTeacherId: 'gv-1',
        isEffective: true,
      },
      {
        assessmentId: 'a-new',
        enrollmentId: 'enr-1',
        actualSessionId: 's-2',
        actualSessionStartTime: new Date('2026-11-15T10:00:00Z'),
        isSessionLocked: true,
        attendanceStatusAtSession: 'PRESENT',
        skillReferenceId: 'sk-1',
        skillName: 'Đọc nốt',
        practiceSegment: 'Bài 3',
        level: 'PRACTICING',
        comment: 'Đánh giá tại buổi gần nhất',
        assessedByTeacherId: 'gv-1',
        isEffective: true,
      },
    ];
    const summary = svc.summarizeEnrollmentProgress([{ skillReferenceId: 'sk-1', skillName: 'Đọc nốt' }], records);
    assert.equal(summary[0].currentLevel, 'PRACTICING');
    assert.equal(summary[0].currentPracticeSegment, 'Bài 3');
  });

  it('18. Bỏ qua đánh giá chưa chốt, không hiệu lực, vắng mặt hoặc NOT_ASSESSED', () => {
    const records: SkillAssessmentRecord[] = [
      {
        assessmentId: 'a-unlocked',
        enrollmentId: 'enr-1',
        actualSessionId: 's-1',
        actualSessionStartTime: new Date('2026-11-20T10:00:00Z'),
        isSessionLocked: false,
        attendanceStatusAtSession: 'PRESENT',
        skillReferenceId: 'sk-1',
        skillName: 'Giữ nhịp',
        practiceSegment: 'Bài 4',
        level: 'ACHIEVED',
        assessedByTeacherId: 'gv-1',
        isEffective: true,
      },
      {
        assessmentId: 'a-ineffective',
        enrollmentId: 'enr-1',
        actualSessionId: 's-2',
        actualSessionStartTime: new Date('2026-11-21T10:00:00Z'),
        isSessionLocked: true,
        attendanceStatusAtSession: 'PRESENT',
        skillReferenceId: 'sk-1',
        skillName: 'Giữ nhịp',
        practiceSegment: 'Bài 4',
        level: 'ACHIEVED',
        assessedByTeacherId: 'gv-1',
        isEffective: false,
      },
      {
        assessmentId: 'a-absent',
        enrollmentId: 'enr-1',
        actualSessionId: 's-3',
        actualSessionStartTime: new Date('2026-11-22T10:00:00Z'),
        isSessionLocked: true,
        attendanceStatusAtSession: 'ABSENT',
        skillReferenceId: 'sk-1',
        skillName: 'Giữ nhịp',
        practiceSegment: 'Bài 4',
        level: 'ACHIEVED',
        assessedByTeacherId: 'gv-1',
        isEffective: true,
      },
    ];
    const summary = svc.summarizeEnrollmentProgress([{ skillReferenceId: 'sk-1', skillName: 'Giữ nhịp' }], records);
    assert.equal(summary[0].currentLevel, 'NOT_ASSESSED');
    assert.equal(summary[0].history.length, 0);
  });
});

describe('MakeupAssistantService (Trợ lý học bù 6 tiêu chí)', () => {
  const svc = new MakeupAssistantService();

  const baseRight: MakeupRightContext = {
    makeupRightId: 'mr-1',
    enrollmentId: 'enr-1',
    studentId: 'stu-1',
    subjectCode: 'PIANO',
    levelName: 'Cấp độ 1',
    deliveryMode: 'ONSITE',
    originalTopicCode: 'PN-CB1-T05',
    originalClassId: 'cls-orig',
    originalClassType: 'GROUP',
    originalTeacherId: 'gv-1',
    requiredDurationMinutes: 60,
    expiresAt: new Date('2026-12-30T23:59:00Z'),
    studentExistingIntervals: [
      {
        startTime: new Date('2026-12-05T10:00:00Z'),
        endTime: new Date('2026-12-05T11:00:00Z'),
        label: 'GT-CB1-K05 · Buổi 2',
      },
    ],
  };

  const makeCandidate = (overrides: Partial<CandidateMakeupSession> = {}): CandidateMakeupSession => ({
    sessionId: 'sess-cand',
    classId: 'cls-other',
    classCode: 'PN-CB1-K14',
    subjectCode: 'PIANO',
    levelName: 'Cấp độ 1',
    deliveryMode: 'ONSITE',
    topicCode: 'PN-CB1-T05',
    isTopicEquivalenceVerified: true,
    classType: 'GROUP',
    teacherId: 'gv-1',
    startTime: new Date('2026-12-04T08:00:00Z'),
    endTime: new Date('2026-12-04T09:00:00Z'),
    remainingSeats: 2,
    isRoomAndEquipmentQualified: true,
    ...overrides,
  });

  it('19. Đạt đủ 6 tiêu chí và xếp hạng ưu tiên ngày gần nhất -> cùng GV gốc', () => {
    const out = svc.evaluateCandidates(baseRight, [
      makeCandidate({ sessionId: 'later', classCode: 'K15', startTime: new Date('2026-12-06T08:00:00Z'), endTime: new Date('2026-12-06T09:00:00Z') }),
      makeCandidate({ sessionId: 'same-day-diff-gv', classCode: 'K16', teacherId: 'gv-2' }),
      makeCandidate({ sessionId: 'same-day-same-gv', classCode: 'K14', teacherId: 'gv-1' }),
    ]);
    const best = out.find((c) => c.sessionId === 'same-day-same-gv');
    const second = out.find((c) => c.sessionId === 'same-day-diff-gv');
    const third = out.find((c) => c.sessionId === 'later');
    assert.equal(best?.priorityRank, 1);
    assert.equal(second?.priorityRank, 2);
    assert.equal(third?.priorityRank, 3);
  });

  it('20. Loại theo Tiêu chí 1 khi khác bộ môn hoặc cấp độ', () => {
    const [ev] = svc.evaluateCandidates(baseRight, [makeCandidate({ subjectCode: 'VOCAL' })]);
    assert.equal(ev.isEligible, false);
    assert.equal(ev.criteriaResults.c1_subjectAndLevel, false);
  });

  it('21. Loại theo Tiêu chí 2 khi khác chủ đề hoặc chưa xác minh tương đương', () => {
    const [ev] = svc.evaluateCandidates(baseRight, [makeCandidate({ topicCode: 'PN-CB1-T09' })]);
    assert.equal(ev.isEligible, false);
    assert.equal(ev.criteriaResults.c2_equivalentTopic, false);
  });

  it('22. Loại theo Tiêu chí 3 khi khác hình thức học (Online vs Onsite) hoặc lớp 1:1', () => {
    const [evOnline] = svc.evaluateCandidates(baseRight, [makeCandidate({ deliveryMode: 'ONLINE' })]);
    assert.equal(evOnline.isEligible, false);
    assert.equal(evOnline.criteriaResults.c3_matchingClassType, false);

    const [evOneOnOne] = svc.evaluateCandidates(
      { ...baseRight, originalClassType: 'ONE_ON_ONE' },
      [makeCandidate()],
    );
    assert.equal(evOneOnOne.isEligible, false);
    assert.equal(evOneOnOne.criteriaResults.c3_matchingClassType, false);
  });

  it('23. Loại theo Tiêu chí 4 & 5 khi hết chỗ hoặc trùng lịch cá nhân học viên', () => {
    const [evFull] = svc.evaluateCandidates(baseRight, [makeCandidate({ remainingSeats: 0 })]);
    assert.equal(evFull.isEligible, false);
    assert.equal(evFull.criteriaResults.c4_roomAndSeatCapacity, false);

    const [evConflict] = svc.evaluateCandidates(baseRight, [
      makeCandidate({
        startTime: new Date('2026-12-05T10:30:00Z'),
        endTime: new Date('2026-12-05T11:30:00Z'),
      }),
    ]);
    assert.equal(evConflict.isEligible, false);
    assert.equal(evConflict.criteriaResults.c5_noStudentScheduleConflict, false);
  });

  it('24. Loại theo Tiêu chí 6 khi thiếu thời lượng chuẩn hoặc kết thúc sau hạn quyền bù', () => {
    const [evShort] = svc.evaluateCandidates(baseRight, [
      makeCandidate({
        startTime: new Date('2026-12-04T08:00:00Z'),
        endTime: new Date('2026-12-04T08:45:00Z'),
      }),
    ]);
    assert.equal(evShort.isEligible, false);
    assert.equal(evShort.criteriaResults.c6_durationAndWithinExpiry, false);

    const [evExpired] = svc.evaluateCandidates(baseRight, [
      makeCandidate({
        startTime: new Date('2027-01-02T08:00:00Z'),
        endTime: new Date('2027-01-02T09:00:00Z'),
      }),
    ]);
    assert.equal(evExpired.isEligible, false);
    assert.equal(evExpired.criteriaResults.c6_durationAndWithinExpiry, false);
  });
});
