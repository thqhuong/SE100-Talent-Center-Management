import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { requireJsonMutation, requireRoles, toNum, writeAudit } from '../../auth/auth.helpers';
import { AuthService } from '../../auth/auth.service';
import { DatabaseService } from '../../database.service';
import { CenterRulesService } from '../shared/center-rules.service';

@Controller()
export class ClassesController {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(CenterRulesService) private readonly rules: CenterRulesService,
  ) {}

  @Get('classes')
  async listClasses(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    const classes = await this.db.courseClass.findMany({
      orderBy: [{ createdAt: 'desc' }, { classCode: 'asc' }],
      include: {
        program: { include: { subject: true } },
        sessions: {
          where: { isPrivateMakeupSession: false },
          orderBy: { startTime: 'asc' },
          take: 1,
          include: {
            room: { select: { id: true, roomCode: true, name: true } },
            assignedTeacher: { select: { id: true, fullName: true } },
          },
        },
        _count: { select: { sessions: true, enrollments: true } },
      },
    });

    const enriched = await Promise.all(
      classes.map(async (c) => {
        const seat = await this.rules.getClassSeatSummary(this.db, c.id);
        const firstSession = c.sessions[0] ?? null;
        return {
          id: c.id,
          classCode: c.classCode,
          name: c.name,
          programId: c.programId,
          programName: c.program.name,
          subjectCode: c.program.subject.code,
          subjectName: c.program.subject.name,
          levelName: c.program.levelName,
          deliveryMode: c.deliveryMode,
          classType: c.classType,
          status: c.status,
          minCapacity: c.minCapacity,
          maxCapacity: c.maxCapacity,
          effectiveCapacity: seat.effectiveCapacity,
          occupiedSeats: seat.regularCount,
          minRemainingSeats: seat.minRemainingSeats,
          limitingNote: seat.limitingNote,
          committedSessionsCount: c.committedSessionsCount,
          scheduledSessionsCount: c._count.sessions,
          committedDurationMinutes: c.committedDurationMinutes,
          committedTuitionFee: actor.role === 'TEACHER' ? null : toNum(c.committedTuitionFee),
          startDate: c.startDate,
          primaryRoom: firstSession?.room ?? null,
          primaryTeacher: firstSession?.assignedTeacher ?? null,
        };
      }),
    );

    return { classes: enriched };
  }

  @Post('classes')
  async createClass(@Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const programId = typeof body.programId === 'string' ? body.programId : '';
    const classCode = typeof body.classCode === 'string' ? body.classCode.trim().toUpperCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const deliveryMode = body.deliveryMode === 'ONLINE' ? 'ONLINE' : 'ONSITE';
    const classType = body.classType === 'ONE_ON_ONE' ? 'ONE_ON_ONE' : 'GROUP';
    const roomId = typeof body.roomId === 'string' && body.roomId ? body.roomId : null;
    const teacherId = typeof body.teacherId === 'string' ? body.teacherId : '';
    const onlineMeetingUrl = typeof body.onlineMeetingUrl === 'string' ? body.onlineMeetingUrl.trim() : '';
    const meetingPlatform = typeof body.meetingPlatform === 'string' ? body.meetingPlatform.trim() : 'GOOGLE_MEET';
    const firstStartRaw = typeof body.firstSessionStart === 'string' ? body.firstSessionStart : '';
    const intervalDays = Math.max(1, Number(body.intervalDays ?? 7));
    const sessionsToGenerate = Math.max(1, Math.min(24, Number(body.sessionsToGenerate ?? 4)));
    const underMinReason = typeof body.underMinReason === 'string' ? body.underMinReason.trim() : '';

    if (!programId || !classCode || !name || !teacherId || !firstStartRaw) {
      throw new BadRequestException('Vui lòng nhập đủ mã lớp, tên lớp, chương trình, giảng viên và thời gian buổi đầu.');
    }
    if (deliveryMode === 'ONSITE' && !roomId) {
      throw new BadRequestException('Lớp học tại trung tâm bắt buộc phải chọn phòng đàn.');
    }
    if (deliveryMode === 'ONLINE' && !onlineMeetingUrl) {
      throw new BadRequestException('Lớp trực tuyến bắt buộc có đường dẫn phòng học Meet/Zoom.');
    }

    const firstStart = new Date(firstStartRaw);
    if (Number.isNaN(firstStart.getTime())) {
      throw new BadRequestException('Thời gian bắt đầu buổi học không hợp lệ.');
    }

    const existingCode = await this.db.courseClass.findUnique({ where: { classCode } });
    if (existingCode) throw new BadRequestException(`Mã lớp ${classCode} đã tồn tại.`);

    const program = await this.db.program.findUnique({
      where: { id: programId },
      include: {
        subject: true,
        topics: { orderBy: { sessionOrder: 'asc' } },
      },
    });
    if (!program) throw new NotFoundException('Không tìm thấy chương trình đào tạo.');
    if (!program.deliveryModes.includes(deliveryMode)) {
      throw new BadRequestException(`Chương trình ${program.name} chưa hỗ trợ hình thức ${deliveryMode}.`);
    }
    if (program.topics.length === 0) {
      throw new BadRequestException('Chương trình chưa có chủ đề giáo trình để sinh lịch.');
    }

    // Check teacher qualification for subject
    const teacher = await this.db.staffUser.findUnique({
      where: { id: teacherId },
      include: { teacherQualifications: true },
    });
    if (!teacher || teacher.role !== 'TEACHER') {
      throw new BadRequestException('Giảng viên được chọn không hợp lệ.');
    }
    const qualified = teacher.teacherQualifications.some((q) => q.subjectId === program.subjectId);
    if (!qualified) {
      throw new BadRequestException(`Giảng viên ${teacher.fullName} chưa được gán chuyên môn bộ môn ${program.subject.name}.`);
    }

    const durationMinutes = Number(body.durationMinutes ?? program.defaultDurationMinutes);
    const defaultMin = classType === 'ONE_ON_ONE' ? 1 : 2;
    const defaultMax = classType === 'ONE_ON_ONE' ? 1 : 5;
    const minCapacity = Math.max(1, Number(body.minCapacity ?? defaultMin));
    const maxCapacity = Math.max(minCapacity, Math.min(defaultMax, Number(body.maxCapacity ?? defaultMax)));
    const committedTuitionFee = Number(
      body.committedTuitionFee ??
        (classType === 'ONE_ON_ONE' ? toNum(program.defaultOneOnOneTuition) : toNum(program.defaultGroupTuition)),
    );

    // Room capacity check if ONSITE
    if (deliveryMode === 'ONSITE' && roomId) {
      const room = await this.db.room.findUnique({ where: { id: roomId }, include: { equipments: true } });
      if (!room || room.maintenanceStatus !== 'READY') {
        throw new BadRequestException('Phòng học đang bảo trì hoặc không tồn tại.');
      }
      const eq = room.equipments.find((e) => e.subjectId === program.subjectId);
      const hasShared = room.equipments.some((e) => !e.isIndividualUnit && e.goodQuantity > 0);
      if (program.subject.requiresIndividualInstrument && (!eq || eq.goodQuantity < minCapacity)) {
        throw new BadRequestException(`Phòng ${room.roomCode} không đủ nhạc cụ tốt cho bộ môn ${program.subject.name}.`);
      }
      if (!program.subject.requiresIndividualInstrument && !hasShared) {
        throw new BadRequestException(`Phòng ${room.roomCode} thiếu thiết bị âm thanh/micro cho Thanh nhạc.`);
      }
    }

    // Build candidate sessions & validate operating hours + buffer conflicts
    const candidateSessions: Array<{ sessionNumber: number; topicId: string; startTime: Date; endTime: Date }> = [];
    for (let i = 0; i < sessionsToGenerate; i++) {
      const startTime = new Date(firstStart.getTime() + i * intervalDays * 24 * 3600_000);
      const endTime = new Date(startTime.getTime() + durationMinutes * 60_000);
      const hourErr = this.rules.validateOperatingHours(startTime, endTime);
      if (hourErr) throw new BadRequestException(`Buổi #${i + 1}: ${hourErr}`);

      const conflict = await this.rules.findRoomOrTeacherConflict(this.db, {
        roomId: deliveryMode === 'ONSITE' ? roomId : null,
        teacherId,
        startTime,
        endTime,
      });
      if (conflict) throw new BadRequestException(`Buổi #${i + 1}: ${conflict}`);

      const topic = program.topics[i % program.topics.length];
      candidateSessions.push({
        sessionNumber: i + 1,
        topicId: topic.id,
        startTime,
        endTime,
      });
    }

    const needsApproval = classType === 'GROUP' && minCapacity < 2;
    const status = needsApproval ? 'PREPARING' : 'ENROLLING';

    const created = await this.db.$transaction(async (tx) => {
      const cls = await tx.courseClass.create({
        data: {
          classCode,
          name,
          programId,
          deliveryMode,
          classType,
          status,
          minCapacity,
          maxCapacity,
          committedSessionsCount: program.defaultSessionsCount,
          committedDurationMinutes: durationMinutes,
          committedTuitionFee,
          startDate: firstStart,
        },
      });

      for (const cs of candidateSessions) {
        await tx.classSession.create({
          data: {
            classId: cls.id,
            sessionNumber: cs.sessionNumber,
            topicId: cs.topicId,
            roomId: deliveryMode === 'ONSITE' ? roomId : null,
            assignedTeacherId: teacherId,
            startTime: cs.startTime,
            endTime: cs.endTime,
            status: 'SCHEDULED',
            onlineMeetingUrl: deliveryMode === 'ONLINE' ? onlineMeetingUrl : null,
            meetingPlatform: deliveryMode === 'ONLINE' ? meetingPlatform : null,
          },
        });
      }

      if (needsApproval) {
        await tx.approvalRequest.create({
          data: {
            approvalType: 'UNDER_MIN_CAPACITY_CLASS',
            referenceId: cls.id,
            requestedById: actor.staffId!,
            reason: underMinReason || `Xin duyệt mở lớp ${classCode} dưới sĩ số tối thiểu (${minCapacity} học viên).`,
            beforeSnapshot: JSON.stringify({ classCode, minCapacity, status: 'PREPARING' }),
            proposedSnapshot: JSON.stringify({ classCode, minCapacity, status: 'ENROLLING' }),
          },
        });
      }

      await writeAudit(tx, actor, 'CREATE_CLASS', 'CourseClass', cls.id, `Mở lớp ${cls.classCode} (${sessionsToGenerate} buổi)`, {
        deliveryMode,
        classType,
        needsApproval,
      });
      return cls;
    });

    return {
      courseClass: created,
      generatedSessions: candidateSessions.length,
      needsApproval,
      message: needsApproval
        ? 'Đã tạo lớp ở trạng thái Chuẩn bị và gửi yêu cầu Quản lý duyệt sĩ số tối thiểu.'
        : `Đã mở lớp ${created.classCode} và sinh ${candidateSessions.length} buổi học hợp lệ.`,
    };
  }

  @Get('schedule/week')
  async weeklySchedule(
    @Req() req: Request,
    @Query('from') fromParam?: string,
    @Query('to') toParam?: string,
    @Query('roomId') roomId?: string,
    @Query('teacherId') teacherId?: string,
  ) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    const now = new Date();
    const defaultFrom = new Date(now.getTime() - 7 * 24 * 3600_000);
    const defaultTo = new Date(now.getTime() + 21 * 24 * 3600_000);
    const from = fromParam ? new Date(fromParam) : defaultFrom;
    const to = toParam ? new Date(toParam) : defaultTo;

    const sessions = await this.db.classSession.findMany({
      where: {
        startTime: { gte: from, lte: to },
        ...(roomId ? { roomId } : {}),
        ...(teacherId ? { assignedTeacherId: teacherId } : {}),
        ...(actor.role === 'TEACHER' ? { assignedTeacherId: actor.staffId! } : {}),
      },
      orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
      include: {
        courseClass: { include: { program: { include: { subject: true } } } },
        topic: true,
        room: true,
        assignedTeacher: { select: { id: true, fullName: true, staffCode: true } },
      },
    });

    const items = await Promise.all(
      sessions.map(async (s) => {
        const seat = await this.rules.getSessionSeatSummary(this.db, s.id);
        return {
          id: s.id,
          classId: s.classId,
          classCode: s.courseClass.classCode,
          className: s.courseClass.name,
          classType: s.courseClass.classType,
          deliveryMode: s.courseClass.deliveryMode,
          subjectCode: s.courseClass.program.subject.code,
          subjectName: s.courseClass.program.subject.name,
          programName: s.courseClass.program.name,
          sessionNumber: s.sessionNumber,
          topicTitle: s.topic.title,
          topicCode: s.topic.topicCode,
          roomId: s.roomId,
          roomCode: s.room?.roomCode ?? null,
          roomName: s.room?.name ?? (s.courseClass.deliveryMode === 'ONLINE' ? 'Lớp trực tuyến' : 'Chưa xếp phòng'),
          teacherId: s.assignedTeacher.id,
          teacherName: s.assignedTeacher.fullName,
          startTime: s.startTime,
          endTime: s.endTime,
          status: s.status,
          isPrivateMakeupSession: s.isPrivateMakeupSession,
          effectiveCapacity: seat.effectiveCapacity,
          occupiedSeats: seat.occupiedSeats,
          remainingSeats: seat.remainingSeats,
          hasEquipmentWarning: !seat.isEquipmentQualified,
        };
      }),
    );

    return { sessions: items };
  }

  @Patch('sessions/:id/adjust')
  async adjustSession(@Param('id') sessionId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const session = await this.db.classSession.findUnique({
      where: { id: sessionId },
      include: { courseClass: { include: { program: { include: { subject: true } } } }, room: true },
    });
    if (!session) throw new NotFoundException('Không tìm thấy buổi học.');
    if (session.status === 'LOCKED' || session.status === 'CANCELLED') {
      throw new BadRequestException('Không thể điều chỉnh buổi học đã chốt hoặc đã hủy.');
    }

    const action = typeof body.action === 'string' ? body.action : 'UPDATE';
    const nextRoomId =
      session.courseClass.deliveryMode === 'ONLINE'
        ? null
        : typeof body.roomId === 'string' && body.roomId
          ? body.roomId
          : session.roomId;
    const nextTeacherId =
      typeof body.teacherId === 'string' && body.teacherId ? body.teacherId : session.assignedTeacherId;
    const nextStart = typeof body.startTime === 'string' ? new Date(body.startTime) : session.startTime;
    const nextEnd = typeof body.endTime === 'string' ? new Date(body.endTime) : session.endTime;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : 'Điều chỉnh vận hành buổi học';

    const hourErr = this.rules.validateOperatingHours(nextStart, nextEnd);
    if (hourErr) throw new BadRequestException(hourErr);

    const conflict = await this.rules.findRoomOrTeacherConflict(this.db, {
      roomId: nextRoomId,
      teacherId: nextTeacherId,
      startTime: nextStart,
      endTime: nextEnd,
      excludeSessionId: action === 'POSTPONE_AND_REPLACE' ? undefined : session.id,
    });
    if (conflict) throw new BadRequestException(conflict);

    const result = await this.db.$transaction(async (tx) => {
      let replacement = null;
      if (action === 'POSTPONE_AND_REPLACE') {
        await tx.classSession.update({
          where: { id: session.id },
          data: { status: 'POSTPONED', roomNote: reason },
        });
        replacement = await tx.classSession.create({
          data: {
            classId: session.classId,
            sessionNumber: session.sessionNumber,
            topicId: session.topicId,
            roomId: nextRoomId,
            assignedTeacherId: nextTeacherId,
            startTime: nextStart,
            endTime: nextEnd,
            status: 'SCHEDULED',
            replacedForSessionId: session.id,
            onlineMeetingUrl: session.onlineMeetingUrl,
            meetingPlatform: session.meetingPlatform,
            roomNote: reason,
          },
        });
      } else {
        replacement = await tx.classSession.update({
          where: { id: session.id },
          data: {
            roomId: nextRoomId,
            assignedTeacherId: nextTeacherId,
            startTime: nextStart,
            endTime: nextEnd,
            roomNote: reason,
          },
        });
      }

      const assigneeId = actor.staffId!;
      await tx.actionTask.create({
        data: {
          taskType: 'SCHEDULE_CHANGE_NOTIFY',
          referenceCode: session.courseClass.classCode,
          title: `Thông báo đổi lịch ${session.courseClass.classCode} (Buổi ${session.sessionNumber})`,
          description: reason,
          assignedStaffId: assigneeId,
          dueAt: nextStart,
        },
      });

      await writeAudit(
        tx,
        actor,
        action === 'POSTPONE_AND_REPLACE' ? 'POSTPONE_REPLACE_SESSION' : 'ADJUST_SESSION',
        'ClassSession',
        replacement.id,
        `Điều chỉnh buổi ${session.sessionNumber} lớp ${session.courseClass.classCode}: ${reason}`,
      );

      return replacement;
    });

    return { session: result, message: 'Đã cập nhật lịch buổi học và tạo nhắc việc thông báo học viên.' };
  }
}
