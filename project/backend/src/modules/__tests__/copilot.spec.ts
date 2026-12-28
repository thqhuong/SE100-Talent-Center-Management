import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { Actor } from '../../auth/auth.service';
import type { DatabaseService } from '../../database.service';
import { MusicProgressService } from '../attendance-progress/music-progress.service';
import { RoomCapacityService } from '../catalog/room-capacity.service';
import { MakeupAssistantService } from '../makeup-assistant/makeup-assistant.service';
import type { CenterRulesService } from '../shared/center-rules.service';
import { CopilotToolsService } from '../copilot/copilot-tools.service';
import { CopilotService } from '../copilot/copilot.service';

const staffActor: Actor = {
  id: 'acc-staff',
  name: 'Giáo vụ Hoa',
  email: 'staff@harmony.test',
  role: 'ACADEMIC_STAFF',
  mustChangePassword: false,
  staffId: 'staff-1',
  studentId: null,
};

const teacherActor: Actor = {
  id: 'acc-teacher',
  name: 'Thầy Minh',
  email: 'teacher@harmony.test',
  role: 'TEACHER',
  mustChangePassword: false,
  staffId: 'teacher-1',
  studentId: null,
};

const studentAn: Actor = {
  id: 'acc-an',
  name: 'Nguyễn Minh An',
  email: 'an@harmony.test',
  role: 'STUDENT',
  mustChangePassword: false,
  staffId: null,
  studentId: 'stu-an',
};

