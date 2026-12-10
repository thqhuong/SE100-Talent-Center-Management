import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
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
import { type DbClient, requireJsonMutation, requireRoles, toNum, writeAudit } from '../../auth/auth.helpers';
import { AuthService, requireSameOrigin } from '../../auth/auth.service';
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
          onlineMeetingUrl: actor.role === 'TEACHER' ? null : firstSession?.onlineMeetingUrl ?? null,
          enrollmentsCount: c._count.enrollments,
          canHardDelete: c._count.enrollments === 0,
        };
      }),
    );

    return { classes: enriched };
  }

  @Get('classes/:id')
  async getClassDetail(@Param('id') classId: string, @Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER', 'STUDENT']);

    const cls = await this.db.courseClass.findUnique({
      where: { id: classId },
      include: {
        program: {
          include: {
            subject: true,
            topics: { orderBy: { sessionOrder: 'asc' } },
            skillReferences: { where: { isActive: true }, orderBy: { displayOrder: 'asc' } },
          },
        },
        sessions: {
          orderBy: [{ sessionNumber: 'asc' }, { startTime: 'asc' }],
          include: {
            room: {
              select: {
                id: true,
                roomCode: true,
                name: true,
                maxHumanCapacity: true,
                maintenanceStatus: true,
              },
            },
            assignedTeacher: { select: { id: true, fullName: true, staffCode: true } },
            topic: { select: { id: true, topicCode: true, title: true, objective: true } },
            _count: { select: { attendances: true, makeupBookings: true } },
          },
        },
        enrollments: {
          orderBy: { enrolledAt: 'desc' },
          include: {
            student: { select: { id: true, studentCode: true, fullName: true } },
          },
        },
        _count: { select: { enrollments: true } },
      },
    });
    if (!cls) throw new NotFoundException('Không tìm thấy lớp học.');

    if (actor.role === 'STUDENT') {
      const enrolled = cls.enrollments.some((e) => e.studentId === actor.studentId && e.status === 'ACTIVE');
      if (!enrolled) {
        throw new ForbiddenException('Bạn chưa ghi danh vào lớp học này.');
      }
    }

    const seat = await this.rules.getClassSeatSummary(this.db, cls.id);
    const firstRegular = cls.sessions.find((s) => !s.isPrivateMakeupSession) ?? cls.sessions[0] ?? null;

    return {
      courseClass: {
        id: cls.id,
        classCode: cls.classCode,
        name: cls.name,
        programId: cls.programId,
        programName: cls.program.name,
        subjectCode: cls.program.subject.code,
        subjectName: cls.program.subject.name,
        levelName: cls.program.levelName,
        deliveryMode: cls.deliveryMode,
        classType: cls.classType,
        status: cls.status,
        minCapacity: cls.minCapacity,
        maxCapacity: cls.maxCapacity,
        committedSessionsCount: cls.committedSessionsCount,
        committedDurationMinutes: cls.committedDurationMinutes,
        committedTuitionFee: actor.role === 'TEACHER' || actor.role === 'STUDENT' ? null : toNum(cls.committedTuitionFee),
        startDate: cls.startDate,
        primaryRoom: firstRegular?.room ?? null,
        primaryTeacher: firstRegular?.assignedTeacher ?? null,
        onlineMeetingUrl: actor.role === 'STUDENT' ? null : firstRegular?.onlineMeetingUrl ?? null,
        canHardDelete: cls._count.enrollments === 0,
      },
      seatSummary: seat,
      topics: cls.program.topics,
      skills: cls.program.skillReferences,
      sessions: cls.sessions.map((s) => ({
        id: s.id,
        sessionNumber: s.sessionNumber,
        topicTitle: s.topic.title,
        topicCode: s.topic.topicCode,
        roomId: s.roomId,
        roomCode: s.room?.roomCode ?? null,
        roomName: s.room?.name ?? (cls.deliveryMode === 'ONLINE' ? 'Lớp trực tuyến' : 'Chưa gán phòng'),
        teacherId: s.assignedTeacher.id,
        teacherName: s.assignedTeacher.fullName,
        startTime: s.startTime,
        endTime: s.endTime,
        status: s.status,
        isPrivateMakeupSession: s.isPrivateMakeupSession,
        attendanceCount: s._count.attendances,
        makeupCount: s._count.makeupBookings,
      })),
      enrollments:
        actor.role === 'STUDENT'
          ? []
          : cls.enrollments.map((e) => ({
              id: e.id,
              enrollmentCode: e.enrollmentCode,
              status: e.status,
              enrolledAt: e.enrolledAt,
              agreedTuitionFee: actor.role === 'TEACHER' ? null : toNum(e.agreedTuitionFee),
              studentId: e.student.id,
              studentCode: e.student.studentCode,
              studentName: e.student.fullName,
            })),
    };
  }

  @Patch('classes/:id')
  async updateClass(@Param('id') classId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const cls = await this.db.courseClass.findUnique({
      where: { id: classId },
      include: {
        program: { include: { subject: true } },
        enrollments: { where: { status: 'ACTIVE' }, select: { id: true } },
        sessions: { orderBy: [{ startTime: 'asc' }, { sessionNumber: 'asc' }] },
      },
    });
    if (!cls) throw new NotFoundException('Không tìm thấy lớp học.');

    const nextCode =
      typeof body.classCode === 'string' && body.classCode.trim()
        ? body.classCode.trim().toUpperCase()
        : cls.classCode;
    const nextName =
      typeof body.name === 'string' && body.name.trim() ? body.name.trim() : cls.name;
    const nextTuition =
      body.committedTuitionFee !== undefined ? Number(body.committedTuitionFee) : toNum(cls.committedTuitionFee);

    if (!Number.isFinite(nextTuition) || nextTuition <= 0) {
      throw new BadRequestException('Học phí trọn khóa phải là số dương.');
    }

    const allowedStatuses = ['PREPARING', 'ENROLLING', 'ONGOING', 'COMPLETED', 'CANCELLED'] as const;
    type AllowedStatus = (typeof allowedStatuses)[number];
    const requestedStatus = typeof body.status === 'string' ? body.status.toUpperCase() : cls.status;
    if (!allowedStatuses.includes(requestedStatus as AllowedStatus)) {
      throw new BadRequestException('Trạng thái lớp học không hợp lệ.');
    }
    const nextStatus = requestedStatus as AllowedStatus;

    const nextMinCap =
      body.minCapacity !== undefined ? Math.max(1, Number(body.minCapacity)) : cls.minCapacity;
    const nextMaxCap =
      body.maxCapacity !== undefined ? Math.max(nextMinCap, Math.min(10, Number(body.maxCapacity))) : cls.maxCapacity;
    if (nextMaxCap < cls.enrollments.length) {
      throw new BadRequestException(
        `Sĩ số tối đa (${nextMaxCap}) không thể nhỏ hơn số học viên đang theo học (${cls.enrollments.length}).`,
      );
    }

    if (nextCode !== cls.classCode) {
      const dup = await this.db.courseClass.findUnique({ where: { classCode: nextCode } });
      if (dup && dup.id !== cls.id) {
        throw new BadRequestException(`Mã lớp ${nextCode} đã tồn tại.`);
      }
    }

    const nextStartDate =
      typeof body.startDate === 'string' && body.startDate ? new Date(body.startDate) : cls.startDate;
    if (Number.isNaN(nextStartDate.getTime())) {
      throw new BadRequestException('Ngày khai giảng mới không hợp lệ.');
    }

    const nextTeacherId =
      typeof body.teacherId === 'string' && body.teacherId ? body.teacherId : null;
    if (nextTeacherId) {
      const teacher = await this.db.staffUser.findUnique({
        where: { id: nextTeacherId },
        include: { teacherQualifications: true },
      });
      if (!teacher || teacher.role !== 'TEACHER') {
        throw new BadRequestException('Giảng viên được chọn không hợp lệ.');
      }
      if (!teacher.teacherQualifications.some((q) => q.subjectId === cls.program.subjectId)) {
        throw new BadRequestException(
          `Giảng viên ${teacher.fullName} chưa được gán chuyên môn bộ môn ${cls.program.subject.name}.`,
        );
      }
    }

    const nextRoomId =
      cls.deliveryMode === 'ONLINE'
        ? null
        : typeof body.roomId === 'string' && body.roomId
          ? body.roomId
          : null;
    if (nextRoomId) {
      const room = await this.db.room.findUnique({ where: { id: nextRoomId }, include: { equipments: true } });
      if (!room || room.maintenanceStatus !== 'READY') {
        throw new BadRequestException('Phòng học đang bảo trì hoặc không tồn tại.');
      }
      const eq = room.equipments.find((e) => e.subjectId === cls.program.subjectId);
      const hasShared = room.equipments.some((e) => !e.isIndividualUnit && e.goodQuantity > 0);
      if (cls.program.subject.requiresIndividualInstrument && (!eq || eq.goodQuantity < cls.enrollments.length)) {
        throw new BadRequestException(`Phòng ${room.roomCode} không đủ nhạc cụ tốt cho số học viên hiện tại.`);
      }
      if (!cls.program.subject.requiresIndividualInstrument && !hasShared) {
        throw new BadRequestException(`Phòng ${room.roomCode} thiếu thiết bị âm thanh/micro cho Thanh nhạc.`);
      }
    }

    const nextOnlineUrl =
      typeof body.onlineMeetingUrl === 'string' && body.onlineMeetingUrl.trim()
        ? body.onlineMeetingUrl.trim()
        : null;
    const shiftUpcoming = Boolean(body.shiftUpcomingSessions);
    const deltaMs = shiftUpcoming ? nextStartDate.getTime() - cls.startDate.getTime() : 0;

    const scheduledSessions = cls.sessions.filter((s) => s.status === 'SCHEDULED' && !s.isPrivateMakeupSession);

    if (nextStatus !== 'CANCELLED' && (nextTeacherId || nextRoomId || deltaMs !== 0)) {
      for (const s of scheduledSessions) {
        const effRoomId = cls.deliveryMode === 'ONLINE' ? null : nextRoomId ?? s.roomId;
        const effTeacherId = nextTeacherId ?? s.assignedTeacherId;
        const effStart = deltaMs !== 0 ? new Date(s.startTime.getTime() + deltaMs) : s.startTime;
        const effEnd = deltaMs !== 0 ? new Date(s.endTime.getTime() + deltaMs) : s.endTime;

        if (deltaMs !== 0) {
          const hourErr = await this.rules.validateOperatingHoursWithRules(this.db, effStart, effEnd);
          if (hourErr) throw new BadRequestException(`Buổi #${s.sessionNumber}: ${hourErr}`);
        }

        const conflict = await this.rules.findRoomOrTeacherConflict(this.db, {
          roomId: effRoomId,
          teacherId: effTeacherId,
          startTime: effStart,
          endTime: effEnd,
          excludeSessionId: s.id,
        });
        if (conflict) throw new BadRequestException(`Buổi #${s.sessionNumber}: ${conflict}`);
      }
    }

    const updated = await this.db.$transaction(async (tx) => {
      const nextCls = await tx.courseClass.update({
        where: { id: cls.id },
        data: {
          classCode: nextCode,
          name: nextName,
          committedTuitionFee: nextTuition,
          status: nextStatus,
          minCapacity: nextMinCap,
          maxCapacity: nextMaxCap,
          startDate: nextStartDate,
        },
      });

      if (nextStatus === 'CANCELLED') {
        await tx.classSession.updateMany({
          where: { classId: cls.id, status: 'SCHEDULED' },
          data: { status: 'CANCELLED' },
        });
      } else {
        if (cls.status === 'CANCELLED') {
          await tx.classSession.updateMany({
            where: { classId: cls.id, status: 'CANCELLED' },
            data: { status: 'SCHEDULED' },
          });
        }
        for (const s of scheduledSessions) {
          const patchData: Record<string, unknown> = {};
          if (nextTeacherId) patchData.assignedTeacherId = nextTeacherId;
          if (cls.deliveryMode === 'ONSITE' && nextRoomId) patchData.roomId = nextRoomId;
          if (cls.deliveryMode === 'ONLINE' && nextOnlineUrl) patchData.onlineMeetingUrl = nextOnlineUrl;
          if (deltaMs !== 0) {
            patchData.startTime = new Date(s.startTime.getTime() + deltaMs);
            patchData.endTime = new Date(s.endTime.getTime() + deltaMs);
          }
          if (Object.keys(patchData).length > 0) {
            await tx.classSession.update({ where: { id: s.id }, data: patchData });
          }
        }
      }

      const actionName = nextStatus === 'CANCELLED' && cls.status !== 'CANCELLED' ? 'CANCEL_CLASS' : 'UPDATE_CLASS';
      await writeAudit(
        tx,
        actor,
        actionName,
        'CourseClass',
        cls.id,
        nextStatus === 'CANCELLED'
          ? `Hủy lớp ${nextCode} (${nextName})`
          : `Cập nhật lớp ${nextCode} (${nextName}) · học phí ${nextTuition.toLocaleString('vi-VN')} ₫`,
        { previousStatus: cls.status, nextStatus, committedTuitionFee: nextTuition },
      );

      return nextCls;
    });

    return {
      courseClass: updated,
      previousSnapshot: {
        classCode: cls.classCode,
        name: cls.name,
        committedTuitionFee: toNum(cls.committedTuitionFee),
        status: cls.status,
        teacherId: cls.sessions[0]?.assignedTeacherId,
        roomId: cls.deliveryMode === 'ONSITE' ? (cls.sessions[0]?.roomId ?? undefined) : undefined,
        onlineMeetingUrl: cls.deliveryMode === 'ONLINE' ? (cls.sessions[0]?.onlineMeetingUrl ?? undefined) : undefined,
        minCapacity: cls.minCapacity,
        maxCapacity: cls.maxCapacity,
        startDate: cls.startDate.toISOString(),
      },
      message:
        nextStatus === 'CANCELLED'
          ? `Đã chuyển lớp ${updated.classCode} sang trạng thái Đã hủy.`
          : `Đã cập nhật thông tin lớp ${updated.classCode}.`,
    };
  }

  @Delete('classes/:id')
  async deleteClass(@Param('id') classId: string, @Req() req: Request) {
    requireSameOrigin(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const cls = await this.db.courseClass.findUnique({
      where: { id: classId },
      include: {
        _count: { select: { enrollments: true } },
        sessions: {
          orderBy: { sessionNumber: 'asc' },
          select: {
            id: true,
            startTime: true,
            endTime: true,
            roomId: true,
            assignedTeacherId: true,
            onlineMeetingUrl: true,
            meetingPlatform: true,
            _count: {
              select: {
                attendances: true,
                skillAssessments: true,
                leaveRequests: true,
                makeupRights: true,
                makeupBookings: true,
              },
            },
          },
        },
      },
    });
    if (!cls) throw new NotFoundException('Không tìm thấy lớp học.');

    const hasSessionActivity = cls.sessions.some(
      (s) =>
        s._count.attendances > 0 ||
        s._count.skillAssessments > 0 ||
        s._count.leaveRequests > 0 ||
        s._count.makeupRights > 0 ||
        s._count.makeupBookings > 0,
    );

    if (cls._count.enrollments > 0 || hasSessionActivity) {
      throw new ConflictException(
        'Lớp học đã có học viên ghi danh hoặc phát sinh điểm danh/học bù nên không thể xóa vĩnh viễn. Vui lòng chuyển lớp sang trạng thái "Đã hủy" để bảo toàn lịch sử.',
      );
    }

    const firstSession = cls.sessions[0];
    const intervalDays =
      cls.sessions.length >= 2
        ? Math.max(1, Math.round((cls.sessions[1].startTime.getTime() - cls.sessions[0].startTime.getTime()) / (24 * 3600_000)))
        : 7;

    const restorePayload = firstSession
      ? {
          programId: cls.programId,
          classCode: cls.classCode,
          name: cls.name,
          deliveryMode: cls.deliveryMode,
          classType: cls.classType,
          committedTuitionFee: toNum(cls.committedTuitionFee),
          roomId: cls.deliveryMode === 'ONSITE' ? firstSession.roomId : null,
          teacherId: firstSession.assignedTeacherId,
          onlineMeetingUrl: cls.deliveryMode === 'ONLINE' ? (firstSession.onlineMeetingUrl ?? undefined) : undefined,
          meetingPlatform: cls.deliveryMode === 'ONLINE' ? (firstSession.meetingPlatform ?? 'GOOGLE_MEET') : undefined,
          firstSessionStart: firstSession.startTime.toISOString(),
          intervalDays,
          sessionsToGenerate: Math.max(1, cls.sessions.length),
          durationMinutes: cls.committedDurationMinutes,
          minCapacity: cls.minCapacity,
          maxCapacity: cls.maxCapacity,
          underMinReason: cls.classType === 'GROUP' && cls.minCapacity < 2 ? 'Khôi phục lớp vừa xóa' : undefined,
        }
      : null;

    await this.db.$transaction(async (tx) => {
      await tx.classSession.updateMany({
        where: { classId: cls.id },
        data: { replacedForSessionId: null },
      });
      await tx.waitlistEntry.deleteMany({ where: { classId: cls.id } });
      await tx.approvalRequest.deleteMany({ where: { referenceId: cls.id, approvalType: 'UNDER_MIN_CAPACITY_CLASS' } });
      await tx.classSession.deleteMany({ where: { classId: cls.id } });
      await tx.actionTask.deleteMany({ where: { referenceCode: cls.classCode } });
      await tx.courseClass.delete({ where: { id: cls.id } });
      await writeAudit(tx, actor, 'DELETE_CLASS', 'CourseClass', cls.id, `Xóa lớp chưa ghi danh ${cls.classCode} (${cls.name})`);
    });

    return {
      deleted: true,
      id: cls.id,
      classCode: cls.classCode,
      restorePayload,
      message: `Đã xóa vĩnh viễn lớp ${cls.classCode} khỏi hệ thống.`,
    };
  }

  @Post('classes/preview')
  async previewClass(@Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);
    const plan = await this.planClass(this.db, body);
    return {
      sessions: plan.candidateSessions,
      committedSessionsCount: plan.committedSessionsCount,
      needsApproval: plan.needsApproval,
    };
  }

  @Post('classes')
  async createClass(@Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('class-schedule'))`;
      const plan = await this.planClass(tx, body);
      const {
        programId, classCode, name, deliveryMode, classType, roomId, teacherId, onlineMeetingUrl, meetingPlatform,
        firstStart, sessionsToGenerate, underMinReason, minCapacity, maxCapacity, durationMinutes, committedTuitionFee,
        committedSessionsCount, requiredMinCapacity, candidateSessions, needsApproval,
      } = plan;
      const blocked = candidateSessions.find((session) => session.issue);
      if (blocked) throw new BadRequestException(`Buổi #${blocked.sessionNumber}: ${blocked.issue}`);
      const status = needsApproval ? 'PREPARING' : 'ENROLLING';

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
          committedSessionsCount,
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
            beforeSnapshot: JSON.stringify({ classCode, minCapacity, requiredMinCapacity, status: 'PREPARING' }),
            proposedSnapshot: JSON.stringify({ classCode, minCapacity, status: 'ENROLLING' }),
          },
        });
      }

      await writeAudit(tx, actor, 'CREATE_CLASS', 'CourseClass', cls.id, `Mở lớp ${cls.classCode} (${sessionsToGenerate} buổi)`, {
        deliveryMode,
        classType,
        needsApproval,
      });
      return {
        courseClass: cls,
        generatedSessions: candidateSessions.length,
        needsApproval,
        message: needsApproval
          ? 'Đã tạo lớp ở trạng thái Chuẩn bị và gửi yêu cầu Quản lý duyệt sĩ số tối thiểu.'
          : `Đã mở lớp ${cls.classCode} và sinh ${candidateSessions.length} buổi học hợp lệ.`,
      };
    });
  }

  private async planClass(client: DbClient, body: Record<string, unknown>) {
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

    if (!Number.isInteger(intervalDays) || !Number.isInteger(sessionsToGenerate)) {
      throw new BadRequestException('Số buổi và khoảng cách giữa các buổi phải là số nguyên.');
    }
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

    const existingCode = await client.courseClass.findUnique({ where: { classCode } });
    if (existingCode) throw new BadRequestException(`Mã lớp ${classCode} đã tồn tại.`);

    const program = await client.program.findUnique({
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
    const teacher = await client.staffUser.findUnique({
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
    const bounds = await this.rules.getCapacityBounds(client, classType);
    const defaultMin = bounds.minCapacity;
    const defaultMax = bounds.maxCapacity;
    const minCapacity = Math.max(1, Number(body.minCapacity ?? defaultMin));
    const maxCapacity = Math.max(minCapacity, Math.min(defaultMax, Number(body.maxCapacity ?? defaultMax)));
    const committedTuitionFee = Number(
      body.committedTuitionFee ??
        (classType === 'ONE_ON_ONE' ? toNum(program.defaultOneOnOneTuition) : toNum(program.defaultGroupTuition)),
    );

    if (!Number.isInteger(durationMinutes) || durationMinutes <= 0 || !Number.isInteger(minCapacity) ||
        !Number.isInteger(maxCapacity) || !Number.isFinite(committedTuitionFee) || committedTuitionFee <= 0) {
      throw new BadRequestException('Kiểm tra lại thời lượng, sĩ số và học phí của lớp.');
    }

    let effectiveCapacity = maxCapacity;
    let capacityIssue: string | null = null;
    if (deliveryMode === 'ONSITE' && roomId) {
      const room = await client.room.findUnique({ where: { id: roomId }, include: { equipments: true } });
      const roomSeats = this.rules.getRoomSeatSummary(room, program.subject, maxCapacity);
      effectiveCapacity = roomSeats.effectiveCapacity;
      if (!roomSeats.isRoomReady) capacityIssue = roomSeats.explanation;
      else if (effectiveCapacity < minCapacity) {
        capacityIssue = `Phòng chỉ có ${effectiveCapacity} chỗ sử dụng được, dưới sĩ số tối thiểu ${minCapacity}.`;
      }
    }

    // Build candidate sessions & validate operating hours + buffer conflicts
    const candidateSessions = [];
    for (let i = 0; i < sessionsToGenerate; i++) {
      const startTime = new Date(firstStart.getTime() + i * intervalDays * 24 * 3600_000);
      const endTime = new Date(startTime.getTime() + durationMinutes * 60_000);
      const hourErr = await this.rules.validateOperatingHoursWithRules(client, startTime, endTime);
      const conflict = hourErr ? null : await this.rules.findRoomOrTeacherConflict(client, {
        roomId: deliveryMode === 'ONSITE' ? roomId : null,
        teacherId,
        startTime,
        endTime,
      });

      const topic = program.topics[i % program.topics.length];
      candidateSessions.push({
        sessionNumber: i + 1,
        topicId: topic.id,
        topicTitle: topic.title,
        effectiveCapacity,
        issue: hourErr || conflict || capacityIssue,
        startTime,
        endTime,
      });
    }

    const needsApproval = classType === 'GROUP' && minCapacity < bounds.minCapacity;
    return {
      programId, classCode, name, deliveryMode, classType, roomId, teacherId, onlineMeetingUrl, meetingPlatform,
      firstStart, sessionsToGenerate, underMinReason, minCapacity, maxCapacity, durationMinutes, committedTuitionFee,
      committedSessionsCount: program.defaultSessionsCount, requiredMinCapacity: bounds.minCapacity,
      candidateSessions, needsApproval,
    } as const;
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

  @Get('calendar/master')
  async masterCalendar(
    @Req() req: Request,
    @Query('from') fromParam?: string,
    @Query('to') toParam?: string,
    @Query('roomId') roomId?: string,
    @Query('teacherId') teacherId?: string,
    @Query('subjectCode') subjectCode?: string,
  ) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const defaultFrom = new Date(monthStart.getTime() - 7 * 24 * 3600_000);
    const defaultTo = new Date(now.getFullYear(), now.getMonth() + 1, 14, 23, 59, 59);
    const parsedFrom = fromParam ? new Date(fromParam) : defaultFrom;
    const parsedTo = toParam ? new Date(toParam) : defaultTo;
    const from = Number.isNaN(parsedFrom.getTime()) ? defaultFrom : parsedFrom;
    const to = Number.isNaN(parsedTo.getTime()) ? defaultTo : parsedTo;

    const effectiveTeacherFilter =
      actor.role === 'TEACHER' ? actor.staffId! : teacherId || undefined;
    const cleanSubject = subjectCode ? subjectCode.trim().toUpperCase() : undefined;

    const [sessions, rooms, tasks, teachers, subjects] = await Promise.all([
      this.db.classSession.findMany({
        where: {
          startTime: { gte: from, lte: to },
          status: { not: 'CANCELLED' },
          ...(roomId ? { roomId } : {}),
          ...(effectiveTeacherFilter ? { assignedTeacherId: effectiveTeacherFilter } : {}),
          ...(cleanSubject ? { courseClass: { program: { subject: { code: cleanSubject } } } } : {}),
        },
        orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
        include: {
          courseClass: { include: { program: { include: { subject: true } } } },
          room: { select: { id: true, roomCode: true, name: true } },
          assignedTeacher: { select: { id: true, fullName: true } },
          topic: { select: { topicCode: true, title: true } },
          makeupBookings: {
            where: { status: { in: ['CONFIRMED', 'ATTENDED'] } },
            include: {
              makeupRight: {
                include: {
                  enrollment: { include: { student: { select: { fullName: true } } } },
                },
              },
            },
          },
        },
      }),
      this.db.room.findMany({
        where: {
          isActive: true,
          ...(roomId ? { id: roomId } : {}),
        },
        orderBy: { roomCode: 'asc' },
        include: {
          equipments: {
            include: { subject: { select: { code: true, name: true } } },
          },
        },
      }),
      this.db.actionTask.findMany({
        where: {
          status: { in: ['OPEN', 'IN_PROGRESS'] },
          ...(actor.role === 'TEACHER' ? { assignedStaffId: actor.staffId! } : {}),
        },
        orderBy: { createdAt: 'asc' },
        include: {
          student: { select: { id: true, fullName: true, studentCode: true } },
          assignedStaff: { select: { id: true, fullName: true } },
        },
      }),
      this.db.staffUser.findMany({
        where: { role: 'TEACHER', isActive: true },
        select: { id: true, fullName: true },
        orderBy: { fullName: 'asc' },
      }),
      this.db.subject.findMany({
        select: { id: true, code: true, name: true },
        orderBy: { code: 'asc' },
      }),
    ]);

    type MasterEventCategory = 'CLASS_SESSION' | 'MAKEUP_SESSION' | 'FACILITY_MAINTENANCE' | 'ACTION_TASK';

    const events: Array<{
      id: string;
      category: MasterEventCategory;
      sessionId?: string;
      sessionNumber?: number;
      title: string;
      subtitle: string;
      startTime: string;
      endTime: string;
      allDay: boolean;
      status: string;
      subjectCode?: string | null;
      roomId?: string | null;
      roomName?: string | null;
      teacherId?: string | null;
      teacherName?: string | null;
      classId?: string | null;
      classCode?: string | null;
      deliveryMode?: string | null;
      route: string;
      description?: string | null;
    }> = [];

    for (const s of sessions) {
      const roomLabel =
        s.courseClass.deliveryMode === 'ONLINE'
          ? 'Trực tuyến'
          : s.room?.name ?? 'Chưa xếp phòng';

      if (s.status === 'POSTPONED') {
        events.push({
          id: `postponed-${s.id}`,
          category: 'ACTION_TASK',
          title: `Buổi đã hoãn · ${s.courseClass.classCode}`,
          subtitle: `Buổi ${s.sessionNumber} · ${s.assignedTeacher.fullName} · ${roomLabel}`,
          startTime: s.startTime.toISOString(),
          endTime: s.endTime.toISOString(),
          allDay: false,
          status: 'POSTPONED',
          subjectCode: s.courseClass.program.subject.code,
          roomId: s.roomId,
          roomName: roomLabel,
          teacherId: s.assignedTeacher.id,
          teacherName: s.assignedTeacher.fullName,
          classId: s.classId,
          classCode: s.courseClass.classCode,
          deliveryMode: s.courseClass.deliveryMode,
          route: `/app/classes/${s.classId}`,
          description: s.roomNote || s.topic.title,
        });
        continue;
      }

      if (s.isPrivateMakeupSession) {
        const guestNames = s.makeupBookings
          .map((b) => b.makeupRight.enrollment.student.fullName)
          .join(', ');
        events.push({
          id: `makeup-priv-${s.id}`,
          category: 'MAKEUP_SESSION',
          title: `Học bù riêng 1:1 · ${s.courseClass.classCode}`,
          subtitle: `${guestNames ? `HV: ${guestNames} · ` : ''}GV: ${s.assignedTeacher.fullName} · ${roomLabel}`,
          startTime: s.startTime.toISOString(),
          endTime: s.endTime.toISOString(),
          allDay: false,
          status: s.status,
          subjectCode: s.courseClass.program.subject.code,
          roomId: s.roomId,
          roomName: roomLabel,
          teacherId: s.assignedTeacher.id,
          teacherName: s.assignedTeacher.fullName,
          classId: s.classId,
          classCode: s.courseClass.classCode,
          deliveryMode: s.courseClass.deliveryMode,
          route: '/app/makeup',
          description: s.topic.title,
        });
        continue;
      }

      events.push({
        id: `sess-${s.id}`,
        category: 'CLASS_SESSION',
        sessionId: s.id,
        sessionNumber: s.sessionNumber,
        title: `${s.courseClass.classCode} · Buổi ${s.sessionNumber}`,
        subtitle: `${s.topic.title} · GV: ${s.assignedTeacher.fullName} · ${roomLabel}`,
        startTime: s.startTime.toISOString(),
        endTime: s.endTime.toISOString(),
        allDay: false,
        status: s.status,
        subjectCode: s.courseClass.program.subject.code,
        roomId: s.roomId,
        roomName: roomLabel,
        teacherId: s.assignedTeacher.id,
        teacherName: s.assignedTeacher.fullName,
        classId: s.classId,
        classCode: s.courseClass.classCode,
        deliveryMode: s.courseClass.deliveryMode,
        route: `/app/classes/${s.classId}`,
        description: s.courseClass.name,
      });

      if (s.makeupBookings.length > 0) {
        const guestNames = s.makeupBookings
          .map((b) => b.makeupRight.enrollment.student.fullName)
          .join(', ');
        events.push({
          id: `makeup-guest-${s.id}`,
          category: 'MAKEUP_SESSION',
          title: `Học bù ghép lớp · ${s.courseClass.classCode}`,
          subtitle: `${s.makeupBookings.length} HV bù (${guestNames}) · ${roomLabel}`,
          startTime: s.startTime.toISOString(),
          endTime: s.endTime.toISOString(),
          allDay: false,
          status: s.status,
          subjectCode: s.courseClass.program.subject.code,
          roomId: s.roomId,
          roomName: roomLabel,
          teacherId: s.assignedTeacher.id,
          teacherName: s.assignedTeacher.fullName,
          classId: s.classId,
          classCode: s.courseClass.classCode,
          deliveryMode: s.courseClass.deliveryMode,
          route: '/app/makeup',
          description: `Ghép ca học bù chủ đề: ${s.topic.title}`,
        });
      }
    }

    // Maintenance / equipment alerts anchored to an active date within [from, to]
    const anchorDayMs =
      now.getTime() >= from.getTime() && now.getTime() <= to.getTime() ? now.getTime() : from.getTime();
    const anchorStart = new Date(anchorDayMs);
    anchorStart.setHours(8, 0, 0, 0);
    const anchorEnd = new Date(anchorDayMs);
    anchorEnd.setHours(18, 0, 0, 0);

    for (const r of rooms) {
      const brokenEq = r.equipments.filter(
        (e) =>
          e.goodQuantity < e.totalQuantity &&
          (!cleanSubject || e.subject.code === cleanSubject),
      );
      if (r.maintenanceStatus === 'READY' && brokenEq.length === 0) continue;

      const eqText = brokenEq
        .map((e) => `${e.equipmentName} (${e.totalQuantity - e.goodQuantity}/${e.totalQuantity} hỏng)`)
        .join(', ');
      events.push({
        id: `maint-${r.id}`,
        category: 'FACILITY_MAINTENANCE',
        title:
          r.maintenanceStatus !== 'READY'
            ? `Bảo trì phòng ${r.roomCode}`
            : `Kiểm tra CSVC · ${r.roomCode}`,
        subtitle: eqText || r.maintenanceNote || r.name,
        startTime: anchorStart.toISOString(),
        endTime: anchorEnd.toISOString(),
        allDay: true,
        status: r.maintenanceStatus,
        subjectCode: brokenEq[0]?.subject.code ?? null,
        roomId: r.id,
        roomName: `${r.roomCode} · ${r.name}`,
        teacherId: null,
        teacherName: null,
        classId: null,
        classCode: null,
        deliveryMode: 'ONSITE',
        route: `/app/rooms/${r.id}`,
        description: r.maintenanceNote ?? eqText,
      });
    }

    for (const t of tasks) {
      const rawAt = t.dueAt ?? t.createdAt;
      const inRange = rawAt.getTime() >= from.getTime() && rawAt.getTime() <= to.getTime();
      const targetAt = inRange ? rawAt : anchorStart;
      if (!inRange && t.dueAt && t.dueAt.getTime() < from.getTime()) continue;
      if (!inRange && t.dueAt && t.dueAt.getTime() > to.getTime()) continue;

      const endAt = new Date(targetAt.getTime() + 45 * 60_000);
      events.push({
        id: `task-${t.id}`,
        category: 'ACTION_TASK',
        title: t.title,
        subtitle: `${t.student ? `${t.student.fullName} · ` : ''}Phụ trách: ${t.assignedStaff.fullName}`,
        startTime: targetAt.toISOString(),
        endTime: endAt.toISOString(),
        allDay: false,
        status: t.status,
        roomId: null,
        roomName: t.referenceCode,
        teacherId: t.assignedStaffId,
        teacherName: t.assignedStaff.fullName,
        classId: null,
        classCode: t.referenceCode,
        deliveryMode: null,
        route: '/app/tasks',
        description: t.description,
      });
    }

    const counts = {
      CLASS_SESSION: events.filter((e) => e.category === 'CLASS_SESSION').length,
      MAKEUP_SESSION: events.filter((e) => e.category === 'MAKEUP_SESSION').length,
      FACILITY_MAINTENANCE: events.filter((e) => e.category === 'FACILITY_MAINTENANCE').length,
      ACTION_TASK: events.filter((e) => e.category === 'ACTION_TASK').length,
    };

    return {
      range: { from: from.toISOString(), to: to.toISOString() },
      events,
      counts,
      filters: {
        rooms: rooms.map((r) => ({ id: r.id, roomCode: r.roomCode, name: r.name })),
        teachers,
        subjects,
      },
    };
  }

  @Patch('sessions/:id/adjust')
  async adjustSession(@Param('id') sessionId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const result = await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('class-schedule'))`;
      const session = await tx.classSession.findUnique({
        where: { id: sessionId },
        include: {
          courseClass: {
            include: {
              program: { include: { subject: true } },
              enrollments: { where: { status: 'ACTIVE' }, select: { id: true } },
            },
          },
          room: true,
          makeupBookings: {
            where: { status: 'CONFIRMED' },
            include: {
              makeupRight: {
                include: {
                  enrollment: { include: { student: { select: { id: true, fullName: true } } } },
                },
              },
            },
          },
        },
      });
      if (!session) throw new NotFoundException('Không tìm thấy buổi học.');
      if (session.status !== 'SCHEDULED') {
        throw new BadRequestException('Chỉ có thể điều chỉnh buổi đang xếp lịch.');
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

      if (Number.isNaN(nextStart.getTime()) || Number.isNaN(nextEnd.getTime())) {
        throw new BadRequestException('Thời gian điều chỉnh không hợp lệ.');
      }

      const hourErr = await this.rules.validateOperatingHoursWithRules(tx, nextStart, nextEnd);
      if (hourErr) throw new BadRequestException(hourErr);

      if (session.courseClass.deliveryMode === 'ONSITE' && nextRoomId && nextRoomId !== session.roomId) {
        const nextRoom = await tx.room.findUnique({ where: { id: nextRoomId }, include: { equipments: true } });
        if (!nextRoom || !nextRoom.isActive || nextRoom.maintenanceStatus !== 'READY') {
          throw new BadRequestException('Phòng học đích đang bảo trì hoặc không khả dụng.');
        }
        const requiredSeats = session.courseClass.enrollments.length + session.makeupBookings.length;
        if (nextRoom.maxHumanCapacity < requiredSeats) {
          throw new BadRequestException(`Phòng ${nextRoom.roomCode} chỉ chứa tối đa ${nextRoom.maxHumanCapacity} người (cần ${requiredSeats} chỗ).`);
        }
        const subj = session.courseClass.program.subject;
        const eq = nextRoom.equipments.find((e) => e.subjectId === subj.id);
        const hasShared = nextRoom.equipments.some((e) => !e.isIndividualUnit && e.goodQuantity > 0);
        if (subj.requiresIndividualInstrument && (!eq || eq.goodQuantity < requiredSeats)) {
          throw new BadRequestException(`Phòng ${nextRoom.roomCode} chỉ có ${eq?.goodQuantity ?? 0} nhạc cụ tốt (cần ${requiredSeats}).`);
        }
        if (!subj.requiresIndividualInstrument && !hasShared) {
          throw new BadRequestException(`Phòng ${nextRoom.roomCode} thiếu thiết bị âm thanh/micro cho Thanh nhạc.`);
        }
      }

      const conflict = await this.rules.findRoomOrTeacherConflict(tx, {
        roomId: nextRoomId,
        teacherId: nextTeacherId,
        startTime: nextStart,
        endTime: nextEnd,
        excludeSessionId: action === 'POSTPONE_AND_REPLACE' ? undefined : session.id,
      });
      if (conflict) throw new BadRequestException(conflict);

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

        for (const mb of session.makeupBookings) {
          await tx.makeupBooking.update({
            where: { id: mb.id },
            data: { status: 'CENTER_POSTPONED' },
          });
          await tx.makeupRight.update({
            where: { id: mb.makeupRightId },
            data: {
              status: 'PENDING_SLOT',
              revocationOrExtensionReason: `Buổi học bù tại ${session.courseClass.classCode} bị hoãn (${reason}); trả quyền bù để xếp lại.`,
            },
          });
          await tx.actionTask.create({
            data: {
              taskType: 'MAKEUP_EXPIRING_SOON',
              studentId: mb.makeupRight.enrollment.student.id,
              referenceCode: mb.makeupRightId,
              title: `Xếp lại lịch bù cho ${mb.makeupRight.enrollment.student.fullName} do hoãn buổi`,
              description: `Buổi ${session.sessionNumber} lớp ${session.courseClass.classCode} đã hoãn; cần xếp lịch bù mới.`,
              assignedStaffId: actor.staffId!,
              dueAt: nextStart,
            },
          });
        }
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
