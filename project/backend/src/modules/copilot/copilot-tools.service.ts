import { Inject, Injectable } from '@nestjs/common';
import { toNum, vnDayBounds } from '../../auth/auth.helpers';
import type { Actor } from '../../auth/auth.service';
import { DatabaseService } from '../../database.service';
import { MusicProgressService, type SkillLevel } from '../attendance-progress/music-progress.service';
import { RoomCapacityService } from '../catalog/room-capacity.service';
import { MakeupAssistantService } from '../makeup-assistant/makeup-assistant.service';
import { CenterRulesService } from '../shared/center-rules.service';
import type { CopilotCard, CopilotRole, ToolExecutionResult } from './copilot.types';

export function normalizeTextVi(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export function roleLabelVi(role: CopilotRole): string {
  switch (role) {
    case 'MANAGER':
      return 'Quản lý';
    case 'ACADEMIC_STAFF':
      return 'Giáo vụ';
    case 'TEACHER':
      return 'Giảng viên';
    case 'STUDENT':
      return 'Học viên';
    default:
      return 'Khách tham quan';
  }
}

function formatMoney(vnd: number): string {
  return `${Math.round(vnd).toLocaleString('vi-VN')} ₫`;
}

function formatVnDateTime(d: Date): string {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
}

function levelLabelVi(level: SkillLevel): string {
  if (level === 'ACHIEVED') return 'Đạt';
  if (level === 'PRACTICING') return 'Đang luyện';
  return 'Chưa đánh giá';
}

function emptyResult(): ToolExecutionResult {
  return { replyLines: [], cards: [], toolTrace: [], followUps: [], rawContext: {} };
}

@Injectable()
export class CopilotToolsService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(RoomCapacityService) private readonly roomCapacity: RoomCapacityService,
    @Inject(MakeupAssistantService) private readonly makeupAssistant: MakeupAssistantService,
    @Inject(MusicProgressService) private readonly musicProgress: MusicProgressService,
    @Inject(CenterRulesService) private readonly rules: CenterRulesService,
  ) {}

  buildRbacRefusal(role: CopilotRole, title: string, message: string, allowedRoleHint: string): ToolExecutionResult {
    return {
      replyLines: ['Yêu cầu này nằm ngoài phạm vi phân quyền của tài khoản hiện tại.'],
      cards: [
        {
          type: 'rbac_notice',
          title,
          message,
          allowedRoleHint,
          actionLabel: role === 'GUEST' ? 'Đăng nhập để sử dụng' : 'Về trang Tổng quan',
          actionPath: role === 'GUEST' ? '/dang-nhap' : '/app/overview',
        },
      ],
      toolTrace: [
        {
          tool: 'RBACGuard',
          label: 'Kiểm tra phân quyền RBAC',
          detail: `Vai trò ${roleLabelVi(role)} bị từ chối truy cập dữ liệu ngoài phạm vi.`,
          status: 'blocked',
        },
      ],
      followUps:
        role === 'STUDENT'
          ? ['Lịch học sắp tới của tôi', 'Link học online buổi tới ở đâu?', 'Tiến bộ kỹ năng của tôi']
          : role === 'GUEST'
            ? ['Các lớp Piano đang mở', 'Lớp học online hiện có', 'Học phí khóa cơ bản']
            : [],
      rawContext: { blocked: true, role, title },
    };
  }

  async getPublicCatalogue(actor: Actor | null, query = ''): Promise<ToolExecutionResult> {
    const norm = normalizeTextVi(query);
    const filterOnline = norm.includes('online') || norm.includes('truc tuyen') || norm.includes('meet') || norm.includes('zoom');
    const filterOnsite = norm.includes('onsite') || norm.includes('truc tiep') || /\b(tai|o) trung tam\b/.test(norm);
    const subjectHints = ['piano', 'guitar', 'thanh nhac', 'vocal', 'trong', 'drum', 'violin', 'organ'];
    // "Chỗ trống" asks for available seats, not drum classes.
    const subjectQuery = norm.replace(/\bcho trong\b/g, '');
    const matchedSubject = subjectHints.find((s) => subjectQuery.includes(s));

    const classes = await this.db.courseClass.findMany({
      where: { status: 'ENROLLING' },
      orderBy: [{ startDate: 'asc' }, { classCode: 'asc' }],
      select: {
        id: true,
        classCode: true,
        name: true,
        deliveryMode: true,
        classType: true,
        committedTuitionFee: true,
        committedSessionsCount: true,
        program: { select: { name: true, levelName: true, subject: { select: { name: true, code: true } } } },
      },
    });

    const filtered = classes.filter((c) => {
      if (filterOnline && c.deliveryMode !== 'ONLINE') return false;
      if (filterOnsite && c.deliveryMode !== 'ONSITE') return false;
      if (matchedSubject) {
        const hay = normalizeTextVi(`${c.program.subject.name} ${c.program.subject.code} ${c.program.name} ${c.name}`);
        const mapped = matchedSubject === 'vocal' ? 'thanh nhac' : matchedSubject === 'drum' ? 'trong' : matchedSubject;
        if (!hay.includes(mapped)) return false;
      }
      return true;
    });

    const list = filtered.slice(0, 4);
    const cards: Extract<CopilotCard, { type: 'class_capacity' }>[] = [];
    const lines: string[] = [];

    for (const c of list) {
      const seat = await this.rules.getClassSeatSummary(this.db, c.id);
      const tuition = toNum(c.committedTuitionFee);
      cards.push({
        type: 'class_capacity',
        id: c.id,
        code: c.classCode,
        title: c.name,
        subtitle: `${c.program.subject.name} · ${c.program.levelName} · ${c.classType === 'ONE_ON_ONE' ? 'Kèm 1:1' : 'Nhóm nhỏ'}`,
        deliveryMode: c.deliveryMode,
        statusLabel: seat.minRemainingSeats > 0 ? `Còn ${seat.minRemainingSeats} chỗ` : 'Đủ chỗ',
        tone: seat.minRemainingSeats > 0 ? 'mint' : 'peach',
        occupiedSeats: seat.regularCount,
        maxCapacity: seat.effectiveCapacity,
        metrics: [
          { label: 'Học phí', value: formatMoney(tuition) },
          { label: 'Số buổi', value: `${c.committedSessionsCount} buổi` },
          { label: 'Hình thức', value: c.deliveryMode === 'ONLINE' ? 'Online' : 'Tại trung tâm' },
        ],
        explanation: seat.limitingNote || `Còn ${seat.minRemainingSeats}/${seat.effectiveCapacity} chỗ trống.`,
        actionLabel: actor ? 'Xem chi tiết lớp →' : 'Đăng nhập / Liên hệ ghi danh →',
        actionPath: actor ? `/app/classes/${c.id}` : '/dang-nhap',
      });
    }

    if (filtered.length === 0) {
      lines.push('Hiện chưa có lớp đang mở ghi danh phù hợp với yêu cầu của bạn.');
    } else {
      lines.push(`Hiện có **${filtered.length} lớp đang mở ghi danh** phù hợp với yêu cầu của bạn.`);
      if (filtered.length > cards.length) lines.push(`Đang hiển thị ${cards.length} lớp khai giảng sớm nhất.`);
    }

    return {
      replyLines: lines,
      cards,
      toolTrace: [
        {
          tool: 'RoomCapacityService',
          label: 'Tra cứu lớp mở & sức chứa thực tế',
          detail: `Tìm thấy ${filtered.length} lớp phù hợp, hiển thị ${cards.length} lớp.`,
          status: 'ok',
        },
      ],
      followUps: actor
        ? ['Phòng đàn nào còn trống?', 'Tình hình công việc hôm nay']
        : ['Lớp học online hiện có', 'Học phí khóa Piano là bao nhiêu?', 'Đăng nhập tài khoản học viên'],
      rawContext: {
        openClassesCount: filtered.length,
        returnedCount: cards.length,
        returned: cards.map((c) => ({
          code: c.code, title: c.title, occupied: c.occupiedSeats, max: c.maxCapacity, metrics: c.metrics,
        })),
      },
    };
  }

  async getOperationalBriefing(actor: Actor | null): Promise<ToolExecutionResult> {
    if (!actor || !['MANAGER', 'ACADEMIC_STAFF'].includes(actor.role)) {
      return this.buildRbacRefusal(
        actor?.role ?? 'GUEST',
        'Không có quyền xem bảng điều hành nội bộ',
        'Số liệu công việc, phê duyệt và tiền chờ toàn trung tâm chỉ dành cho Quản lý và Giáo vụ.',
        'Quản lý · Giáo vụ',
      );
    }

    const { startOfDay, endOfDay, dateLabel } = vnDayBounds(new Date());
    const [openTasks, pendingApprovals, pendingFunds, pendingMakeups, todaySessions] = await Promise.all([
      this.db.actionTask.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      this.db.approvalRequest.count({ where: { status: 'PENDING' } }),
      this.db.pendingFund.findMany({ where: { status: 'PENDING' }, select: { remainingBalance: true } }),
      this.db.makeupRight.count({ where: { status: 'PENDING_SLOT' } }),
      this.db.classSession.count({
        where: { status: { in: ['SCHEDULED', 'LOCKED'] }, startTime: { gte: startOfDay, lt: endOfDay } },
      }),
    ]);
    const fundTotal = pendingFunds.reduce((sum, f) => sum + toNum(f.remainingBalance), 0);

    const cards: CopilotCard[] = [
      {
        type: 'queue_summary',
        id: 'approvals',
        title: 'Yêu cầu chờ phê duyệt',
        value: `${pendingApprovals} mục`,
        subtitle: actor.role === 'MANAGER' ? 'Cần Quản lý xét duyệt' : 'Đang chờ Quản lý duyệt',
        tone: pendingApprovals > 0 ? 'peach' : 'mint',
        actionLabel: 'Mở hàng đợi →',
        actionPath: '/app/tasks?tab=approvals',
      },
      {
        type: 'queue_summary',
        id: 'makeup',
        title: 'Quyền học bù chờ xếp lịch',
        value: `${pendingMakeups} lượt`,
        subtitle: 'Chạy Trợ lý học bù 6 tiêu chí',
        tone: pendingMakeups > 0 ? 'brand' : 'mint',
        actionLabel: 'Mở Trợ lý học bù →',
        actionPath: '/app/makeup',
      },
      {
        type: 'queue_summary',
        id: 'pending-funds',
        title: 'Tiền chờ xử lý',
        value: `${pendingFunds.length} khoản · ${formatMoney(fundTotal)}`,
        subtitle: 'Cần phân bổ sang lớp phù hợp hoặc hoàn phí',
        tone: pendingFunds.length > 0 ? 'cream' : 'mint',
        actionLabel: 'Xem tiền chờ →',
        actionPath: '/app/pending-funds',
      },
      {
        type: 'queue_summary',
        id: 'today-sessions',
        title: `Buổi học hôm nay (${dateLabel})`,
        value: `${todaySessions} buổi`,
        subtitle: `${openTasks} đầu việc vận hành đang mở`,
        tone: 'brand',
        actionLabel: 'Mở Lịch trung tâm →',
        actionPath: '/app/master-calendar',
      },
    ];

    return {
      replyLines: [
        `Tóm tắt vận hành **${dateLabel}**:`,
        `- **${pendingApprovals}** yêu cầu chờ phê duyệt, **${pendingMakeups}** quyền học bù chờ xếp lịch.`,
        `- **${pendingFunds.length}** khoản tiền chờ (${formatMoney(fundTotal)}) và **${todaySessions}** buổi học diễn ra hôm nay.`,
      ],
      cards,
      toolTrace: [
        {
          tool: 'OperationalDashboard',
          label: 'Tổng hợp hàng đợi điều hành',
          detail: `${pendingApprovals} duyệt · ${pendingMakeups} học bù · ${pendingFunds.length} tiền chờ · ${todaySessions} buổi hôm nay.`,
          status: 'ok',
        },
      ],
      followUps: ['Tìm ca học bù cho học viên', 'Kiểm tra sức chứa phòng đàn', 'Xem chi tiết tiền chờ'],
      rawContext: { dateLabel, openTasks, pendingApprovals, pendingFundsCount: pendingFunds.length, fundTotal, pendingMakeups, todaySessions },
    };
  }

  async inspectRoomsAndCapacity(actor: Actor | null, query = ''): Promise<ToolExecutionResult> {
    if (!actor || !['MANAGER', 'ACADEMIC_STAFF', 'TEACHER'].includes(actor.role)) {
      return this.buildRbacRefusal(
        actor?.role ?? 'GUEST',
        'Không có quyền xem tình trạng phòng & thiết bị nội bộ',
        'Thông tin tình trạng bảo trì phòng đàn và số lượng nhạc cụ tốt chỉ dành cho Quản lý, Giáo vụ và Giảng viên.',
        'Quản lý · Giáo vụ · Giảng viên',
      );
    }

    const norm = normalizeTextVi(query);
    const rooms = await this.db.room.findMany({
      where: { isActive: true },
      orderBy: { roomCode: 'asc' },
      include: {
        equipments: { include: { subject: { select: { id: true, name: true, code: true, requiresIndividualInstrument: true } } } },
      },
    });

    const specific = rooms.filter((r) => norm.includes(normalizeTextVi(r.roomCode)) || norm.includes(normalizeTextVi(r.name)));
    const targetRooms = (specific.length > 0 ? specific : rooms).slice(0, 5);

    const cards: CopilotCard[] = targetRooms.map((room) => {
      const mainEq = room.equipments[0];
      const isReady = room.maintenanceStatus === 'READY';
      const summary = mainEq
        ? this.roomCapacity.calculateSessionAvailability({
            classMaxCapacity: room.maxHumanCapacity,
            roomMaxHumanCapacity: room.maxHumanCapacity,
            requiresIndividualInstrument: mainEq.subject.requiresIndividualInstrument,
            goodInstrumentCount: mainEq.goodQuantity,
            hasWorkingSharedAudioAndMics: mainEq.goodQuantity > 0,
            activeRegularEnrollmentsCount: 0,
            confirmedMakeupBookingsCount: 0,
          })
        : null;

      return {
        type: 'class_capacity',
        id: room.id,
        code: room.roomCode,
        title: room.name,
        subtitle: mainEq ? `${mainEq.subject.name} · ${mainEq.equipmentName}` : 'Phòng học đa năng',
        deliveryMode: 'ONSITE',
        statusLabel: isReady ? 'Sẵn sàng' : 'Đang bảo trì',
        tone: isReady ? 'mint' : 'coral',
        occupiedSeats: mainEq ? mainEq.goodQuantity : room.maxHumanCapacity,
        maxCapacity: mainEq ? mainEq.totalQuantity : room.maxHumanCapacity,
        metrics: [
          { label: 'Sức chứa người', value: `${room.maxHumanCapacity} người` },
          {
            label: 'Thiết bị tốt',
            value: mainEq ? `${mainEq.goodQuantity}/${mainEq.totalQuantity}` : 'Đủ chuẩn',
          },
          { label: 'Đệm chuyển ca', value: `${room.bufferMinutes} phút` },
        ],
        explanation: !isReady
          ? room.maintenanceNote || `Phòng ${room.roomCode} đang bảo trì.`
          : summary
            ? summary.explanation
            : `Phòng ${room.roomCode} sẵn sàng sử dụng.`,
        actionLabel: 'Xem phòng đàn →',
        actionPath: `/app/rooms/${room.id}`,
      };
    });

    const readyCount = rooms.filter((r) => r.maintenanceStatus === 'READY').length;
    return {
      replyLines: [
        `Hệ thống hiện có **${readyCount}/${rooms.length} phòng sẵn sàng** (sức chứa hiệu dụng tính bằng \`RoomCapacityService\`, Thanh nhạc không quy đổi số micro thành sĩ số).`,
      ],
      cards,
      toolTrace: [
        {
          tool: 'RoomCapacityService',
          label: 'Kiểm tra sức chứa phòng & nhạc cụ',
          detail: `Đã quét ${rooms.length} phòng hoạt động, hiển thị ${cards.length} phòng.`,
          status: 'ok',
        },
      ],
      followUps: ['Các lớp đang mở ghi danh', 'Tóm tắt công việc cần xử lý hôm nay'],
      rawContext: { totalRooms: rooms.length, readyCount, rooms: cards },
    };
  }

  async queryMakeupOptions(actor: Actor | null, query = ''): Promise<ToolExecutionResult> {
    if (!actor) {
      return this.buildRbacRefusal(
        'GUEST',
        'Vui lòng đăng nhập để xem quyền học bù',
        'Tính năng Trợ lý học bù chỉ khả dụng cho tài khoản Giáo vụ, Quản lý và Học viên đã đăng nhập.',
        'Quản lý · Giáo vụ · Học viên',
      );
    }

    if (actor.role === 'TEACHER') {
      return this.buildRbacRefusal(
        'TEACHER',
        'Giảng viên không điều phối xếp lịch học bù',
        'Việc lọc và xác nhận ca học bù 6 tiêu chí do Giáo vụ và Quản lý phụ trách.',
        'Quản lý · Giáo vụ',
      );
    }

    if (actor.role === 'STUDENT') {
      const ownRights = await this.db.makeupRight.findMany({
        where: { enrollment: { studentId: actor.studentId! } },
        orderBy: { createdAt: 'desc' },
        take: 4,
        include: {
          enrollment: { include: { student: true, courseClass: { include: { program: { include: { subject: true } } } } } },
          originalSession: { include: { topic: true } },
          bookings: {
            where: { status: { in: ['CONFIRMED', 'ATTENDED'] } },
            include: { targetSession: { include: { courseClass: true, room: true } } },
          },
        },
      });
      if (ownRights.length === 0) {
        return {
          replyLines: ['Hiện bạn chưa có quyền học bù nào trên hệ thống.'],
          cards: [],
          toolTrace: [
            {
              tool: 'MakeupAssistantService',
              label: 'Tra cứu quyền học bù cá nhân',
              detail: 'Không có quyền học bù nào gắn với hồ sơ của bạn.',
              status: 'ok',
            },
          ],
          followUps: ['Lịch học sắp tới của tôi', 'Tiến bộ kỹ năng của tôi'],
          rawContext: { ownRightsCount: 0 },
        };
      }
      const cards: CopilotCard[] = ownRights.map((r) => {
        const booking = r.bookings[0];
        return {
          type: 'makeup_option',
          id: r.id,
          studentName: r.enrollment.student.fullName,
          originalLabel: `${r.enrollment.courseClass.classCode} · ${r.originalSession.topic.title}`,
          candidateLabel: booking
            ? `Đã xếp: ${booking.targetSession.courseClass.classCode}`
            : r.status === 'PENDING_SLOT'
              ? 'Chờ Giáo vụ xếp lịch bù'
              : r.status === 'EXPIRED'
                ? 'Đã hết hạn'
                : r.status,
          scheduleText: booking
            ? formatVnDateTime(booking.targetSession.startTime)
            : `Hạn dùng: ${formatVnDateTime(r.expiresAt)}`,
          roomOrMode: booking
            ? booking.targetSession.room?.name ?? 'Trực tuyến (Meet/Zoom)'
            : r.enrollment.courseClass.deliveryMode === 'ONLINE'
              ? 'Trực tuyến'
              : 'Tại trung tâm',
          criteriaPassed: booking ? 6 : 0,
          criteriaTotal: 6,
          isEligible: Boolean(booking) || r.status === 'PENDING_SLOT',
          summary: booking ? 'Đã xác nhận lịch học bù.' : 'Liên hệ Giáo vụ để chọn buổi bù phù hợp.',
          failedReasons: [],
          tone: booking ? 'mint' : r.status === 'PENDING_SLOT' ? 'brand' : 'cream',
          actionLabel: 'Xem học bù & biên nhận →',
          actionPath: '/app/my-billing',
        };
      });
      return {
        replyLines: [`Bạn hiện có **${ownRights.length} quyền học bù** (chỉ hiển thị hồ sơ của riêng bạn):`],
        cards,
        toolTrace: [
          {
            tool: 'MakeupAssistantService',
            label: 'Tra cứu quyền học bù cá nhân',
            detail: `Tìm thấy ${ownRights.length} bản ghi thuộc tài khoản hiện tại.`,
            status: 'ok',
          },
        ],
        followUps: ['Lịch học sắp tới của tôi', 'Link học online buổi tới ở đâu?'],
        rawContext: { ownRightsCount: ownRights.length },
      };
    }

    await this.rules.syncMakeupRightsLifecycle();
    const pendingRights = await this.db.makeupRight.findMany({
      where: { status: 'PENDING_SLOT' },
      orderBy: { expiresAt: 'asc' },
      include: {
        enrollment: { include: { student: true, courseClass: { include: { program: { include: { subject: true } } } } } },
        originalSession: { include: { topic: true, assignedTeacher: true } },
      },
      take: 10,
    });

    if (pendingRights.length === 0) {
      return {
        replyLines: ['Hiện không có quyền học bù nào ở trạng thái **Chờ xếp lịch**.'],
        cards: [],
        toolTrace: [
          {
            tool: 'MakeupAssistantService',
            label: 'Quét quyền học bù chờ xử lý',
            detail: '0 quyền PENDING_SLOT.',
            status: 'ok',
          },
        ],
        followUps: ['Tóm tắt công việc hôm nay', 'Kiểm tra sức chứa phòng đàn'],
        rawContext: { pendingRights: 0 },
      };
    }

    const norm = normalizeTextVi(query);
    const matched = pendingRights.find((r) => {
      const parts = normalizeTextVi(r.enrollment.student.fullName).split(' ');
      const lastToken = parts[parts.length - 1];
      return norm.includes(normalizeTextVi(r.enrollment.student.fullName)) || (lastToken.length >= 2 && new RegExp(`\\b${lastToken}\\b`).test(norm));
    });
    const targetRight = matched ?? pendingRights[0];
    const now = new Date();
    const [existingIntervals, futureSessions] = await Promise.all([
      this.rules.listStudentExistingIntervals(this.db, targetRight.enrollment.studentId, now),
      this.db.classSession.findMany({
        where: { status: 'SCHEDULED', isPrivateMakeupSession: false, startTime: { gt: now } },
        orderBy: { startTime: 'asc' },
        include: {
          topic: true,
          room: true,
          assignedTeacher: { select: { id: true, fullName: true } },
          courseClass: { include: { program: { include: { subject: true } } } },
        },
      }),
    ]);

    const seatMap = new Map<string, Awaited<ReturnType<CenterRulesService['getSessionSeatSummary']>>>();
    for (const fs of futureSessions) {
      seatMap.set(fs.id, await this.rules.getSessionSeatSummary(this.db, fs.id));
    }

    const evaluations = this.makeupAssistant.evaluateCandidates(
      {
        makeupRightId: targetRight.id,
        enrollmentId: targetRight.enrollmentId,
        studentId: targetRight.enrollment.studentId,
        subjectCode: targetRight.enrollment.courseClass.program.subject.code,
        levelName: targetRight.enrollment.courseClass.program.levelName,
        deliveryMode: targetRight.enrollment.courseClass.deliveryMode,
        originalTopicCode: targetRight.originalSession.topic.topicCode,
        originalClassId: targetRight.enrollment.classId,
        originalClassType: targetRight.enrollment.courseClass.classType,
        originalTeacherId: targetRight.originalSession.assignedTeacherId,
        requiredDurationMinutes: targetRight.enrollment.courseClass.committedDurationMinutes,
        expiresAt: targetRight.expiresAt,
        studentExistingIntervals: existingIntervals,
      },
      futureSessions.map((fs) => {
        const seat = seatMap.get(fs.id)!;
        return {
          sessionId: fs.id,
          classId: fs.classId,
          classCode: fs.courseClass.classCode,
          subjectCode: fs.courseClass.program.subject.code,
          levelName: fs.courseClass.program.levelName,
          deliveryMode: fs.courseClass.deliveryMode,
          topicCode: fs.topic.topicCode,
          isTopicEquivalenceVerified: true,
          classType: fs.courseClass.classType,
          teacherId: fs.assignedTeacherId,
          startTime: fs.startTime,
          endTime: fs.endTime,
          remainingSeats: seat.remainingSeats,
          isRoomAndEquipmentQualified: seat.isRoomReady,
        };
      }),
    );

    const eligible = evaluations.filter((e) => e.isEligible).sort((a, b) => (a.priorityRank ?? 99) - (b.priorityRank ?? 99));
    const rejectedSameTopic = evaluations.filter((e) => !e.isEligible && e.criteriaResults.c2_equivalentTopic);
    const chosen = [...eligible.slice(0, 3), ...rejectedSameTopic.slice(0, Math.max(0, 3 - eligible.length))];

    const cards: CopilotCard[] = chosen.map((ev) => {
      const fs = futureSessions.find((x) => x.id === ev.sessionId)!;
      const passedCount = Object.values(ev.criteriaResults).filter(Boolean).length;
      return {
        type: 'makeup_option',
        id: ev.sessionId,
        studentName: targetRight.enrollment.student.fullName,
        originalLabel: `${targetRight.enrollment.courseClass.classCode} · ${targetRight.originalSession.topic.topicCode}`,
        candidateLabel: `${fs.courseClass.classCode} · Buổi #${fs.sessionNumber} (${fs.topic.topicCode})`,
        scheduleText: formatVnDateTime(fs.startTime),
        roomOrMode: fs.room ? `${fs.room.roomCode} · ${fs.room.name}` : 'Lớp trực tuyến (Meet/Zoom)',
        criteriaPassed: passedCount,
        criteriaTotal: 6,
        isEligible: ev.isEligible,
        summary: ev.isEligible
          ? `Ưu tiên #${ev.priorityRank ?? 1} · Đạt đủ 6/6 tiêu chí.`
          : `Loại do chưa đạt ${6 - passedCount}/6 tiêu chí.`,
        failedReasons: !ev.isEligible && ev.explanationReason ? [ev.explanationReason] : [],
        tone: ev.isEligible ? 'mint' : 'peach',
        actionLabel: 'Mở Trợ lý học bù →',
        actionPath: '/app/makeup',
      };
    });

    return {
      replyLines: [
        `Đã chạy **Trợ lý học bù (6 tiêu chí)** cho **${targetRight.enrollment.student.fullName}** (${targetRight.enrollment.courseClass.classCode} · ${targetRight.originalSession.topic.title}, hạn ${formatVnDateTime(targetRight.expiresAt)}):`,
        eligible.length > 0
          ? `- Tìm thấy **${eligible.length} ca đạt đủ 6/6 tiêu chí** trong ${futureSessions.length} buổi sắp tới.`
          : `- Hiện chưa có ca nhóm đạt đủ 6/6 tiêu chí (bên dưới là các ca cùng chủ đề kèm lý do loại; Giáo vụ có thể xếp buổi bù riêng 1:1).`,
      ],
      cards,
      toolTrace: [
        {
          tool: 'MakeupAssistantService',
          label: 'Lọc Trợ lý học bù (6 tiêu chí)',
          detail: `Quét ${futureSessions.length} buổi sắp tới → ${eligible.length} đạt / ${rejectedSameTopic.length} cùng chủ đề bị loại.`,
          status: 'ok',
        },
      ],
      followUps: ['Kiểm tra sức chứa phòng đàn', 'Tóm tắt công việc hôm nay', 'Tiền chờ đang treo bao nhiêu?'],
      rawContext: {
        studentName: targetRight.enrollment.student.fullName,
        totalPendingRights: pendingRights.length,
        eligibleCount: eligible.length,
        cards,
      },
    };
  }

  async getStudentProgress(actor: Actor | null, query = ''): Promise<ToolExecutionResult> {
    if (!actor) {
      return this.buildRbacRefusal(
        'GUEST',
        'Vui lòng đăng nhập để xem Hồ sơ tiến bộ',
        'Hồ sơ tiến bộ âm nhạc là dữ liệu cá nhân nội bộ.',
        'Học viên (của riêng mình) · Giảng viên · Giáo vụ · Quản lý',
      );
    }

    const norm = normalizeTextVi(query);
    if (actor.role === 'STUDENT') {
      const otherStudents = await this.db.student.findMany({
        where: { id: { not: actor.studentId! } },
        select: { fullName: true },
      });
      const askingOther = otherStudents.some((s) => {
        const full = normalizeTextVi(s.fullName);
        const parts = full.split(' ');
        const last = parts[parts.length - 1];
        return norm.includes(full) || (last.length >= 3 && new RegExp(`\\b${last}\\b`).test(norm));
      });
      if (askingOther) {
        return this.buildRbacRefusal(
          'STUDENT',
          'Không thể xem hồ sơ học viên khác',
          'Vì quyền riêng tư, tài khoản Học viên chỉ được tra cứu Hồ sơ tiến bộ của chính mình.',
          'Chỉ chủ tài khoản học viên',
        );
      }
    }

    const whereClause =
      actor.role === 'STUDENT'
        ? { studentId: actor.studentId! }
        : actor.role === 'TEACHER'
          ? { courseClass: { sessions: { some: { assignedTeacherId: actor.staffId! } } } }
          : {};

    const enrollments = await this.db.enrollment.findMany({
      where: whereClause,
      orderBy: { enrolledAt: 'desc' },
      include: {
        student: true,
        courseClass: {
          include: {
            program: {
              include: {
                subject: true,
                skillReferences: { where: { isActive: true }, orderBy: { displayOrder: 'asc' } },
              },
            },
          },
        },
        skillAssessments: {
          include: {
            actualSession: { select: { startTime: true, status: true } },
            skillReference: { select: { skillName: true } },
          },
        },
        attendances: true,
      },
      take: 15,
    });

    const filtered =
      actor.role === 'STUDENT'
        ? enrollments
        : enrollments.filter((e) => {
            const parts = normalizeTextVi(e.student.fullName).split(' ');
            const last = parts[parts.length - 1];
            return norm.includes(normalizeTextVi(e.student.fullName)) || (last.length >= 2 && new RegExp(`\\b${last}\\b`).test(norm));
          });

    const chosen = (filtered.length > 0 ? filtered : enrollments).slice(0, 3);
    if (chosen.length === 0) {
      return {
        replyLines: ['Hiện chưa có hồ sơ ghi danh nào trong phạm vi quyền của bạn.'],
        cards: [],
        toolTrace: [{ tool: 'MusicProgressService', label: 'Tra cứu Hồ sơ tiến bộ', detail: '0 ghi danh phù hợp.', status: 'ok' }],
        followUps: actor.role === 'STUDENT' ? ['Lịch học sắp tới của tôi'] : ['Lịch dạy sắp tới của tôi'],
        rawContext: { enrollmentsCount: 0 },
      };
    }

    const cards: CopilotCard[] = chosen.map((e) => {
      const attMap = new Map(e.attendances.map((a) => [a.sessionId, a.status]));
      const summary = this.musicProgress.summarizeEnrollmentProgress(
        e.courseClass.program.skillReferences.map((s) => ({ skillReferenceId: s.id, skillName: s.skillName })),
        e.skillAssessments.map((sa) => ({
          assessmentId: sa.id,
          enrollmentId: sa.enrollmentId,
          actualSessionId: sa.actualSessionId,
          actualSessionStartTime: sa.actualSession.startTime,
          isSessionLocked: sa.actualSession.status === 'LOCKED',
          attendanceStatusAtSession: (attMap.get(sa.actualSessionId) ?? 'PRESENT') as 'PRESENT' | 'ABSENT',
          skillReferenceId: sa.skillReferenceId,
          skillName: sa.skillReference.skillName,
          practiceSegment: sa.practiceSegment,
          level: sa.level as SkillLevel,
          comment: sa.comment ?? undefined,
          assessedByTeacherId: sa.assessedByTeacherId,
          isEffective: sa.isEffective,
        })),
      );

      return {
        type: 'progress_snapshot',
        id: e.id,
        studentName: e.student.fullName,
        classLabel: `${e.courseClass.classCode} · ${e.courseClass.program.name}`,
        achievedCount: summary.filter((s) => s.currentLevel === 'ACHIEVED').length,
        practicingCount: summary.filter((s) => s.currentLevel === 'PRACTICING').length,
        notAssessedCount: summary.filter((s) => s.currentLevel === 'NOT_ASSESSED').length,
        skills: summary.slice(0, 6).map((s) => ({
          skillName: s.skillName,
          level: s.currentLevel,
          levelLabel: levelLabelVi(s.currentLevel),
        })),
        actionLabel: actor.role === 'STUDENT' ? 'Xem Hồ sơ tiến bộ →' : 'Mở tiến bộ học viên →',
        actionPath: actor.role === 'STUDENT' ? '/app/my-progress' : `/app/students/${e.studentId}`,
      };
    });

    return {
      replyLines: [`Tổng hợp **Hồ sơ tiến bộ âm nhạc** (tính theo đánh giá đã chốt có ngày buổi học thực tế gần nhất):`],
      cards,
      toolTrace: [
        {
          tool: 'MusicProgressService',
          label: 'Tổng hợp Hồ sơ tiến bộ âm nhạc',
          detail: `Phân tích ${cards.length} khóa học trong phạm vi quyền ${roleLabelVi(actor.role)}.`,
          status: 'ok',
        },
      ],
      followUps: actor.role === 'STUDENT' ? ['Lịch học sắp tới của tôi', 'Link học online buổi tới ở đâu?'] : ['Lịch dạy sắp tới của tôi'],
      rawContext: { cards },
    };
  }

  async getScheduleAndOnlineLinks(actor: Actor | null, query = ''): Promise<ToolExecutionResult> {
    if (!actor) {
      return this.buildRbacRefusal(
        'GUEST',
        'Vui lòng đăng nhập để xem lịch học & link online',
        'Đường dẫn lớp học trực tuyến (Meet/Zoom) và lịch cá nhân được bảo vệ theo tài khoản.',
        'Học viên · Giảng viên · Giáo vụ · Quản lý',
      );
    }

    const norm = normalizeTextVi(query);
    if (actor.role === 'STUDENT') {
      const otherStudents = await this.db.student.findMany({
        where: { id: { not: actor.studentId! } },
        select: { fullName: true },
      });
      const askingOther = otherStudents.some((s) => {
        const full = normalizeTextVi(s.fullName);
        const parts = full.split(' ');
        const last = parts[parts.length - 1];
        return norm.includes(full) || (last.length >= 3 && new RegExp(`\\b${last}\\b`).test(norm));
      });
      if (askingOther) {
        return this.buildRbacRefusal(
          'STUDENT',
          'Không thể xem lịch học hoặc link online của học viên khác',
          'Hệ thống chỉ trả về lịch học và đường dẫn Meet/Zoom thuộc các lớp chính thức của chính bạn.',
          'Chỉ chủ tài khoản học viên',
        );
      }
    }

    const now = new Date();
    const whereSession =
      actor.role === 'STUDENT'
        ? {
            status: 'SCHEDULED' as const,
            endTime: { gte: now },
            OR: [
              { isPrivateMakeupSession: false, courseClass: { enrollments: { some: { studentId: actor.studentId!, status: 'ACTIVE' as const } } } },
              { makeupBookings: { some: { status: 'CONFIRMED' as const, makeupRight: { enrollment: { studentId: actor.studentId! } } } } },
            ],
          }
        : actor.role === 'TEACHER'
          ? { status: 'SCHEDULED' as const, endTime: { gte: now }, assignedTeacherId: actor.staffId! }
          : { status: 'SCHEDULED' as const, endTime: { gte: now } };

    const sessions = await this.db.classSession.findMany({
      where: whereSession,
      orderBy: { startTime: 'asc' },
      take: 4,
      include: {
        topic: { select: { title: true, topicCode: true } },
        room: { select: { roomCode: true, name: true } },
        assignedTeacher: { select: { fullName: true } },
        courseClass: { select: { classCode: true, name: true, deliveryMode: true } },
      },
    });

    if (sessions.length === 0) {
      return {
        replyLines: ['Hiện không có buổi học sắp tới trong lịch của bạn.'],
        cards: [],
        toolTrace: [{ tool: 'ScheduleService', label: 'Tra cứu lịch học', detail: '0 buổi sắp tới.', status: 'ok' }],
        followUps: actor.role === 'STUDENT' ? ['Tiến bộ kỹ năng của tôi'] : ['Tóm tắt công việc hôm nay'],
        rawContext: { sessionsCount: 0 },
      };
    }

    const cards: CopilotCard[] = sessions.map((s) => {
      const isOnline = s.courseClass.deliveryMode === 'ONLINE';
      const minutesUntil = (s.startTime.getTime() - now.getTime()) / 60_000;
      const linkAvailable = isOnline && Boolean(s.onlineMeetingUrl) && (actor.role !== 'STUDENT' || minutesUntil <= 30);
      const platformLabel =
        s.meetingPlatform === 'GOOGLE_MEET'
          ? 'Google Meet'
          : s.meetingPlatform === 'ZOOM'
            ? 'Zoom'
            : s.meetingPlatform || 'Meet/Zoom';
      return {
        type: 'schedule_item',
        id: s.id,
        title: `${s.courseClass.name} · Buổi #${s.sessionNumber}`,
        subtitle: `${s.courseClass.classCode} · ${s.topic.title}`,
        timeText: formatVnDateTime(s.startTime),
        location: isOnline ? `${platformLabel} (Trực tuyến)` : s.room ? `${s.room.roomCode} · ${s.room.name}` : 'Phòng trung tâm',
        teacherName: s.assignedTeacher.fullName,
        deliveryMode: s.courseClass.deliveryMode,
        badgeLabel: isOnline ? (linkAvailable ? 'Link đã mở' : 'Mở trước 30 phút') : 'Tại trung tâm',
        tone: isOnline ? (linkAvailable ? 'mint' : 'cream') : 'brand',
        onlineUrl: linkAvailable ? s.onlineMeetingUrl : null,
        onlineLinkStatus: !isOnline ? 'NOT_ONLINE' : linkAvailable ? 'AVAILABLE' : 'LOCKED',
        actionLabel: actor.role === 'STUDENT' ? 'Mở Lịch học →' : actor.role === 'TEACHER' ? 'Mở Lịch dạy →' : 'Mở Lịch trung tâm →',
        actionPath: actor.role === 'STUDENT' ? '/app/my-schedule' : actor.role === 'TEACHER' ? '/app/schedule' : '/app/master-calendar',
      };
    });

    return {
      replyLines: [`Có **${cards.length} buổi học sắp tới** trong phạm vi tài khoản **${roleLabelVi(actor.role)}**:`],
      cards,
      toolTrace: [
        {
          tool: 'ScheduleService',
          label: 'Tra cứu lịch học & bảo vệ link online',
          detail: `Trả về ${cards.length} buổi đã lọc đúng quyền ${roleLabelVi(actor.role)}.`,
          status: 'ok',
        },
      ],
      followUps: actor.role === 'STUDENT' ? ['Tiến bộ kỹ năng của tôi', 'Học bù & biên nhận của tôi'] : ['Tóm tắt công việc hôm nay'],
      rawContext: { sessionsCount: cards.length, deliveryModes: cards.map((c) => (c.type === 'schedule_item' ? c.deliveryMode : null)) },
    };
  }

  async getPendingFundsAndBilling(actor: Actor | null): Promise<ToolExecutionResult> {
    if (!actor) {
      return this.buildRbacRefusal(
        'GUEST',
        'Vui lòng đăng nhập để xem thông tin học phí cá nhân',
        'Số liệu tiền chờ và doanh thu toàn trung tâm là thông tin tài chính nội bộ.',
        'Quản lý · Giáo vụ',
      );
    }

    if (actor.role === 'STUDENT') {
      const receipts = await this.db.receipt.findMany({
        where: { enrollment: { studentId: actor.studentId! } },
        orderBy: { issuedAt: 'desc' },
        take: 3,
        include: { enrollment: { include: { courseClass: true } } },
      });
      return {
        replyLines: [
          `Dưới đây là **${receipts.length} biên nhận học phí gần nhất** của riêng bạn (không bao gồm dữ liệu tiền chờ/doanh thu của trung tâm):`,
        ],
        cards: receipts.map((r) => ({
          type: 'queue_summary',
          id: r.id,
          title: `Phiếu thu ${r.receiptCode}`,
          value: formatMoney(toNum(r.amount)),
          subtitle: `${r.enrollment?.courseClass.classCode ?? ''} · ${formatVnDateTime(r.issuedAt)}`,
          tone: 'mint',
          actionLabel: 'Xem biên nhận →',
          actionPath: '/app/my-billing',
        })),
        toolTrace: [
          {
            tool: 'StudentBilling',
            label: 'Tra cứu biên nhận cá nhân',
            detail: `Chỉ lấy biên nhận thuộc studentId hiện tại (${receipts.length} phiếu).`,
            status: 'ok',
          },
        ],
        followUps: ['Lịch học sắp tới của tôi', 'Tiến bộ kỹ năng của tôi'],
        rawContext: { ownReceipts: receipts.length },
      };
    }

    if (actor.role === 'TEACHER') {
      return this.buildRbacRefusal(
        'TEACHER',
        'Không có quyền xem học phí & tiền chờ trung tâm',
        'Tài chính, phiếu thu và khoản tiền chờ xử lý chỉ dành cho Quản lý và Giáo vụ.',
        'Quản lý · Giáo vụ',
      );
    }

    const funds = await this.db.pendingFund.findMany({
      where: { status: 'PENDING' },
      orderBy: { updatedAt: 'desc' },
      include: { student: true, receipt: true },
      take: 6,
    });
    const total = funds.reduce((s, f) => s + toNum(f.remainingBalance), 0);

    return {
      replyLines:
        funds.length === 0
          ? ['Hiện **không có khoản tiền chờ** nào cần xử lý.']
          : [`Hiện có **${funds.length} khoản tiền chờ** với tổng số dư **${formatMoney(total)}**:`],
      cards: funds.slice(0, 4).map((f) => ({
        type: 'queue_summary',
        id: f.id,
        title: `${f.student.fullName} · ${f.receipt.receiptCode}`,
        value: formatMoney(toNum(f.remainingBalance)),
        subtitle: f.reason,
        tone: 'cream',
        actionLabel: 'Xử lý tiền chờ →',
        actionPath: '/app/pending-funds',
      })),
      toolTrace: [
        {
          tool: 'EnrollmentBillingService',
          label: 'Kiểm tra sổ tiền chờ xử lý',
          detail: `${funds.length} khoản PENDING · Tổng ${formatMoney(total)}.`,
          status: 'ok',
        },
      ],
      followUps: ['Tìm ca học bù cho học viên', 'Tóm tắt công việc hôm nay'],
      rawContext: { count: funds.length, total },
    };
  }

  async inspectRouteContext(actor: Actor | null, currentRoute = ''): Promise<ToolExecutionResult | null> {
    if (!actor || !currentRoute) return null;
    const classMatch = /^\/app\/classes\/([a-zA-Z0-9-]+)$/.exec(currentRoute);
    if (classMatch) {
      const c = await this.db.courseClass.findUnique({
        where: { id: classMatch[1] },
        include: { program: { include: { subject: true } } },
      });
      if (!c) return null;
      const seat = await this.rules.getClassSeatSummary(this.db, c.id);
      return {
        replyLines: [`Tóm tắt nhanh lớp **${c.classCode} — ${c.name}** bạn đang mở:`],
        cards: [
          {
            type: 'class_capacity',
            id: c.id,
            code: c.classCode,
            title: c.name,
            subtitle: `${c.program.subject.name} · ${c.program.levelName}`,
            deliveryMode: c.deliveryMode,
            statusLabel: c.status === 'ENROLLING' ? 'Đang mở ghi danh' : c.status === 'ONGOING' ? 'Đang diễn ra' : c.status,
            tone: 'brand',
            occupiedSeats: seat.regularCount,
            maxCapacity: seat.effectiveCapacity,
            metrics: [
              { label: 'Học phí', value: formatMoney(toNum(c.committedTuitionFee)) },
              { label: 'Buổi còn lại', value: `${seat.sessionCount} buổi` },
              { label: 'Chỗ trống min', value: `${seat.minRemainingSeats}` },
            ],
            explanation: seat.limitingNote,
            actionLabel: 'Ở lại trang lớp',
            actionPath: currentRoute,
          },
        ],
        toolTrace: [{ tool: 'PageContext', label: 'Đọc ngữ cảnh trang lớp học', detail: c.classCode, status: 'ok' }],
        followUps: ['Kiểm tra sức chứa phòng đàn', 'Tìm ca học bù cho học viên'],
        rawContext: { route: currentRoute, classCode: c.classCode, seat },
      };
    }

    const studentMatch = /^\/app\/students\/([a-zA-Z0-9-]+)$/.exec(currentRoute);
    if (studentMatch && ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER'].includes(actor.role)) {
      const st = await this.db.student.findUnique({ where: { id: studentMatch[1] }, select: { fullName: true } });
      if (st) return this.getStudentProgress(actor, st.fullName);
    }

    const roomMatch = /^\/app\/rooms\/([a-zA-Z0-9-]+)$/.exec(currentRoute);
    if (roomMatch && ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER'].includes(actor.role)) {
      const rm = await this.db.room.findUnique({ where: { id: roomMatch[1] }, select: { roomCode: true } });
      if (rm) return this.inspectRoomsAndCapacity(actor, rm.roomCode);
    }

    return null;
  }

  empty(): ToolExecutionResult {
    return emptyResult();
  }
}