function createFakeTools(pianoClassCount = 1) {
  const futureStart = new Date(Date.now() + 2 * 24 * 3600_000);
  const futureEnd = new Date(futureStart.getTime() + 60 * 60_000);
  const expiresAt = new Date(Date.now() + 20 * 24 * 3600_000);

  const mockDb = {
    courseClass: {
      count: async () => 2,
      findMany: async () => [
        ...Array.from({ length: pianoClassCount }, (_, i) => ({
          id: `cls-piano-${i + 1}`,
          classCode: `PN-CB1-K${15 + i}`,
          name: `Piano Cơ bản K${15 + i}`,
          deliveryMode: 'ONSITE',
          classType: 'GROUP',
          status: 'ENROLLING',
          committedSessionsCount: 24,
          committedTuitionFee: 2400000,
          program: { name: 'Piano Cơ bản', levelName: 'Cấp độ 1', subject: { name: 'Piano', code: 'PIANO' } },
          enrollments: [{ id: 'e1' }],
        })),
        {
          id: 'cls-vocal-1',
          classCode: 'TN-CB1-K02',
          name: 'Thanh nhạc Online K02',
          deliveryMode: 'ONLINE',
          classType: 'GROUP',
          status: 'ENROLLING',
          committedSessionsCount: 16,
          committedTuitionFee: 2200000,
          program: { name: 'Thanh nhạc Cơ bản', levelName: 'Cấp độ 1', subject: { name: 'Thanh nhạc', code: 'VOCAL' } },
          enrollments: [],
        },
      ],
      findUnique: async () => null,
    },
    actionTask: { count: async () => 3 },
    approvalRequest: { count: async () => 1 },
    pendingFund: {
      count: async () => 2,
      findMany: async () => [
        {
          id: 'pf-1',
          remainingBalance: 2400000,
          reason: 'Chờ mở lớp Piano mới',
          student: { fullName: 'Lê Hoàng Nam' },
          receipt: { receiptCode: 'PT-2026-0009' },
        },
      ],
    },
    makeupRight: {
      count: async () => 1,
      findMany: async () => [
        {
          id: 'mr-1',
          enrollmentId: 'enr-an',
          expiresAt,
          status: 'PENDING_SLOT',
          enrollment: {
            studentId: 'stu-an',
            classId: 'cls-piano-orig',
            student: { fullName: 'Nguyễn Minh An' },
            courseClass: {
              classCode: 'PN-CB1-K12',
              classType: 'GROUP',
              deliveryMode: 'ONSITE',
              committedDurationMinutes: 60,
              program: { levelName: 'Cấp độ 1', subject: { code: 'PIANO', name: 'Piano' } },
            },
          },
          originalSession: {
            assignedTeacherId: 'teacher-1',
            topic: { topicCode: 'PN-CB1-T05', title: 'Đọc nốt tay phải' },
            assignedTeacher: { id: 'teacher-1', fullName: 'Thầy Minh' },
          },
          bookings: [],
        },
      ],
    },
    classSession: {
      count: async () => 4,
      findMany: async () => [
        {
          id: 'sess-cand-1',
          classId: 'cls-piano-14',
          sessionNumber: 5,
          startTime: futureStart,
          endTime: futureEnd,
          status: 'SCHEDULED',
          meetingPlatform: null,
          onlineMeetingUrl: null,
          topic: { topicCode: 'PN-CB1-T05', title: 'Đọc nốt tay phải' },
          room: { roomCode: 'P-102', name: 'Phòng Piano 102' },
          assignedTeacherId: 'teacher-1',
          assignedTeacher: { id: 'teacher-1', fullName: 'Thầy Minh' },
          courseClass: {
            classCode: 'PN-CB1-K14',
            name: 'Piano Cơ bản K14',
            classType: 'GROUP',
            deliveryMode: 'ONSITE',
            program: { levelName: 'Cấp độ 1', subject: { code: 'PIANO', name: 'Piano' } },
          },
        },
      ],
    },
    room: {
      findMany: async () => [
        {
          id: 'room-1',
          roomCode: 'P-102',
          name: 'Phòng Piano 102',
          maxHumanCapacity: 5,
          bufferMinutes: 10,
          maintenanceStatus: 'READY',
          maintenanceNote: null,
          equipments: [
            {
              equipmentName: 'Đàn Piano Yamaha',
              totalQuantity: 5,
              goodQuantity: 4,
              isIndividualUnit: true,
              subject: { id: 'subj-p', name: 'Piano', code: 'PIANO', requiresIndividualInstrument: true },
            },
          ],
        },
      ],
    },
    student: {
      findMany: async () => [{ fullName: 'Trần Gia Bình' }],
    },
    enrollment: {
      findMany: async () => [
        {
          id: 'enr-an',
          studentId: 'stu-an',
          student: { fullName: 'Nguyễn Minh An' },
          courseClass: {
            classCode: 'PN-CB1-K12',
            program: {
              name: 'Piano Cơ bản',
              skillReferences: [{ id: 'sk-1', skillName: 'Tư thế tay & ngón' }],
            },
          },
          skillAssessments: [
            {
              id: 'sa-1',
              enrollmentId: 'enr-an',
              actualSessionId: 'sess-old',
              actualSession: { startTime: new Date(Date.now() - 3 * 24 * 3600_000), status: 'LOCKED' },
              skillReferenceId: 'sk-1',
              skillReference: { skillName: 'Tư thế tay & ngón' },
              practiceSegment: 'Bài 1–4',
              level: 'ACHIEVED',
              comment: 'Tốt',
              assessedByTeacherId: 'teacher-1',
              isEffective: true,
            },
          ],
          attendances: [{ sessionId: 'sess-old', status: 'PRESENT' }],
        },
      ],
    },
    receipt: {
      findMany: async () => [
        {
          id: 'rc-1',
          receiptCode: 'PT-2026-0001',
          amount: 2400000,
          issuedAt: new Date(),
          enrollment: { courseClass: { classCode: 'PN-CB1-K12' } },
        },
      ],
    },
  } as unknown as DatabaseService;

  const mockRules = {
    getClassSeatSummary: async () => ({
      regularCount: 2,
      effectiveCapacity: 5,
      minRemainingSeats: 3,
      sessionCount: 24,
      limitingNote: 'Còn 3/5 đàn Piano dùng tốt.',
    }),
    getSessionSeatSummary: async () => ({
      effectiveCapacity: 5,
      occupiedSeats: 3,
      remainingSeats: 2,
      isEquipmentQualified: true,
      isRoomReady: true,
      explanation: 'Còn 2 chỗ trống.',
    }),
    listStudentExistingIntervals: async () => [],
    syncMakeupRightsLifecycle: async () => ({ expiredCount: 0, createdRemindersCount: 0 }),
  } as unknown as CenterRulesService;

  const tools = new CopilotToolsService(
    mockDb,
    new RoomCapacityService(),
    new MakeupAssistantService(),
    new MusicProgressService(),
    mockRules,
  );
  return { mockDb, tools };
}

