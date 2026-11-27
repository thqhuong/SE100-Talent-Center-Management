import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RoomCapacityService } from '../catalog/room-capacity.service';
import { EnrollmentBillingService } from '../enrollment-billing/enrollment-billing.service';
import { MusicProgressService, type SkillAssessmentRecord } from '../attendance-progress/music-progress.service';
import { MakeupAssistantService, type CandidateMakeupSession, type MakeupRightContext } from '../makeup-assistant/makeup-assistant.service';

describe('RoomCapacityService', () => {
  const svc = new RoomCapacityService();

  it('1. Tính sức chứa nhạc cụ cá nhân theo min(trần lớp, phòng, đàn tốt)', () => {
    const res = svc.calculateSessionAvailability({
      classMaxCapacity: 5,
      roomMaxHumanCapacity: 6,
      requiresIndividualInstrument: true,
      goodInstrumentCount: 4,
      hasWorkingSharedAudioAndMics: true,
      activeRegularEnrollmentsCount: 2,
      confirmedMakeupBookingsCount: 1,
    });
    assert.equal(res.effectiveCapacity, 4);
    assert.equal(res.occupiedSeats, 3);
    assert.equal(res.remainingSeats, 1);
    assert.equal(res.isEquipmentQualified, true);
  });

  it('2. Giảm đàn tốt làm giảm sức chứa hiệu dụng và báo hết chỗ khi bằng 0', () => {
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

  it('3. Thanh nhạc tính theo sức chứa người, không quy đổi 1 micro thành 1 học viên', () => {
    const res = svc.calculateSessionAvailability({
      classMaxCapacity: 5,
      roomMaxHumanCapacity: 5,
      requiresIndividualInstrument: false,
      goodInstrumentCount: 2, // 2 micro dùng chung vẫn phục vụ 5 học viên Thanh nhạc
      hasWorkingSharedAudioAndMics: true,
      activeRegularEnrollmentsCount: 3,
      confirmedMakeupBookingsCount: 1,
    });
    assert.equal(res.effectiveCapacity, 5);
    assert.equal(res.remainingSeats, 1);
    assert.equal(res.isEquipmentQualified, true);
  });

  it('4. Thanh nhạc thiếu thiết bị âm thanh/micro trả về không đạt điều kiện', () => {
    const res = svc.calculateSessionAvailability({
      classMaxCapacity: 5,
      roomMaxHumanCapacity: 5,
      requiresIndividualInstrument: false,
      goodInstrumentCount: 0,
      hasWorkingSharedAudioAndMics: false,
      activeRegularEnrollmentsCount: 2,
      confirmedMakeupBookingsCount: 0,
    });
    assert.equal(res.effectiveCapacity, 0);
    assert.equal(res.remainingSeats, 0);
    assert.equal(res.isEquipmentQualified, false);
  });

  it('5. Học viên chính thức đã báo nghỉ không làm tăng chỗ trống buổi học', () => {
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

  it('6. Lớp kèm 1:1 bị giới hạn tối đa 1 chỗ dù phòng có nhiều đàn', () => {
    const res = svc.calculateSessionAvailability({
      classMaxCapacity: 1,
      roomMaxHumanCapacity: 5,
      requiresIndividualInstrument: true,
      goodInstrumentCount: 5,
      hasWorkingSharedAudioAndMics: true,
      activeRegularEnrollmentsCount: 0,
      confirmedMakeupBookingsCount: 0,
    });
    assert.equal(res.effectiveCapacity, 1);
    assert.equal(res.remainingSeats, 1);
  });
});

describe('EnrollmentBillingService', () => {
  const svc = new EnrollmentBillingService();
  const baseCmd = {
    idempotencyKey: 'key-001',
    studentId: 'stu-1',
    classId: 'cls-1',
    payerName: 'Nguyễn Văn Bình',
    receivedAmount: 2400000,
    paymentMethod: 'BANK_TRANSFER' as const,
    bankReference: 'VCB-2026-001',
    staffId: 'staff-1',
  };

  it('1. Ghi danh và phát hành phiếu thu khi đủ chỗ, đúng tiền và lớp đang tuyển sinh', () => {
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

  it('2. Gửi lặp cùng Idempotency Key trả về chứng từ gốc (IDEMPOTENT_REPLAY)', () => {
    const out = svc.evaluateEnrollmentConfirmation(baseCmd, {
      classStatus: 'ENROLLING',
      committedTuitionFee: 2400000,
      minRemainingSeatsAcrossAll24Sessions: 1,
      hasScheduleConflictForStudent: false,
      existingReceiptByIdempotencyKey: { receiptCode: 'PT-2026-0010', enrollmentCode: 'GD-2026-0010' },
    });
    assert.equal(out.outcomeType, 'IDEMPOTENT_REPLAY');
    if (out.outcomeType === 'IDEMPOTENT_REPLAY') {
      assert.equal(out.receiptCode, 'PT-2026-0010');
    }
  });

  it('3. Trùng mã giao dịch ngân hàng bị từ chối (DUPLICATE_BANK_REFERENCE_REJECTED)', () => {
    const out = svc.evaluateEnrollmentConfirmation(baseCmd, {
      classStatus: 'ENROLLING',
      committedTuitionFee: 2400000,
      minRemainingSeatsAcrossAll24Sessions: 1,
      hasScheduleConflictForStudent: false,
      existingReceiptByBankReference: { receiptCode: 'PT-2026-0008' },
    });
    assert.equal(out.outcomeType, 'DUPLICATE_BANK_REFERENCE_REJECTED');
  });

  it('4. Tranh chấp chỗ cuối khi hết chỗ chuyển sang Tiền chờ xử lý (SC-25)', () => {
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

  it('5. Số tiền thu lệch học phí trọn khóa chuyển sang Tiền chờ xử lý (SC-14)', () => {
    const out = svc.evaluateEnrollmentConfirmation(
      { ...baseCmd, receivedAmount: 2000000 },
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

  it('6. Lớp đã sang trạng thái ONGOING không cho ghi danh mới và chuyển Tiền chờ', () => {
    const out = svc.evaluateEnrollmentConfirmation(baseCmd, {
      classStatus: 'ONGOING',
      committedTuitionFee: 2400000,
      minRemainingSeatsAcrossAll24Sessions: 2,
      hasScheduleConflictForStudent: false,
    });
    assert.equal(out.outcomeType, 'MOVED_TO_PENDING_FUND');
  });
});

describe('MusicProgressService', () => {
  const svc = new MusicProgressService();

  it('1. Chặn Giáo vụ sửa đánh giá chuyên môn', () => {
    const res = svc.validateCanAssessStudent({
      actorRole: 'ACADEMIC_STAFF',
      actorTeacherId: 'gv-1',
      assignedSessionTeacherId: 'gv-1',
      attendanceStatus: 'PRESENT',
    });
    assert.equal(res.allowed, false);
  });

  it('2. Chặn Giảng viên không được phân công buổi học', () => {
    const res = svc.validateCanAssessStudent({
      actorRole: 'TEACHER',
      actorTeacherId: 'gv-2',
      assignedSessionTeacherId: 'gv-1',
      attendanceStatus: 'PRESENT',
    });
    assert.equal(res.allowed, false);
  });

  it('3. Chặn đánh giá khi học viên Vắng mặt', () => {
    const res = svc.validateCanAssessStudent({
      actorRole: 'TEACHER',
      actorTeacherId: 'gv-1',
      assignedSessionTeacherId: 'gv-1',
      attendanceStatus: 'ABSENT',
    });
    assert.equal(res.allowed, false);
  });

  it('4. Cho phép Giảng viên được phân công đánh giá học viên Có mặt', () => {
    const res = svc.validateCanAssessStudent({
      actorRole: 'TEACHER',
      actorTeacherId: 'gv-1',
      assignedSessionTeacherId: 'gv-1',
      attendanceStatus: 'PRESENT',
    });
    assert.equal(res.allowed, true);
  });

  it('5. Tổng hợp tiến bộ lấy bản ghi có NGÀY BUỔI HỌC THỰC TẾ gần nhất chứ không theo thứ tự mảng', () => {
    const skills = [{ skillReferenceId: 'sk-1', skillName: 'Đọc nốt' }];
    const records: SkillAssessmentRecord[] = [
      {
        assessmentId: 'a-older',
        enrollmentId: 'en-1',
        actualSessionId: 's-1',
        actualSessionStartTime: new Date('2026-11-01T10:00:00Z'),
        isSessionLocked: true,
        attendanceStatusAtSession: 'PRESENT',
        skillReferenceId: 'sk-1',
        skillName: 'Đọc nốt',
        practiceSegment: 'Bài 1',
        level: 'ACHIEVED',
        comment: 'Đã đạt buổi 1',
        assessedByTeacherId: 'gv-1',
        isEffective: true,
      },
      {
        assessmentId: 'a-newer',
        enrollmentId: 'en-1',
        actualSessionId: 's-2',
        actualSessionStartTime: new Date('2026-11-10T10:00:00Z'),
        isSessionLocked: true,
        attendanceStatusAtSession: 'PRESENT',
        skillReferenceId: 'sk-1',
        skillName: 'Đọc nốt',
        practiceSegment: 'Bài 2',
        level: 'PRACTICING',
        comment: 'Đang luyện đoạn mới',
        assessedByTeacherId: 'gv-1',
        isEffective: true,
      },
    ];
    const summary = svc.summarizeEnrollmentProgress(skills, records);
    assert.equal(summary[0].currentLevel, 'PRACTICING');
    assert.equal(summary[0].currentPracticeSegment, 'Bài 2');
    assert.equal(summary[0].history.length, 2);
  });

  it('6. Bỏ qua đánh giá chưa chốt, không hiệu lực (isEffective=false), vắng mặt hoặc NOT_ASSESSED', () => {
    const skills = [{ skillReferenceId: 'sk-1', skillName: 'Giữ nhịp' }];
    const base: Omit<SkillAssessmentRecord, 'assessmentId' | 'isSessionLocked' | 'isEffective' | 'attendanceStatusAtSession' | 'level'> = {
      enrollmentId: 'en-1',
      actualSessionId: 's-1',
      actualSessionStartTime: new Date('2026-11-15T10:00:00Z'),
      skillReferenceId: 'sk-1',
      skillName: 'Giữ nhịp',
      practiceSegment: 'Bài 3',
      assessedByTeacherId: 'gv-1',
    };
    const summary = svc.summarizeEnrollmentProgress(skills, [
      { ...base, assessmentId: '1', isSessionLocked: false, isEffective: true, attendanceStatusAtSession: 'PRESENT', level: 'ACHIEVED' },
      { ...base, assessmentId: '2', isSessionLocked: true, isEffective: false, attendanceStatusAtSession: 'PRESENT', level: 'ACHIEVED' },
      { ...base, assessmentId: '3', isSessionLocked: true, isEffective: true, attendanceStatusAtSession: 'ABSENT', level: 'ACHIEVED' },
      { ...base, assessmentId: '4', isSessionLocked: true, isEffective: true, attendanceStatusAtSession: 'PRESENT', level: 'NOT_ASSESSED' },
    ]);
    assert.equal(summary[0].currentLevel, 'NOT_ASSESSED');
    assert.equal(summary[0].history.length, 0);
  });
});

describe('MakeupAssistantService', () => {
  const svc = new MakeupAssistantService();
  const baseRight: MakeupRightContext = {
    makeupRightId: 'mr-1',
    enrollmentId: 'en-1',
    studentId: 'stu-1',
    subjectCode: 'PIANO',
    levelName: 'Cơ bản 1',
    deliveryMode: 'ONSITE',
    originalTopicCode: 'PN-CB1-T05',
    originalClassId: 'cls-origin',
    originalClassType: 'GROUP',
    originalTeacherId: 'gv-1',
    requiredDurationMinutes: 60,
    expiresAt: new Date('2026-12-20T23:59:59Z'),
    studentExistingIntervals: [
      {
        startTime: new Date('2026-12-05T09:00:00Z'),
        endTime: new Date('2026-12-05T10:00:00Z'),
        label: 'VOC-CB1-K02 · Buổi 3',
      },
    ],
  };

  const makeCandidate = (overrides: Partial<CandidateMakeupSession> = {}): CandidateMakeupSession => ({
    sessionId: 'sess-cand-1',
    classId: 'cls-other',
    classCode: 'PN-CB1-K14',
    subjectCode: 'PIANO',
    levelName: 'Cơ bản 1',
    deliveryMode: 'ONSITE',
    topicCode: 'PN-CB1-T05',
    isTopicEquivalenceVerified: true,
    classType: 'GROUP',
    teacherId: 'gv-1',
    startTime: new Date('2026-12-06T09:00:00Z'),
    endTime: new Date('2026-12-06T10:00:00Z'),
    remainingSeats: 2,
    isRoomAndEquipmentQualified: true,
    ...overrides,
  });

  it('1. Chấp nhận buổi đạt đủ 6 tiêu chí và ưu tiên #1 cho buổi gần nhất & cùng giảng viên', () => {
    const cLater = makeCandidate({ sessionId: 's-later', startTime: new Date('2026-12-08T09:00:00Z'), endTime: new Date('2026-12-08T10:00:00Z') });
    const cSameDayDiffTeacher = makeCandidate({ sessionId: 's-diff-gv', teacherId: 'gv-2' });
    const cSameDaySameTeacher = makeCandidate({ sessionId: 's-best', teacherId: 'gv-1' });

    const out = svc.evaluateCandidates(baseRight, [cLater, cSameDayDiffTeacher, cSameDaySameTeacher]);
    assert.equal(out.every((x) => x.isEligible), true);
    assert.equal(out.find((x) => x.sessionId === 's-best')?.priorityRank, 1);
    assert.equal(out.find((x) => x.sessionId === 's-diff-gv')?.priorityRank, 2);
    assert.equal(out.find((x) => x.sessionId === 's-later')?.priorityRank, 3);
  });

  it('2. Loại khi khác bộ môn hoặc cấp độ (Tiêu chí 1)', () => {
    const [ev] = svc.evaluateCandidates(baseRight, [makeCandidate({ subjectCode: 'GUITAR' })]);
    assert.equal(ev.isEligible, false);
    assert.equal(ev.criteriaResults.c1_subjectAndLevel, false);
  });

  it('3. Loại khi khác chủ đề hoặc chủ đề chưa xác minh tương đương (Tiêu chí 2)', () => {
    const [ev] = svc.evaluateCandidates(baseRight, [makeCandidate({ topicCode: 'PN-CB1-T06' })]);
    assert.equal(ev.isEligible, false);
    assert.equal(ev.criteriaResults.c2_equivalentTopic, false);
  });

  it('4. Loại khi khác hình thức học (Online vs Onsite) hoặc ghép lớp 1:1 (Tiêu chí 3)', () => {
    const [evOnline] = svc.evaluateCandidates(baseRight, [makeCandidate({ deliveryMode: 'ONLINE' })]);
    assert.equal(evOnline.isEligible, false);
    assert.equal(evOnline.criteriaResults.c3_matchingClassType, false);

    const [evOneOnOne] = svc.evaluateCandidates(
      { ...baseRight, originalClassType: 'ONE_ON_ONE' },
      [makeCandidate()],
    );
    assert.equal(evOneOnOne.isEligible, false);
    assert.match(evOneOnOne.explanationReason, /1:1/);
  });

  it('5. Loại khi hết chỗ trống hoặc phòng thiếu nhạc cụ tốt (Tiêu chí 4)', () => {
    const [evFull] = svc.evaluateCandidates(baseRight, [makeCandidate({ remainingSeats: 0 })]);
    assert.equal(evFull.isEligible, false);
    assert.equal(evFull.criteriaResults.c4_roomAndSeatCapacity, false);
  });

  it('6. Loại khi trùng lịch cá nhân học viên hoặc vượt hạn quyền bù (Tiêu chí 5 & 6)', () => {
    const [evConflict] = svc.evaluateCandidates(baseRight, [
      makeCandidate({
        startTime: new Date('2026-12-05T09:30:00Z'),
        endTime: new Date('2026-12-05T10:30:00Z'),
      }),
    ]);
    assert.equal(evConflict.isEligible, false);
    assert.equal(evConflict.criteriaResults.c5_noStudentScheduleConflict, false);

    const [evExpired] = svc.evaluateCandidates(baseRight, [
      makeCandidate({
        startTime: new Date('2026-12-25T09:00:00Z'),
        endTime: new Date('2026-12-25T10:00:00Z'),
      }),
    ]);
    assert.equal(evExpired.isEligible, false);
    assert.equal(evExpired.criteriaResults.c6_durationAndWithinExpiry, false);
  });
});
