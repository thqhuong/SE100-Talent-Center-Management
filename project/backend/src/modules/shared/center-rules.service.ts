import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, Subject } from '@prisma/client';
import { DbClient, intervalsConflictWithBuffer } from '../../auth/auth.helpers';
import { DatabaseService } from '../../database.service';
import { RoomCapacityService, SessionSeatAvailability } from '../catalog/room-capacity.service';

@Injectable()
export class CenterRulesService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(RoomCapacityService) private readonly roomCapacity: RoomCapacityService,
  ) {}

  async getNumericParam(client: DbClient, paramKey: string, fallback: number): Promise<number> {
    const param = await client.systemParameter.findUnique({ where: { paramKey } });
    if (!param) return fallback;
    const match = param.expectedValue.match(/\d+/);
    return match ? Number(match[0]) : fallback;
  }

  async getOperatingHoursBounds(client: DbClient): Promise<{ startMin: number; endMin: number; label: string }> {
    const fallback = { startMin: 8 * 60, endMin: 21 * 60, label: '08:00–21:00' };
    const param = await client.systemParameter.findUnique({ where: { paramKey: 'CENTER_OPERATING_HOURS' } });
    if (!param) return fallback;
    const match = param.expectedValue.match(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/);
    if (!match) return fallback;
    const startMin = Number(match[1]) * 60 + Number(match[2]);
    const endMin = Number(match[3]) * 60 + Number(match[4]);
    if (!Number.isFinite(startMin) || !Number.isFinite(endMin) || endMin <= startMin) return fallback;
    return { startMin, endMin, label: `${match[1].padStart(2, '0')}:${match[2]}–${match[3].padStart(2, '0')}:${match[4]}` };
  }

  async getCapacityBounds(
    client: DbClient,
    classType: 'GROUP' | 'ONE_ON_ONE',
  ): Promise<{ minCapacity: number; maxCapacity: number }> {
    if (classType === 'ONE_ON_ONE') {
      const [minParam, maxParam] = await Promise.all([
        client.systemParameter.findUnique({ where: { paramKey: 'MIN_CLASS_CAPACITY' } }),
        client.systemParameter.findUnique({ where: { paramKey: 'MAX_CLASS_CAPACITY' } }),
      ]);
      const minMatch = minParam?.expectedValue.match(/1\s*:\s*1\s*:\s*(\d+)/i);
      const maxMatch = maxParam?.expectedValue.match(/1\s*:\s*1\s*:\s*(\d+)/i);
      return {
        minCapacity: minMatch ? Math.max(1, Number(minMatch[1])) : 1,
        maxCapacity: maxMatch ? Math.max(1, Number(maxMatch[1])) : 1,
      };
    }

    const [minParam, maxParam] = await Promise.all([
      client.systemParameter.findUnique({ where: { paramKey: 'MIN_CLASS_CAPACITY' } }),
      client.systemParameter.findUnique({ where: { paramKey: 'MAX_CLASS_CAPACITY' } }),
    ]);
    const minMatch =
      minParam?.expectedValue.match(/nh[óo]m\s*:\s*(\d+)/i) ?? minParam?.expectedValue.match(/(\d+)/);
    const maxMatch =
      maxParam?.expectedValue.match(/nh[óo]m\s*:\s*(\d+)/i) ?? maxParam?.expectedValue.match(/(\d+)/);
    const minCapacity = minMatch ? Math.max(1, Number(minMatch[1])) : 2;
    const maxCapacity = maxMatch ? Math.max(minCapacity, Number(maxMatch[1])) : 5;
    return { minCapacity, maxCapacity };
  }

  validateOperatingHours(
    startTime: Date,
    endTime: Date,
    bounds: { startMin: number; endMin: number; label: string } = { startMin: 8 * 60, endMin: 21 * 60, label: '08:00–21:00' },
  ): string | null {
    if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime()) || endTime <= startTime) {
      return 'Thời gian kết thúc phải sau thời gian bắt đầu.';
    }
    const vnStart = new Date(startTime.getTime() + 7 * 3600_000);
    const vnEnd = new Date(endTime.getTime() + 7 * 3600_000);
    const sameDay =
      vnStart.getUTCFullYear() === vnEnd.getUTCFullYear() &&
      vnStart.getUTCMonth() === vnEnd.getUTCMonth() &&
      vnStart.getUTCDate() === vnEnd.getUTCDate();
    if (!sameDay) {
      return 'Buổi học phải diễn ra trong cùng một ngày (giờ Việt Nam).';
    }
    const startMin = vnStart.getUTCHours() * 60 + vnStart.getUTCMinutes();
    const endMin = vnEnd.getUTCHours() * 60 + vnEnd.getUTCMinutes();
    if (startMin < bounds.startMin || endMin > bounds.endMin) {
      return `Buổi học phải nằm trọn trong khung giờ hoạt động ${bounds.label}.`;
    }
    return null;
  }

  async validateOperatingHoursWithRules(client: DbClient, startTime: Date, endTime: Date): Promise<string | null> {
    const bounds = await this.getOperatingHoursBounds(client);
    return this.validateOperatingHours(startTime, endTime, bounds);
  }

  lockMakeupRight(tx: Prisma.TransactionClient, rightId: string) {
    return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'makeup-right:' + rightId}))`;
  }

  private makeupFollowupWhere(rightId: string, studentId: string, classCode: string, sessionNumber: number): Prisma.ActionTaskWhereInput {
    return {
      taskType: 'MAKEUP_EXPIRING_SOON',
      studentId,
      referenceCode: { in: [rightId, `${classCode}-B${sessionNumber}`] },
      status: { in: ['OPEN', 'IN_PROGRESS'] },
    };
  }

  async ensureMakeupFollowup(rightId: string, staffId: string) {
    return this.db.$transaction(async (tx) => {
      await this.lockMakeupRight(tx, rightId);
      const right = await tx.makeupRight.findUnique({
        where: { id: rightId },
        include: {
          enrollment: { include: { student: true, courseClass: true } },
          originalSession: { select: { sessionNumber: true } },
        },
      });
      if (!right || right.status !== 'PENDING_SLOT' || right.expiresAt <= new Date()) return null;

      const { student, courseClass } = right.enrollment;
      const { sessionNumber } = right.originalSession;
      const where = this.makeupFollowupWhere(right.id, student.id, courseClass.classCode, sessionNumber);
      const existing = await tx.actionTask.findFirst({ where, orderBy: { createdAt: 'asc' } });
      if (existing) return { task: existing, created: false };

      const task = await tx.actionTask.create({
        data: {
          taskType: 'MAKEUP_EXPIRING_SOON',
          studentId: student.id,
          referenceCode: right.id,
          title: `Theo dõi ca học bù · ${student.fullName} (${courseClass.classCode})`,
          description: `Tìm ca phù hợp cho buổi ${sessionNumber} lớp ${courseClass.classCode} trước hạn học bù.`,
          assignedStaffId: staffId,
          dueAt: right.expiresAt,
        },
      });
      return { task, created: true };
    });
  }

  resolveMakeupFollowup(
    tx: Prisma.TransactionClient, rightId: string, studentId: string, classCode: string, sessionNumber: number, result: string,
  ) {
    return tx.actionTask.updateMany({
      where: this.makeupFollowupWhere(rightId, studentId, classCode, sessionNumber),
      data: { status: 'RESOLVED', latestContactResult: result },
    });
  }

  async syncMakeupRightsLifecycle(): Promise<{ expiredCount: number; createdRemindersCount: number }> {
    const now = new Date();
    const expired = await this.db.makeupRight.updateMany({
      where: { status: 'PENDING_SLOT', expiresAt: { lt: now } },
      data: {
        status: 'EXPIRED',
        revocationOrExtensionReason: 'Quá hạn sử dụng quyền học bù theo quy định.',
      },
    });
    const reminderDays = await this.getNumericParam(this.db, 'MAKEUP_EXPIRY_REMINDER_DAYS', 7);
    const horizon = new Date(now.getTime() + reminderDays * 24 * 3600_000);
    const expiring = await this.db.makeupRight.findMany({
      where: { status: 'PENDING_SLOT', expiresAt: { gte: now, lte: horizon } },
      select: { id: true },
    });
    if (!expiring.length) return { expiredCount: expired.count, createdRemindersCount: 0 };

    const assignee =
      (await this.db.staffUser.findFirst({ where: { role: 'ACADEMIC_STAFF', isActive: true }, select: { id: true } })) ??
      (await this.db.staffUser.findFirst({ where: { role: 'MANAGER', isActive: true }, select: { id: true } }));
    let createdRemindersCount = 0;
    if (assignee) {
      for (const right of expiring) {
        const result = await this.ensureMakeupFollowup(right.id, assignee.id);
        if (result?.created) createdRemindersCount += 1;
      }
    }
    return { expiredCount: expired.count, createdRemindersCount };
  }

  async nextSequentialCode(tx: DbClient, prefix: 'GD' | 'PT', year = new Date().getFullYear()): Promise<string> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`code:${prefix}:${year}`}))`;
    const codePrefix = `${prefix}-${year}-`;
    const codes =
      prefix === 'GD'
        ? (
            await tx.enrollment.findMany({
              where: { enrollmentCode: { startsWith: codePrefix } },
              select: { enrollmentCode: true },
            })
          ).map((r) => r.enrollmentCode)
        : (
            await tx.receipt.findMany({
              where: { receiptCode: { startsWith: codePrefix } },
              select: { receiptCode: true },
            })
          ).map((r) => r.receiptCode);

    let maxSeq = 0;
    for (const c of codes) {
      const m = c.match(/-(\d+)$/);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    }
    return `${codePrefix}${String(maxSeq + 1).padStart(4, '0')}`;
  }

  async getSessionSeatSummary(client: DbClient, sessionId: string): Promise<SessionSeatAvailability & { isRoomReady: boolean }> {
    const session = await client.classSession.findUnique({
      where: { id: sessionId },
      include: {
        room: { include: { equipments: true } },
        courseClass: {
          include: {
            program: { include: { subject: true } },
            enrollments: { where: { status: 'ACTIVE' }, select: { id: true } },
          },
        },
        makeupBookings: { where: { status: 'CONFIRMED' }, select: { id: true } },
        leaveRequests: { select: { id: true } },
      },
    });
    if (!session) throw new NotFoundException('Không tìm thấy buổi học.');

    const regularCount = session.courseClass.enrollments.length;
    const makeupCount = session.makeupBookings.length;

    if (session.courseClass.deliveryMode === 'ONLINE') {
      const effectiveCapacity = session.courseClass.maxCapacity;
      const occupiedSeats = regularCount + makeupCount;
      const remainingSeats = Math.max(0, effectiveCapacity - occupiedSeats);
      return {
        effectiveCapacity,
        occupiedSeats,
        remainingSeats,
        isEquipmentQualified: true,
        isRoomReady: true,
        explanation: `Lớp trực tuyến trần ${effectiveCapacity} học viên; đã xếp ${regularCount} chính thức + ${makeupCount} học bù.`,
      };
    }

    return this.getRoomSeatSummary(
      session.room, session.courseClass.program.subject, session.courseClass.maxCapacity, regularCount, makeupCount,
    );
  }

  getRoomSeatSummary(
    room: Prisma.RoomGetPayload<{ include: { equipments: true } }> | null,
    subject: Pick<Subject, 'id' | 'requiresIndividualInstrument'>,
    classMaxCapacity: number,
    regularCount = 0,
    makeupCount = 0,
  ): SessionSeatAvailability & { isRoomReady: boolean } {
    if (!room || !room.isActive || room.maintenanceStatus !== 'READY') {
      return {
        effectiveCapacity: 0,
        occupiedSeats: regularCount + makeupCount,
        remainingSeats: 0,
        isEquipmentQualified: false,
        isRoomReady: false,
        explanation: room
          ? `Phòng ${room.roomCode} đang bảo trì hoặc ngưng hoạt động.`
          : 'Buổi học tại trung tâm chưa được gán phòng.',
      };
    }

    const equipment = room.equipments.find((item) => item.subjectId === subject.id);
    const hasSharedAudio = room.equipments.some((item) => !item.isIndividualUnit && item.goodQuantity > 0);
    const summary = this.roomCapacity.calculateSessionAvailability({
      classMaxCapacity,
      roomMaxHumanCapacity: room.maxHumanCapacity,
      requiresIndividualInstrument: subject.requiresIndividualInstrument,
      goodInstrumentCount: equipment?.goodQuantity ?? 0,
      hasWorkingSharedAudioAndMics: subject.requiresIndividualInstrument || (equipment ? equipment.goodQuantity > 0 : hasSharedAudio),
      activeRegularEnrollmentsCount: regularCount,
      confirmedMakeupBookingsCount: makeupCount,
    });
    return { ...summary, isRoomReady: summary.isEquipmentQualified };
  }

  async getClassSeatSummary(
    client: DbClient,
    classId: string,
  ): Promise<{
    regularCount: number;
    effectiveCapacity: number;
    minRemainingSeats: number;
    sessionCount: number;
    limitingNote: string;
  }> {
    const courseClass = await client.courseClass.findUnique({
      where: { id: classId },
      include: {
        enrollments: { where: { status: 'ACTIVE' }, select: { id: true } },
        sessions: {
          where: { status: 'SCHEDULED', isPrivateMakeupSession: false },
          orderBy: { startTime: 'asc' },
          select: { id: true, sessionNumber: true },
        },
      },
    });
    if (!courseClass) throw new NotFoundException('Không tìm thấy lớp học.');

    const regularCount = courseClass.enrollments.length;
    if (courseClass.sessions.length === 0) {
      const remaining = Math.max(0, courseClass.maxCapacity - regularCount);
      return {
        regularCount,
        effectiveCapacity: courseClass.maxCapacity,
        minRemainingSeats: remaining,
        sessionCount: 0,
        limitingNote: `Lớp chưa sinh buổi học; còn ${remaining}/${courseClass.maxCapacity} chỗ theo trần lớp.`,
      };
    }

    let minRemainingSeats = Number.POSITIVE_INFINITY;
    let minEffectiveCapacity = courseClass.maxCapacity;
    let limitingNote = '';

    for (const s of courseClass.sessions) {
      const seat = await this.getSessionSeatSummary(client, s.id);
      if (seat.remainingSeats < minRemainingSeats) {
        minRemainingSeats = seat.remainingSeats;
        minEffectiveCapacity = seat.effectiveCapacity;
        limitingNote = `Buổi #${s.sessionNumber}: ${seat.explanation}`;
      }
    }

    return {
      regularCount,
      effectiveCapacity: minEffectiveCapacity,
      minRemainingSeats: minRemainingSeats === Number.POSITIVE_INFINITY ? 0 : minRemainingSeats,
      sessionCount: courseClass.sessions.length,
      limitingNote,
    };
  }

  async findRoomOrTeacherConflict(
    client: DbClient,
    params: {
      roomId: string | null;
      teacherId: string;
      startTime: Date;
      endTime: Date;
      excludeSessionId?: string;
      roomBufferMinutes?: number;
      teacherBufferMinutes?: number;
    },
  ): Promise<string | null> {
    const roomBuf = params.roomBufferMinutes ?? (await this.getNumericParam(client, 'ROOM_BUFFER_MINUTES', 10));
    const teacherBuf = params.teacherBufferMinutes ?? (await this.getNumericParam(client, 'TEACHER_BUFFER_MINUTES', 10));
    const maxBufMs = Math.max(roomBuf, teacherBuf, 15) * 60_000;

    const windowStart = new Date(params.startTime.getTime() - maxBufMs);
    const windowEnd = new Date(params.endTime.getTime() + maxBufMs);

    const nearbySessions = await client.classSession.findMany({
      where: {
        id: params.excludeSessionId ? { not: params.excludeSessionId } : undefined,
        status: { in: ['SCHEDULED', 'LOCKED'] },
        startTime: { lt: windowEnd },
        endTime: { gt: windowStart },
        OR: [
          { assignedTeacherId: params.teacherId },
          ...(params.roomId ? [{ roomId: params.roomId }] : []),
        ],
      },
      include: {
        courseClass: { select: { classCode: true } },
        room: { select: { roomCode: true, bufferMinutes: true } },
        assignedTeacher: { select: { fullName: true, transitionBufferMinutes: true } },
      },
    });

    for (const other of nearbySessions) {
      if (params.roomId && other.roomId === params.roomId) {
        const effBuf = Math.max(roomBuf, other.room?.bufferMinutes ?? 0);
        if (intervalsConflictWithBuffer(params.startTime, params.endTime, other.startTime, other.endTime, effBuf)) {
          return `Xung đột phòng ${other.room?.roomCode ?? ''} với lớp ${other.courseClass.classCode} (cần đệm ${effBuf} phút giữa 2 ca).`;
        }
      }
      if (other.assignedTeacherId === params.teacherId) {
        const effBuf = Math.max(teacherBuf, other.assignedTeacher.transitionBufferMinutes);
        if (intervalsConflictWithBuffer(params.startTime, params.endTime, other.startTime, other.endTime, effBuf)) {
          return `Giảng viên ${other.assignedTeacher.fullName} trùng ca hoặc chưa đủ ${effBuf} phút chuyển ca với lớp ${other.courseClass.classCode}.`;
        }
      }
    }
    return null;
  }

  async listStudentExistingIntervals(
    client: DbClient,
    studentId: string,
    fromDate = new Date(),
  ): Promise<Array<{ sessionId: string; startTime: Date; endTime: Date; label: string }>> {
    const sessions = await client.classSession.findMany({
      where: {
        status: 'SCHEDULED',
        endTime: { gte: fromDate },
        OR: [
          {
            isPrivateMakeupSession: false,
            courseClass: {
              status: { in: ['ENROLLING', 'ONGOING'] },
              enrollments: { some: { studentId, status: 'ACTIVE' } },
            },
          },
          {
            makeupBookings: {
              some: {
                status: 'CONFIRMED',
                makeupRight: { enrollment: { studentId, status: { in: ['ACTIVE', 'COMPLETED'] } } },
              },
            },
          },
        ],
      },
      include: { courseClass: { select: { classCode: true } } },
      orderBy: { startTime: 'asc' },
    });
    return sessions.map((s) => ({
      sessionId: s.id,
      startTime: s.startTime,
      endTime: s.endTime,
      label: `${s.courseClass.classCode} · Buổi ${s.sessionNumber}`,
    }));
  }

  async findStudentScheduleConflict(
    client: DbClient,
    studentId: string,
    startTime: Date,
    endTime: Date,
    excludeSessionId?: string,
  ): Promise<string | null> {
    const existing = await this.listStudentExistingIntervals(client, studentId, new Date(startTime.getTime() - 24 * 3600_000));
    const hit = existing.find(
      (item) =>
        item.sessionId !== excludeSessionId &&
        intervalsConflictWithBuffer(startTime, endTime, item.startTime, item.endTime, 0),
    );
    return hit ? `Học viên trùng lịch với ${hit.label}.` : null;
  }
}
