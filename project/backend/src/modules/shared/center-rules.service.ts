import { Inject, Injectable, NotFoundException } from '@nestjs/common';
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

  validateOperatingHours(startTime: Date, endTime: Date): string | null {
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
    if (startMin < 8 * 60 || endMin > 21 * 60) {
      return 'Buổi học phải nằm trọn trong khung giờ hoạt động 08:00–21:00.';
    }
    return null;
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

    if (!session.room || !session.room.isActive || session.room.maintenanceStatus !== 'READY') {
      const occupiedSeats = regularCount + makeupCount;
      return {
        effectiveCapacity: 0,
        occupiedSeats,
        remainingSeats: 0,
        isEquipmentQualified: false,
        isRoomReady: false,
        explanation: session.room
          ? `Phòng ${session.room.roomCode} đang bảo trì hoặc ngưng hoạt động.`
          : 'Buổi học tại trung tâm chưa được gán phòng.',
      };
    }

    const subject = session.courseClass.program.subject;
    const eq = session.room.equipments.find((e) => e.subjectId === subject.id);
    const hasSharedAudio = session.room.equipments.some((e) => !e.isIndividualUnit && e.goodQuantity > 0);

    const summary = this.roomCapacity.calculateSessionAvailability({
      classMaxCapacity: session.courseClass.maxCapacity,
      roomMaxHumanCapacity: session.room.maxHumanCapacity,
      requiresIndividualInstrument: subject.requiresIndividualInstrument,
      goodInstrumentCount: eq?.goodQuantity ?? 0,
      hasWorkingSharedAudioAndMics: subject.requiresIndividualInstrument ? true : Boolean(eq ? eq.goodQuantity > 0 : hasSharedAudio),
      activeRegularEnrollmentsCount: regularCount,
      confirmedMakeupBookingsCount: makeupCount,
      notifiedLeaveCount: session.leaveRequests.length,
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