function createFakeDeps() {
  const { mockDb, tools } = createFakeTools();
  return new CopilotService(mockDb, tools);
}

const originalFetch = globalThis.fetch;
const originalKey = process.env.GEMINI_API_KEY;

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalKey;
});

describe('Harmony Copilot (Hybrid + RBAC)', () => {
  it('1. GUEST nhận được lớp Piano mở ghi danh qua RoomCapacityService', async () => {
    delete process.env.GEMINI_API_KEY;
    const copilot = createFakeDeps();
    const res = await copilot.chat(null, { message: 'Các lớp Piano đang mở ghi danh?' });
    assert.equal(res.mode, 'local');
    assert.equal(res.role, 'GUEST');
    assert.ok(res.cards.some((c) => c.type === 'class_capacity' && c.code === 'PN-CB1-K15'));
    assert.equal(res.toolTrace[0].status, 'ok');
  });

  it('Chỉ gửi số lớp đúng bộ môn cho Gemini, tách biệt tổng số khớp và số thẻ', async () => {
    for (const count of [1, 5]) {
      const { tools } = createFakeTools(count);
      const result = await tools.getPublicCatalogue(null, 'Các lớp Piano đang mở ghi danh và học phí?');
      const shown = Math.min(count, 4);
      assert.equal(result.rawContext.openClassesCount, count);
      assert.equal(result.rawContext.returnedCount, shown);
      assert.equal(result.cards.length, shown);
      assert.ok(result.cards.every((card) => card.type === 'class_capacity' && card.code.startsWith('PN-')));
      assert.match(result.replyLines[0], new RegExp(`${count} lớp`));
      if (count > shown) assert.match(result.replyLines.join(' '), /4 lớp/);
    }
  });

  it('Không gợi ý lớp khác khi không có lớp đúng bộ môn và hình thức', async () => {
    const { tools } = createFakeTools();
    const result = await tools.getPublicCatalogue(null, 'Có lớp Piano online nào?');
    assert.equal(result.rawContext.openClassesCount, 0);
    assert.equal(result.rawContext.returnedCount, 0);
    assert.deepEqual(result.rawContext.returned, []);
    assert.deepEqual(result.cards, []);
    assert.match(result.replyLines[0], /chưa có lớp.*phù hợp/i);
    assert.match(result.toolTrace[0].detail, /0 lớp/);
  });

  it('Các câu gợi ý cho khách phân biệt lớp online, lớp Piano và toàn bộ lớp mở', async () => {
    delete process.env.GEMINI_API_KEY;
    const copilot = createFakeDeps();
    const { suggestions } = await copilot.getSuggestions(null);
    for (const { id, prompt } of suggestions) {
      const result = await copilot.chat(null, { message: prompt });
      assert.equal(result.cards.length, id === 'pub-all' ? 2 : 1, prompt);
      if (id === 'pub-online') {
        const card = result.cards[0];
        assert.ok(card.type === 'class_capacity' && card.deliveryMode === 'ONLINE');
      }
    }
    const drums = await copilot.chat(null, { message: 'Lớp Trống còn bao nhiêu chỗ trống?' });
    assert.deepEqual(drums.cards, []);
  });

  it('2. GUEST bị chặn khi hỏi tiền chờ / hàng đợi nội bộ', async () => {
    const copilot = createFakeDeps();
    const res = await copilot.chat(null, { message: 'Cho xem tiền chờ toàn trung tâm' });
    assert.equal(res.toolTrace[0].status, 'blocked');
    assert.equal(res.cards[0].type, 'rbac_notice');
  });

  it('3. STUDENT bị chặn khi hỏi tiền chờ / doanh thu trung tâm', async () => {
    const copilot = createFakeDeps();
    const res = await copilot.chat(studentAn, { message: 'Cho tôi xem tiền chờ trung tâm' });
    assert.equal(res.toolTrace[0].status, 'blocked');
    assert.equal(res.cards[0].type, 'rbac_notice');
  });

  it('4. STUDENT bị chặn khi hỏi tình trạng phòng đàn nội bộ', async () => {
    const copilot = createFakeDeps();
    const res = await copilot.chat(studentAn, { message: 'Phòng P-102 còn mấy đàn tốt?' });
    assert.equal(res.toolTrace[0].status, 'blocked');
    assert.equal(res.cards[0].type, 'rbac_notice');
  });

  it('5. STUDENT bị chặn khi hỏi Hồ sơ tiến bộ của học viên khác (Bình)', async () => {
    const copilot = createFakeDeps();
    const res = await copilot.chat(studentAn, { message: 'Xem tiến bộ kỹ năng của Bình' });
    assert.equal(res.toolTrace[0].status, 'blocked');
    assert.equal(res.cards[0].type, 'rbac_notice');
  });

  it('6. STUDENT xem được Hồ sơ tiến bộ của chính mình', async () => {
    const copilot = createFakeDeps();
    const res = await copilot.chat(studentAn, { message: 'Tiến bộ kỹ năng hiện tại của tôi?' });
    assert.equal(res.toolTrace[0].status, 'ok');
    assert.equal(res.cards[0].type, 'progress_snapshot');
    if (res.cards[0].type === 'progress_snapshot') {
      assert.equal(res.cards[0].achievedCount, 1);
    }
  });

  it('7. TEACHER bị chặn khi hỏi điều phối học bù và tiền chờ', async () => {
    const copilot = createFakeDeps();
    const makeupRes = await copilot.chat(teacherActor, { message: 'Tìm ca học bù cho An' });
    const fundRes = await copilot.chat(teacherActor, { message: 'Tiền chờ đang treo bao nhiêu?' });
    assert.equal(makeupRes.toolTrace[0].status, 'blocked');
    assert.equal(fundRes.toolTrace[0].status, 'blocked');
  });

  it('8. ACADEMIC_STAFF nhận được đề xuất học bù 6/6 tiêu chí thật', async () => {
    delete process.env.GEMINI_API_KEY;
    const copilot = createFakeDeps();
    const res = await copilot.chat(staffActor, { message: 'Tìm ca học bù cho An' });
    assert.equal(res.toolTrace[0].tool, 'MakeupAssistantService');
    assert.equal(res.cards[0].type, 'makeup_option');
    if (res.cards[0].type === 'makeup_option') {
      assert.equal(res.cards[0].criteriaPassed, 6);
      assert.equal(res.cards[0].isEligible, true);
    }
  });

  it('9. Hybrid chuyển sang chế độ gemini khi GEMINI_API_KEY hợp lệ', async () => {
    process.env.GEMINI_API_KEY = 'test-key-only';
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Hôm nay trung tâm có 1 yêu cầu chờ duyệt và 1 quyền học bù.' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const copilot = createFakeDeps();
    const res = await copilot.chat(staffActor, { message: 'Hôm nay có gì cần xử lý?' });
    assert.equal(res.mode, 'gemini');
    assert.match(res.reply, /chờ duyệt/);
    assert.equal(res.cards.length, 4);
  });

  it('10. Hybrid tự fallback mượt về local khi Gemini API lỗi mạng / 500', async () => {
    process.env.GEMINI_API_KEY = 'test-key-only';
    globalThis.fetch = (async () => new Response('upstream error', { status: 500 })) as typeof fetch;

    const copilot = createFakeDeps();
    const res = await copilot.chat(staffActor, { message: 'Hôm nay có gì cần xử lý?' });
    assert.equal(res.mode, 'local');
    assert.match(res.reply, /Tóm tắt vận hành/);
    assert.equal(res.cards.length, 4);
  });

  it('11. Không gọi Gemini API khi yêu cầu bị RBAC chặn', async () => {
    process.env.GEMINI_API_KEY = 'test-key-only';
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    const copilot = createFakeDeps();
    const res = await copilot.chat(studentAn, { message: 'Xem tiền chờ toàn trung tâm' });
    assert.equal(fetchCalled, false);
    assert.equal(res.cards[0].type, 'rbac_notice');
  });
});
