import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { requireJsonMutation, requireRoles, writeAudit } from '../../auth/auth.helpers';
import { AuthService } from '../../auth/auth.service';
import { DatabaseService } from '../../database.service';
import { CenterRulesService } from '../shared/center-rules.service';
import { MakeupAssistantService } from './makeup-assistant.service';

@Controller()
export class MakeupAssistantController {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MakeupAssistantService) private readonly assistant: MakeupAssistantService,
    @Inject(CenterRulesService) private readonly rules: CenterRulesService,
  ) {}

  @Get('leave-requests')
  async listLeaveRequests(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    const list = await this.db.leaveRequest.findMany({
      orderBy: { recordedAt: 'desc' },
      include: {
        enrollment: {
          include: {
            student: { select: { id: true, studentCode: true, fullName: true } },
            courseClass: { select: { classCode: true, name: true } },
          },
        },
        originalSession: {
          include: { topic: { select: { title: true, topicCode: true } } },
        },
        recordedByStaff: { select: { fullName: true } },
        makeupRight: { select: { id: true, status: true, expiresAt: true } },
      },
    });

    return {
      leaveRequests: list.map((l) => {
        const hoursBefore = (l.originalSession.startTime.getTime() - l.reportedAt.getTime()) / 3600_000;
        return {
          id: l.id,
          enrollmentId: l.enrollmentId,
          studentName: l.enrollment.student.fullName,
          studentCode: l.enrollment.student.studentCode,
          classCode: l.enrollment.courseClass.classCode,
          className: l.enrollment.courseClass.name,
          sessionId: l.originalSessionId,
          sessionNumber: l.originalSession.sessionNumber,
          sessionStartTime: l.originalSession.startTime,
          sessionStatus: l.originalSession.status,
          topicTitle: l.originalSession.topic.title,
          reason: l.reason,
          contactChannel: l.contactChannel,
          reportedAt: l.reportedAt,
          recordedAt: l.recordedAt,
          recordedByName: l.recordedByStaff.fullName,
          hoursBeforeSession: Math.round(hoursBefore * 10) / 10,
          requiredNoticeHours: l.enrollment.appliedMinLeaveNoticeHours,
          meetsNoticeThreshold: hoursBefore >= l.enrollment.appliedMinLeaveNoticeHours,
          makeupRight: l.makeupRight,
        };
      }),
    };
  }

  @Post('leave-requests')
  async createLeaveRequest(@Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const enrollmentId = typeof body.enrollmentId === 'string' ? body.enrollmentId : '';
    const originalSessionId = typeof body.originalSessionId === 'string' ? body.originalSessionId : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    const contactChannel = typeof body.contactChannel === 'string' ? body.contactChannel.trim() : 'Zalo phụ huynh';
    const reportedAtRaw = typeof body.reportedAt === 'string' ? body.reportedAt : '';

    if (!enrollmentId || !originalSessionId || !reason || !reportedAtRaw) {
      throw new BadRequestException('Vui lòng chọn ghi danh, buổi xin nghỉ, lý do và thời điểm thực báo.');
    }

    const reportedAt = new Date(reportedAtRaw);
    if (Number.isNaN(reportedAt.getTime())) {
      throw new BadRequestException('Thời điểm thực báo không hợp lệ.');
    }

    const [enrollment, session, existing] = await Promise.all([
      this.db.enrollment.findUnique({ where: { id: enrollmentId }, include: { student: true } }),
      this.db.classSession.findUnique({ where: { id: originalSessionId }, include: { courseClass: true } }),
      this.db.leaveRequest.findUnique({ where: { enrollmentId_originalSessionId: { enrollmentId, originalSessionId } } }),
    ]);

    if (!enrollment || !session) throw new NotFoundException('Không tìm thấy ghi danh hoặc buổi học.');
    if (enrollment.status !== 'ACTIVE') {
      throw new BadRequestException('Chỉ có thể báo nghỉ cho hồ sơ ghi danh đang hiệu lực.');
    }
    if (enrollment.classId !== session.classId) {
      throw new BadRequestException('Buổi học không thuộc lớp đã ghi danh.');
    }
    if (session.status !== 'SCHEDULED' || session.isPrivateMakeupSession) {
      throw new BadRequestException('Chỉ có thể tiếp nhận báo nghỉ cho buổi học chính khóa đang mở lịch.');
    }
    if (existing) {
      throw new BadRequestException('Buổi học này đã có đơn báo nghỉ được ghi nhận.');
    }

    const leave = await this.db.leaveRequest.create({
      data: {
        enrollmentId,
        originalSessionId,
        reason,
        contactChannel,
        reportedAt,
        recordedByStaffId: actor.staffId!,
      },
    });

    const hoursBefore = (session.startTime.getTime() - reportedAt.getTime()) / 3600_000;
    const meetsThreshold = hoursBefore >= enrollment.appliedMinLeaveNoticeHours;

    await writeAudit(
      this.db,
      actor,
      'RECORD_LEAVE_REQUEST',
      'LeaveRequest',
      leave.id,
      `Ghi nhận báo nghỉ cho ${enrollment.student.fullName} · ${session.courseClass.classCode} buổi ${session.sessionNumber} (trước ${Math.round(hoursBefore * 10) / 10}h)`,
    );

    return {
      leaveRequest: leave,
      meetsThreshold,
      hoursBeforeSession: Math.round(hoursBefore * 10) / 10,
      message: meetsThreshold
        ? `Đã lưu báo nghỉ hợp lệ (báo trước ${Math.round(hoursBefore)}h ≥ ${enrollment.appliedMinLeaveNoticeHours}h). Quyền học bù sẽ tự cấp khi Giảng viên chốt vắng buổi học.`
        : `Đã lưu báo nghỉ muộn (${Math.round(hoursBefore)}h < ${enrollment.appliedMinLeaveNoticeHours}h). Cần Quản lý duyệt ngoại lệ nếu muốn cấp quyền học bù.`,
    };
  }

  @Get('makeup-rights')
  async listMakeupRights(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    await this.rules.syncMakeupRightsLifecycle();

    const rights = await this.db.makeupRight.findMany({
      orderBy: [{ status: 'asc' }, { expiresAt: 'asc' }],
      include: {
        enrollment: {
          include: {
            student: { select: { id: true, studentCode: true, fullName: true } },
            courseClass: {
              include: { program: { include: { subject: true } } },
            },
          },
        },
        originalSession: {
          include: {
            topic: true,
            assignedTeacher: { select: { id: true, fullName: true } },
          },
        },
        leaveRequest: true,
        bookings: {
          where: { status: { in: ['CONFIRMED', 'ATTENDED'] } },
          include: {
            targetSession: {
              include: {
                courseClass: { select: { classCode: true, name: true } },
                room: { select: { roomCode: true, name: true } },
                assignedTeacher: { select: { fullName: true } },
              },
            },
          },
        },
      },
    });

    return {
      makeupRights: rights.map((r) => ({
        id: r.id,
        status: r.status,
        expiresAt: r.expiresAt,
        revocationOrExtensionReason: r.revocationOrExtensionReason,
        studentId: r.enrollment.student.id,
        studentCode: r.enrollment.student.studentCode,
        studentName: r.enrollment.student.fullName,
        classId: r.enrollment.classId,
        classCode: r.enrollment.courseClass.classCode,
        className: r.enrollment.courseClass.name,
        classType: r.enrollment.courseClass.classType,
        deliveryMode: r.enrollment.courseClass.deliveryMode,
        subjectCode: r.enrollment.courseClass.program.subject.code,
        subjectName: r.enrollment.courseClass.program.subject.name,
        levelName: r.enrollment.courseClass.program.levelName,
        originalSessionId: r.originalSessionId,
        originalSessionNumber: r.originalSession.sessionNumber,
        originalStartTime: r.originalSession.startTime,
        originalTopicCode: r.originalSession.topic.topicCode,
        originalTopicTitle: r.originalSession.topic.title,
        originalTeacherName: r.originalSession.assignedTeacher.fullName,
        reportedAt: r.leaveRequest.reportedAt,
        confirmedBooking: r.bookings[0]
          ? {
              bookingId: r.bookings[0].id,
              status: r.bookings[0].status,
              targetSessionId: r.bookings[0].targetSessionId,
              targetClassCode: r.bookings[0].targetSession.courseClass.classCode,
              targetStartTime: r.bookings[0].targetSession.startTime,
              targetEndTime: r.bookings[0].targetSession.endTime,
              roomName: r.bookings[0].targetSession.room?.name ?? 'Lớp trực tuyến',
              teacherName: r.bookings[0].targetSession.assignedTeacher.fullName,
              isPrivate: r.bookings[0].targetSession.isPrivateMakeupSession,
            }
          : null,
      })),
    };
  }

  private async evaluateRightCandidates(rightId: string) {
    const right = await this.db.makeupRight.findUnique({
      where: { id: rightId },
      include: {
        enrollment: {
          include: {
            student: true,
            courseClass: { include: { program: { include: { subject: true } } } },
          },
        },
        originalSession: { include: { topic: true } },
      },
    });
    if (!right) throw new NotFoundException('Không tìm thấy quyền học bù.');

    const now = new Date();
    const [existingIntervals, futureSessions] = await Promise.all([
      this.rules.listStudentExistingIntervals(this.db, right.enrollment.studentId, now),
      this.db.classSession.findMany({
        where: {
          status: 'SCHEDULED',
          isPrivateMakeupSession: false,
          startTime: { gt: now },
        },
        orderBy: { startTime: 'asc' },
        include: {
          topic: true,
          room: true,
          assignedTeacher: { select: { id: true, fullName: true } },
          courseClass: {
            include: {
              program: { include: { subject: true } },
            },
          },
        },
      }),
    ]);

    const seatMap = new Map<string, Awaited<ReturnType<CenterRulesService['getSessionSeatSummary']>>>();
    for (const fs of futureSessions) {
      seatMap.set(fs.id, await this.rules.getSessionSeatSummary(this.db, fs.id));
    }

    const evaluations = this.assistant.evaluateCandidates(
      {
        makeupRightId: right.id,
        enrollmentId: right.enrollmentId,
        studentId: right.enrollment.studentId,
        subjectCode: right.enrollment.courseClass.program.subject.code,
        levelName: right.enrollment.courseClass.program.levelName,
        deliveryMode: right.enrollment.courseClass.deliveryMode,
        originalTopicCode: right.originalSession.topic.topicCode,
        originalClassId: right.enrollment.classId,
        originalClassType: right.enrollment.courseClass.classType,
        originalTeacherId: right.originalSession.assignedTeacherId,
        requiredDurationMinutes: right.enrollment.courseClass.committedDurationMinutes,
        expiresAt: right.expiresAt,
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

    const enriched = evaluations.map((ev) => {
      const fs = futureSessions.find((x) => x.id === ev.sessionId)!;
      const seat = seatMap.get(ev.sessionId)!;
      return {
        ...ev,
        className: fs.courseClass.name,
        subjectName: fs.courseClass.program.subject.name,
        deliveryMode: fs.courseClass.deliveryMode,
        classType: fs.courseClass.classType,
        sessionNumber: fs.sessionNumber,
        topicCode: fs.topic.topicCode,
        topicTitle: fs.topic.title,
        startTime: fs.startTime,
        endTime: fs.endTime,
        teacherName: fs.assignedTeacher.fullName,
        roomCode: fs.room?.roomCode ?? (fs.courseClass.deliveryMode === 'ONLINE' ? 'ONLINE' : '—'),
        roomName: fs.room?.name ?? 'Lớp trực tuyến',
        occupiedSeats: seat.occupiedSeats,
        effectiveCapacity: seat.effectiveCapacity,
        remainingSeats: seat.remainingSeats,
      };
    });

    // Put eligible ranked candidates first, then rejected candidates sharing same subject/topic at top of rejected list
    enriched.sort((a, b) => {
      if (a.isEligible && !b.isEligible) return -1;
      if (!a.isEligible && b.isEligible) return 1;
      if (a.isEligible && b.isEligible) return (a.priorityRank ?? 99) - (b.priorityRank ?? 99);
      const aTopic = a.criteriaResults.c2_equivalentTopic ? 0 : 1;
      const bTopic = b.criteriaResults.c2_equivalentTopic ? 0 : 1;
      if (aTopic !== bTopic) return aTopic - bTopic;
      return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
    });

    return { right, candidates: enriched };
  }

  @Get('makeup-rights/:id/candidates')
  async getCandidates(@Param('id') id: string, @Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    const { right, candidates } = await this.evaluateRightCandidates(id);
    return {
      makeupRight: {
        id: right.id,
        status: right.status,
        expiresAt: right.expiresAt,
        studentName: right.enrollment.student.fullName,
        classCode: right.enrollment.courseClass.classCode,
        classType: right.enrollment.courseClass.classType,
        deliveryMode: right.enrollment.courseClass.deliveryMode,
        subjectName: right.enrollment.courseClass.program.subject.name,
        levelName: right.enrollment.courseClass.program.levelName,
        originalTopicCode: right.originalSession.topic.topicCode,
        originalTopicTitle: right.originalSession.topic.title,
      },
      candidates,
    };
  }

  @Post('makeup-rights/:id/followup')
  async followupMakeup(@Param('id') rightId: string, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);
    const result = await this.rules.ensureMakeupFollowup(rightId, actor.staffId!);
    if (!result) throw new ConflictException('Quyền học bù đã hết hạn hoặc đã được xử lý.');
    return { taskId: result.task.id, created: result.created };
  }

  @Post('makeup-rights/:id/confirm')
  async confirmMakeup(@Param('id') rightId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const targetSessionId = typeof body.targetSessionId === 'string' ? body.targetSessionId : '';
    if (!targetSessionId) throw new BadRequestException('Cần chọn buổi học bù muốn xác nhận.');

    const booking = await this.db.$transaction(async (tx) => {
      await this.rules.lockMakeupRight(tx, rightId);
      // Take the session lock after the right lock to serialize bookings for the last seat.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${targetSessionId}))`;

      const right = await tx.makeupRight.findUnique({
        where: { id: rightId },
        include: {
          enrollment: { include: { student: true, courseClass: { include: { program: { include: { subject: true } } } } } },
          originalSession: { include: { topic: true } },
        },
      });
      if (!right || right.status !== 'PENDING_SLOT') {
        throw new BadRequestException('Quyền học bù này không còn ở trạng thái Chờ xếp lịch.');
      }

      const target = await tx.classSession.findUnique({
        where: { id: targetSessionId },
        include: {
          topic: true,
          courseClass: { include: { program: { include: { subject: true } } } },
        },
      });
      if (!target || target.status !== 'SCHEDULED' || target.startTime <= new Date()) {
        throw new BadRequestException('Buổi học bù được chọn không còn khả dụng.');
      }

      const [seat, existingIntervals] = await Promise.all([
        this.rules.getSessionSeatSummary(tx, targetSessionId),
        this.rules.listStudentExistingIntervals(tx, right.enrollment.studentId, new Date()),
      ]);

      const [ev] = this.assistant.evaluateCandidates(
        {
          makeupRightId: right.id,
          enrollmentId: right.enrollmentId,
          studentId: right.enrollment.studentId,
          subjectCode: right.enrollment.courseClass.program.subject.code,
          levelName: right.enrollment.courseClass.program.levelName,
          deliveryMode: right.enrollment.courseClass.deliveryMode,
          originalTopicCode: right.originalSession.topic.topicCode,
          originalClassId: right.enrollment.classId,
          originalClassType: right.enrollment.courseClass.classType,
          originalTeacherId: right.originalSession.assignedTeacherId,
          requiredDurationMinutes: right.enrollment.courseClass.committedDurationMinutes,
          expiresAt: right.expiresAt,
          studentExistingIntervals: existingIntervals,
        },
        [
          {
            sessionId: target.id,
            classId: target.classId,
            classCode: target.courseClass.classCode,
            subjectCode: target.courseClass.program.subject.code,
            levelName: target.courseClass.program.levelName,
            deliveryMode: target.courseClass.deliveryMode,
            topicCode: target.topic.topicCode,
            isTopicEquivalenceVerified: true,
            classType: target.courseClass.classType,
            teacherId: target.assignedTeacherId,
            startTime: target.startTime,
            endTime: target.endTime,
            remainingSeats: seat.remainingSeats,
            isRoomAndEquipmentQualified: seat.isRoomReady,
          },
        ],
      );

      if (!ev?.isEligible) {
        throw new ConflictException(`Máy chủ từ chối xếp lịch bù vì không còn thỏa điều kiện: ${ev?.explanationReason}`);
      }

      const createdBooking = await tx.makeupBooking.create({
        data: {
          makeupRightId: right.id,
          targetSessionId: target.id,
          status: 'CONFIRMED',
          confirmedByStaffId: actor.staffId!,
        },
      });
      await tx.makeupRight.update({
        where: { id: right.id },
        data: { status: 'SCHEDULED' },
      });
      await this.rules.resolveMakeupFollowup(
        tx, right.id, right.enrollment.studentId, right.enrollment.courseClass.classCode, right.originalSession.sessionNumber,
        `Đã xếp lịch bù vào ${target.courseClass.classCode} buổi ${target.sessionNumber}.`,
      );
      await writeAudit(
        tx,
        actor,
        'CONFIRM_MAKEUP_BOOKING',
        'MakeupBooking',
        createdBooking.id,
        `Xác nhận lịch bù cho ${right.enrollment.student.fullName} vào ${target.courseClass.classCode} buổi ${target.sessionNumber}`,
      );
      return createdBooking;
    });

    return { booking, message: 'Đã kiểm tra giữ chỗ thành công và xác nhận lịch học bù mới.' };
  }

  @Post('makeup-rights/:id/private-session')
  async createPrivateMakeupSession(
    @Param('id') rightId: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
  ) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const teacherId = typeof body.teacherId === 'string' ? body.teacherId : '';
    const roomId = typeof body.roomId === 'string' && body.roomId ? body.roomId : null;
    const startRaw = typeof body.startTime === 'string' ? body.startTime : '';
    const onlineMeetingUrl = typeof body.onlineMeetingUrl === 'string' ? body.onlineMeetingUrl.trim() : '';

    if (!teacherId || !startRaw) {
      throw new BadRequestException('Cần chọn giảng viên và thời gian cho buổi bù riêng 1:1.');
    }

    const startTime = new Date(startRaw);
    if (Number.isNaN(startTime.getTime())) {
      throw new BadRequestException('Thời gian buổi bù riêng không hợp lệ.');
    }

    const created = await this.db.$transaction(async (tx) => {
      await this.rules.lockMakeupRight(tx, rightId);

      const right = await tx.makeupRight.findUnique({
        where: { id: rightId },
        include: {
          enrollment: { include: { student: true, courseClass: { include: { program: { include: { subject: true } } } } } },
          originalSession: true,
        },
      });
      if (!right || right.status !== 'PENDING_SLOT') {
        throw new BadRequestException('Quyền học bù không ở trạng thái Chờ xếp lịch.');
      }

      const duration = right.enrollment.courseClass.committedDurationMinutes;
      const endTime = new Date(startTime.getTime() + duration * 60_000);
      if (startTime <= new Date()) {
        throw new BadRequestException('Thời gian buổi bù riêng phải ở tương lai.');
      }
      if (endTime > right.expiresAt) {
        throw new BadRequestException('Buổi bù riêng vượt quá thời hạn sử dụng quyền học bù.');
      }

      const hourErr = await this.rules.validateOperatingHoursWithRules(tx, startTime, endTime);
      if (hourErr) throw new BadRequestException(hourErr);

      const teacher = await tx.staffUser.findUnique({ where: { id: teacherId } });
      if (!teacher || !teacher.isActive || teacher.role !== 'TEACHER') {
        throw new BadRequestException('Giảng viên được chọn không tồn tại hoặc đã ngưng hoạt động.');
      }

      const deliveryMode = right.enrollment.courseClass.deliveryMode;
      const subject = right.enrollment.courseClass.program.subject;
      if (deliveryMode === 'ONSITE') {
        if (!roomId) {
          throw new BadRequestException('Buổi bù tại trung tâm phải chọn phòng học.');
        }
        const room = await tx.room.findUnique({ where: { id: roomId }, include: { equipments: true } });
        if (!room || !room.isActive || room.maintenanceStatus !== 'READY') {
          throw new BadRequestException('Phòng học được chọn không tồn tại hoặc đang bảo trì.');
        }
        const eq = room.equipments.find((e) => e.subjectId === subject.id);
        const hasSharedAudio = room.equipments.some((e) => !e.isIndividualUnit && e.goodQuantity > 0);
        const isQualified = subject.requiresIndividualInstrument
          ? (eq?.goodQuantity ?? 0) > 0
          : Boolean(eq ? eq.goodQuantity > 0 : hasSharedAudio);
        if (!isQualified) {
          throw new BadRequestException('Phòng học được chọn chưa đủ nhạc cụ hoặc thiết bị hoạt động cho môn học này.');
        }
      }
      if (deliveryMode === 'ONLINE') {
        if (!onlineMeetingUrl) {
          throw new BadRequestException('Buổi bù trực tuyến cần có đường dẫn Meet/Zoom.');
        }
        try {
          const parsed = new URL(onlineMeetingUrl);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            throw new Error('invalid');
          }
        } catch {
          throw new BadRequestException('Đường dẫn lớp trực tuyến phải là URL http/https hợp lệ.');
        }
      }

      const [rtConflict, stConflict] = await Promise.all([
        this.rules.findRoomOrTeacherConflict(tx, {
          roomId: deliveryMode === 'ONSITE' ? roomId : null,
          teacherId,
          startTime,
          endTime,
        }),
        this.rules.findStudentScheduleConflict(tx, right.enrollment.studentId, startTime, endTime),
      ]);
      if (rtConflict) throw new BadRequestException(rtConflict);
      if (stConflict) throw new BadRequestException(stConflict);

      const privateSess = await tx.classSession.create({
        data: {
          classId: right.enrollment.classId,
          sessionNumber: right.originalSession.sessionNumber,
          topicId: right.originalSession.topicId,
          roomId: deliveryMode === 'ONSITE' ? roomId : null,
          assignedTeacherId: teacherId,
          startTime,
          endTime,
          status: 'SCHEDULED',
          isPrivateMakeupSession: true,
          onlineMeetingUrl: deliveryMode === 'ONLINE' ? onlineMeetingUrl : null,
          meetingPlatform: deliveryMode === 'ONLINE' ? 'GOOGLE_MEET' : null,
          roomNote: `Buổi bù riêng 1:1 cho ${right.enrollment.student.fullName}`,
        },
      });
      const booking = await tx.makeupBooking.create({
        data: {
          makeupRightId: right.id,
          targetSessionId: privateSess.id,
          status: 'CONFIRMED',
          confirmedByStaffId: actor.staffId!,
        },
      });
      await tx.makeupRight.update({
        where: { id: right.id },
        data: { status: 'SCHEDULED' },
      });
      await this.rules.resolveMakeupFollowup(
        tx, right.id, right.enrollment.studentId, right.enrollment.courseClass.classCode, right.originalSession.sessionNumber,
        'Đã xếp buổi học bù 1:1.',
      );
      await writeAudit(
        tx,
        actor,
        'CREATE_PRIVATE_MAKEUP_SESSION',
        'ClassSession',
        privateSess.id,
        `Xếp buổi bù riêng 1:1 cho ${right.enrollment.student.fullName}`,
      );
      return { session: privateSess, booking };
    });

    return { ...created, message: 'Đã tạo buổi bù riêng 1:1 (chỉ hiển thị cho đúng học viên và giảng viên).' };
  }

  @Post('leave-requests/:id/request-exception')
  async requestLateLeaveException(@Param('id') leaveId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (!reason) {
      throw new BadRequestException('Vui lòng nêu rõ lý do trình duyệt ngoại lệ báo nghỉ muộn.');
    }

    const leave = await this.db.leaveRequest.findUnique({
      where: { id: leaveId },
      include: {
        enrollment: { include: { student: true, courseClass: true } },
        originalSession: true,
        makeupRight: true,
      },
    });
    if (!leave) throw new NotFoundException('Không tìm thấy đơn báo nghỉ.');
    if (leave.makeupRight) {
      throw new BadRequestException('Đơn báo nghỉ này đã được cấp quyền học bù.');
    }
    if (leave.originalSession.status === 'LOCKED') {
      const att = await this.db.attendance.findUnique({
        where: { sessionId_studentId: { sessionId: leave.originalSessionId, studentId: leave.enrollment.studentId } },
      });
      if (att?.status === 'PRESENT') {
        throw new BadRequestException('Học viên đã được điểm danh Có mặt tại buổi học này nên không thể trình cấp quyền học bù.');
      }
    }

    const hoursBefore = (leave.originalSession.startTime.getTime() - leave.reportedAt.getTime()) / 3600_000;
    if (hoursBefore >= leave.enrollment.appliedMinLeaveNoticeHours) {
      throw new BadRequestException('Đơn báo nghỉ đã đạt ngưỡng báo trước, không cần trình duyệt ngoại lệ.');
    }

    const existingPending = await this.db.approvalRequest.findFirst({
      where: { approvalType: 'LATE_LEAVE_MAKEUP_EXCEPTION', referenceId: leave.id, status: 'PENDING' },
    });
    if (existingPending) {
      throw new BadRequestException('Đơn báo nghỉ này đã có yêu cầu duyệt ngoại lệ đang chờ Quản lý xử lý.');
    }

    const approval = await this.db.approvalRequest.create({
      data: {
        approvalType: 'LATE_LEAVE_MAKEUP_EXCEPTION',
        referenceId: leave.id,
        requestedById: actor.staffId!,
        reason,
        beforeSnapshot: JSON.stringify({
          studentName: leave.enrollment.student.fullName,
          classCode: leave.enrollment.courseClass.classCode,
          sessionNumber: leave.originalSession.sessionNumber,
          hoursBeforeSession: Math.round(hoursBefore * 10) / 10,
          requiredNoticeHours: leave.enrollment.appliedMinLeaveNoticeHours,
          status: 'NO_MAKEUP_RIGHT',
        }),
        proposedSnapshot: JSON.stringify({
          action: 'GRANT_MAKEUP_RIGHT',
          studentName: leave.enrollment.student.fullName,
          classCode: leave.enrollment.courseClass.classCode,
          sessionNumber: leave.originalSession.sessionNumber,
          appliedMakeupExpiryDays: leave.enrollment.appliedMakeupExpiryDays,
          status: 'PENDING_SLOT',
        }),
      },
    });

    await writeAudit(
      this.db,
      actor,
      'REQUEST_LATE_LEAVE_EXCEPTION',
      'ApprovalRequest',
      approval.id,
      `Trình duyệt ngoại lệ báo nghỉ muộn cho ${leave.enrollment.student.fullName} (${leave.enrollment.courseClass.classCode} · Buổi ${leave.originalSession.sessionNumber})`,
    );

    return { approval, message: 'Đã gửi đề nghị duyệt ngoại lệ báo nghỉ muộn lên Quản lý.' };
  }

  @Post('makeup-rights/:id/request-extension')
  async requestExpiryExtension(@Param('id') rightId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    const extensionDays = Math.max(1, Math.min(30, Math.floor(Number(body.extensionDays ?? 7) || 7)));
    if (!reason) {
      throw new BadRequestException('Vui lòng nhập lý do xin gia hạn quyền học bù.');
    }

    const right = await this.db.makeupRight.findUnique({
      where: { id: rightId },
      include: {
        enrollment: { include: { student: true, courseClass: true } },
        originalSession: true,
      },
    });
    if (!right) throw new NotFoundException('Không tìm thấy quyền học bù.');
    if (right.status !== 'PENDING_SLOT' && right.status !== 'EXPIRED') {
      throw new BadRequestException('Chỉ có thể xin gia hạn cho quyền học bù đang chờ xếp lịch hoặc vừa hết hạn.');
    }

    const existingPending = await this.db.approvalRequest.findFirst({
      where: { approvalType: 'MAKEUP_EXPIRY_EXTENSION', referenceId: right.id, status: 'PENDING' },
    });
    if (existingPending) {
      throw new BadRequestException('Quyền học bù này đã có yêu cầu gia hạn đang chờ Quản lý phê duyệt.');
    }

    const nextExpiresAt = new Date(Math.max(right.expiresAt.getTime(), Date.now()) + extensionDays * 24 * 3600_000);
    const approval = await this.db.approvalRequest.create({
      data: {
        approvalType: 'MAKEUP_EXPIRY_EXTENSION',
        referenceId: right.id,
        requestedById: actor.staffId!,
        reason,
        beforeSnapshot: JSON.stringify({
          studentName: right.enrollment.student.fullName,
          classCode: right.enrollment.courseClass.classCode,
          sessionNumber: right.originalSession.sessionNumber,
          status: right.status,
          expiresAt: right.expiresAt.toISOString(),
        }),
        proposedSnapshot: JSON.stringify({
          studentName: right.enrollment.student.fullName,
          classCode: right.enrollment.courseClass.classCode,
          extensionDays,
          status: 'PENDING_SLOT',
          expiresAt: nextExpiresAt.toISOString(),
        }),
      },
    });

    await writeAudit(
      this.db,
      actor,
      'REQUEST_MAKEUP_EXPIRY_EXTENSION',
      'ApprovalRequest',
      approval.id,
      `Trình duyệt gia hạn +${extensionDays} ngày quyền học bù cho ${right.enrollment.student.fullName}`,
    );

    return { approval, message: `Đã gửi đề nghị gia hạn thêm ${extensionDays} ngày lên Quản lý.` };
  }

  @Post('makeup-rights/:id/release-booking')
  async releaseMakeupBooking(@Param('id') rightId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const reason = typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : 'Hủy lịch học bù để xếp lại ca khác';

    const updatedRight = await this.db.$transaction(async (tx) => {
      const right = await tx.makeupRight.findUnique({
        where: { id: rightId },
        include: {
          enrollment: { include: { student: true } },
          bookings: {
            where: { status: 'CONFIRMED' },
            include: { targetSession: { include: { courseClass: true } } },
          },
        },
      });
      if (!right || right.status !== 'SCHEDULED') {
        throw new BadRequestException('Quyền học bù này hiện không có lịch bù đã xác nhận để hủy.');
      }

      const activeBooking = right.bookings[0];
      if (!activeBooking) {
        throw new BadRequestException('Không tìm thấy lịch đặt học bù đang hiệu lực.');
      }
      if (activeBooking.targetSession.status === 'LOCKED' || activeBooking.targetSession.startTime <= new Date()) {
        throw new BadRequestException('Không thể hủy lịch học bù đã diễn ra hoặc đã chốt điểm danh.');
      }

      await tx.makeupBooking.update({
        where: { id: activeBooking.id },
        data: { status: 'RELEASED' },
      });

      if (activeBooking.targetSession.isPrivateMakeupSession) {
        await tx.classSession.update({
          where: { id: activeBooking.targetSessionId },
          data: { status: 'CANCELLED', roomNote: reason },
        });
      }

      const nextStatus = right.expiresAt > new Date() ? 'PENDING_SLOT' : 'EXPIRED';
      const nextRight = await tx.makeupRight.update({
        where: { id: right.id },
        data: { status: nextStatus, revocationOrExtensionReason: reason },
      });

      await writeAudit(
        tx,
        actor,
        'RELEASE_MAKEUP_BOOKING',
        'MakeupBooking',
        activeBooking.id,
        `Hủy lịch bù của ${right.enrollment.student.fullName} tại ${activeBooking.targetSession.courseClass.classCode} · ${reason}`,
      );
      return nextRight;
    });

    return {
      makeupRight: updatedRight,
      message:
        updatedRight.status === 'PENDING_SLOT'
          ? 'Đã hủy lịch học bù và trả quyền học bù về trạng thái Chờ xếp lịch.'
          : 'Đã hủy lịch học bù (quyền bù đã quá hạn).',
    };
  }
}
