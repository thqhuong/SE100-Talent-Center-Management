import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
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
import { MusicProgressService, SkillLevel } from './music-progress.service';

const VALID_SKILL_LEVELS = new Set<SkillLevel>(['NOT_ASSESSED', 'PRACTICING', 'ACHIEVED']);

@Controller()
export class AttendanceProgressController {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MusicProgressService) private readonly progress: MusicProgressService,
    @Inject(CenterRulesService) private readonly rules: CenterRulesService,
  ) {}

  @Get('sessions/:id/roster')
  async sessionRoster(@Param('id') sessionId: string, @Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    const session = await this.db.classSession.findUnique({
      where: { id: sessionId },
      include: {
        topic: true,
        room: true,
        assignedTeacher: { select: { id: true, fullName: true, staffCode: true } },
        courseClass: {
          include: {
            program: {
              include: {
                subject: true,
                skillReferences: { where: { isActive: true }, orderBy: { displayOrder: 'asc' } },
              },
            },
            enrollments: {
              where: { status: 'ACTIVE' },
              include: { student: { select: { id: true, studentCode: true, fullName: true } } },
              orderBy: { enrolledAt: 'asc' },
            },
          },
        },
        makeupBookings: {
          where: { status: { in: ['CONFIRMED', 'ATTENDED', 'NO_SHOW'] } },
          include: {
            makeupRight: {
              include: {
                enrollment: { include: { student: { select: { id: true, studentCode: true, fullName: true } } } },
              },
            },
          },
        },
        attendances: true,
        skillAssessments: { where: { isEffective: true } },
        leaveRequests: true,
      },
    });
    if (!session) throw new NotFoundException('Không tìm thấy buổi học.');
    if (actor.role === 'TEACHER' && session.assignedTeacherId !== actor.staffId) {
      throw new ForbiddenException('Bạn chỉ được xem danh sách buổi học được phân công dạy.');
    }

    const rosterEntries: Array<{
      studentId: string;
      studentCode: string;
      studentName: string;
      enrollmentId: string;
      entryType: 'REGULAR' | 'MAKEUP';
      makeupBookingId: string | null;
      hasValidLeaveNotice: boolean;
      leaveReason: string | null;
      attendanceStatus: 'PRESENT' | 'ABSENT' | null;
      attendanceNote: string;
      assessments: Array<{
        assessmentId: string | null;
        skillReferenceId: string;
        skillName: string;
        practiceSegment: string;
        level: SkillLevel;
        comment: string;
      }>;
    }> = [];

    const buildAssessments = (studentId: string, enrollmentId: string) =>
      session.courseClass.program.skillReferences.map((sk) => {
        const existing = session.skillAssessments.find(
          (a) => a.studentId === studentId && a.enrollmentId === enrollmentId && a.skillReferenceId === sk.id,
        );
        return {
          assessmentId: existing?.id ?? null,
          skillReferenceId: sk.id,
          skillName: sk.skillName,
          practiceSegment: existing?.practiceSegment ?? sk.referencePiece ?? session.topic.title,
          level: (existing?.level ?? 'NOT_ASSESSED') as SkillLevel,
          comment: existing?.comment ?? '',
        };
      });

    if (!session.isPrivateMakeupSession) {
      for (const en of session.courseClass.enrollments) {
        const att = session.attendances.find((a) => a.studentId === en.studentId);
        const leave = session.leaveRequests.find((l) => l.enrollmentId === en.id);
        rosterEntries.push({
          studentId: en.studentId,
          studentCode: en.student.studentCode,
          studentName: en.student.fullName,
          enrollmentId: en.id,
          entryType: 'REGULAR',
          makeupBookingId: null,
          hasValidLeaveNotice: Boolean(
            leave && session.startTime.getTime() - leave.reportedAt.getTime() >= en.appliedMinLeaveNoticeHours * 3600_000,
          ),
          leaveReason: leave?.reason ?? null,
          attendanceStatus: att?.status ?? null,
          attendanceNote: att?.note ?? '',
          assessments: buildAssessments(en.studentId, en.id),
        });
      }
    }

    for (const mb of session.makeupBookings) {
      const en = mb.makeupRight.enrollment;
      const att = session.attendances.find((a) => a.studentId === en.studentId);
      rosterEntries.push({
        studentId: en.studentId,
        studentCode: en.student.studentCode,
        studentName: en.student.fullName,
        enrollmentId: en.id,
        entryType: 'MAKEUP',
        makeupBookingId: mb.id,
        hasValidLeaveNotice: false,
        leaveReason: null,
        attendanceStatus: att?.status ?? null,
        attendanceNote: att?.note ?? '',
        assessments: buildAssessments(en.studentId, en.id),
      });
    }

    return {
      session: {
        id: session.id,
        classId: session.classId,
        classCode: session.courseClass.classCode,
        className: session.courseClass.name,
        deliveryMode: session.courseClass.deliveryMode,
        programName: session.courseClass.program.name,
        subjectName: session.courseClass.program.subject.name,
        sessionNumber: session.sessionNumber,
        topicTitle: session.topic.title,
        topicObjective: session.topic.objective,
        practiceMaterials: session.topic.practiceMaterials,
        roomName: session.room?.name ?? 'Lớp trực tuyến',
        teacherName: session.assignedTeacher.fullName,
        assignedTeacherId: session.assignedTeacherId,
        startTime: session.startTime,
        endTime: session.endTime,
        status: session.status,
        isPrivateMakeupSession: session.isPrivateMakeupSession,
      },
      skills: session.courseClass.program.skillReferences,
      roster: rosterEntries,
    };
  }

  @Post('sessions/:id/lock-attendance')
  async lockAttendance(@Param('id') sessionId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'TEACHER']);

    const entries = Array.isArray(body.entries) ? (body.entries as Array<Record<string, unknown>>) : [];
    if (entries.length === 0) {
      throw new BadRequestException('Cần cung cấp danh sách điểm danh để chốt buổi học.');
    }

    const result = await this.db.$transaction(async (tx) => {
      const session = await tx.classSession.findUnique({
        where: { id: sessionId },
        include: {
          courseClass: {
            include: {
              program: { include: { skillReferences: { where: { isActive: true }, select: { id: true } } } },
            },
          },
          leaveRequests: true,
        },
      });
      if (!session) throw new NotFoundException('Không tìm thấy buổi học.');
      if (session.status === 'LOCKED') {
        throw new BadRequestException('Buổi học đã được chốt trước đó. Vui lòng gửi đề nghị sửa sau chốt cho Quản lý.');
      }
      if (session.status !== 'SCHEDULED') {
        throw new BadRequestException('Buổi học không ở trạng thái mở để điểm danh.');
      }
      if (actor.role === 'TEACHER' && session.assignedTeacherId !== actor.staffId) {
        throw new ForbiddenException('Chỉ giảng viên được phân công buổi học này mới có quyền chốt điểm danh.');
      }

      const validSkillIds = new Set(session.courseClass.program.skillReferences.map((sk) => sk.id));
      const seenStudents = new Set<string>();
      const absenceThreshold = await this.rules.getNumericParam(tx, 'CONSECUTIVE_ABSENCE_THRESHOLD', 3);
      let grantedMakeupCount = 0;

      for (const rawEntry of entries) {
        const studentId = typeof rawEntry.studentId === 'string' ? rawEntry.studentId : '';
        const enrollmentId = typeof rawEntry.enrollmentId === 'string' ? rawEntry.enrollmentId : '';
        if (rawEntry.status !== 'PRESENT' && rawEntry.status !== 'ABSENT') {
          throw new BadRequestException('Trạng thái điểm danh chỉ được là PRESENT hoặc ABSENT.');
        }
        const status = rawEntry.status;
        const note = typeof rawEntry.note === 'string' ? rawEntry.note.trim() : '';
        const makeupBookingId = typeof rawEntry.makeupBookingId === 'string' && rawEntry.makeupBookingId ? rawEntry.makeupBookingId : null;
        const assessments = Array.isArray(rawEntry.assessments) ? (rawEntry.assessments as Array<Record<string, unknown>>) : [];

        if (!studentId || !enrollmentId) {
          throw new BadRequestException('Thiếu thông tin học viên hoặc ghi danh.');
        }
        if (seenStudents.has(studentId)) {
          throw new BadRequestException('Danh sách điểm danh bị trùng học viên.');
        }
        seenStudents.add(studentId);

        const enrollment = await tx.enrollment.findUnique({ where: { id: enrollmentId }, include: { student: true } });
        if (!enrollment) throw new NotFoundException('Không tìm thấy ghi danh.');
        if (enrollment.studentId !== studentId) {
          throw new BadRequestException('Hồ sơ ghi danh không khớp với học viên được điểm danh.');
        }
        if (makeupBookingId) {
          const mbCheck = await tx.makeupBooking.findUnique({
            where: { id: makeupBookingId },
            include: { makeupRight: { select: { enrollmentId: true } } },
          });
          if (
            !mbCheck ||
            mbCheck.targetSessionId !== sessionId ||
            mbCheck.status !== 'CONFIRMED' ||
            mbCheck.makeupRight.enrollmentId !== enrollmentId
          ) {
            throw new BadRequestException('Lượt học bù không khớp buổi học hoặc không còn hiệu lực.');
          }
        } else if (session.isPrivateMakeupSession || enrollment.classId !== session.classId || enrollment.status !== 'ACTIVE') {
          throw new BadRequestException('Học viên không thuộc danh sách ghi danh hiệu lực của buổi học này.');
        }

        // Enforce MusicProgressService rule: ABSENT students cannot receive skill assessments
        for (const a of assessments) {
          const skillReferenceId = typeof a.skillReferenceId === 'string' ? a.skillReferenceId : '';
          const levelRaw = typeof a.level === 'string' ? a.level : 'NOT_ASSESSED';
          if (!VALID_SKILL_LEVELS.has(levelRaw as SkillLevel)) {
            throw new BadRequestException('Mức đánh giá kỹ năng không hợp lệ.');
          }
          if (skillReferenceId && !validSkillIds.has(skillReferenceId)) {
            throw new BadRequestException('Kỹ năng tham chiếu không thuộc chương trình của buổi học.');
          }
          const level = levelRaw as SkillLevel;
          if (status === 'ABSENT' && level !== 'NOT_ASSESSED') {
            const check = this.progress.validateCanAssessStudent({
              actorRole: actor.role as 'MANAGER' | 'ACADEMIC_STAFF' | 'TEACHER',
              actorTeacherId: actor.staffId!,
              assignedSessionTeacherId: session.assignedTeacherId,
              attendanceStatus: 'ABSENT',
            });
            throw new BadRequestException(check.reason ?? 'Học viên vắng mặt không thể ghi nhận đánh giá tiến bộ.');
          }
        }

        await tx.attendance.upsert({
          where: { sessionId_studentId: { sessionId, studentId } },
          update: { status, note: note || null, makeupBookingId, lockedByTeacherId: actor.staffId!, lockedAt: new Date() },
          create: {
            sessionId,
            studentId,
            enrollmentId,
            makeupBookingId,
            status,
            note: note || null,
            lockedByTeacherId: actor.staffId!,
          },
        });

        if (status === 'PRESENT') {
          for (const a of assessments) {
            const skillReferenceId = typeof a.skillReferenceId === 'string' ? a.skillReferenceId : '';
            const level = (typeof a.level === 'string' ? a.level : 'NOT_ASSESSED') as SkillLevel;
            const practiceSegment = typeof a.practiceSegment === 'string' ? a.practiceSegment.trim() : 'Thực hành buổi học';
            const comment = typeof a.comment === 'string' ? a.comment.trim() : '';
            if (!skillReferenceId) continue;

            await tx.skillAssessment.upsert({
              where: {
                enrollmentId_actualSessionId_skillReferenceId: {
                  enrollmentId,
                  actualSessionId: sessionId,
                  skillReferenceId,
                },
              },
              update: {
                level,
                practiceSegment,
                comment: comment || null,
                assessedByTeacherId: actor.staffId!,
                isEffective: true,
                assessedAt: new Date(),
              },
              create: {
                studentId,
                enrollmentId,
                actualSessionId: sessionId,
                skillReferenceId,
                practiceSegment,
                level,
                comment: comment || null,
                assessedByTeacherId: actor.staffId!,
                isEffective: true,
              },
            });
          }
        }

        // Update makeup booking outcome if this student attended via a MakeupBooking
        if (makeupBookingId) {
          const mb = await tx.makeupBooking.update({
            where: { id: makeupBookingId },
            data: { status: status === 'PRESENT' ? 'ATTENDED' : 'NO_SHOW' },
          });
          await tx.makeupRight.update({
            where: { id: mb.makeupRightId },
            data: { status: status === 'PRESENT' ? 'USED' : 'NO_SHOW' },
          });
        } else if (status === 'ABSENT') {
          // Regular student absent -> check LeaveRequest >= appliedMinLeaveNoticeHours
          const leave = session.leaveRequests.find((l) => l.enrollmentId === enrollmentId);
          if (leave) {
            const hoursBefore = (session.startTime.getTime() - leave.reportedAt.getTime()) / 3600_000;
            if (hoursBefore >= enrollment.appliedMinLeaveNoticeHours) {
              const existingRight = await tx.makeupRight.findUnique({
                where: { enrollmentId_originalSessionId: { enrollmentId, originalSessionId: sessionId } },
              });
              if (!existingRight) {
                const expiresAt = new Date(session.endTime.getTime() + enrollment.appliedMakeupExpiryDays * 24 * 3600_000);
                await tx.makeupRight.create({
                  data: {
                    enrollmentId,
                    originalSessionId: sessionId,
                    leaveRequestId: leave.id,
                    expiresAt,
                    status: 'PENDING_SLOT',
                  },
                });
                grantedMakeupCount++;
                const staff = await tx.staffUser.findFirst({ where: { role: 'ACADEMIC_STAFF', isActive: true } });
                if (staff) {
                  await tx.actionTask.create({
                    data: {
                      taskType: 'MAKEUP_EXPIRING_SOON',
                      studentId,
                      referenceCode: `${session.courseClass.classCode}-B${session.sessionNumber}`,
                      title: `Xếp lịch học bù cho ${enrollment.student.fullName} (${session.courseClass.classCode})`,
                      description: `Đã chốt vắng buổi ${session.sessionNumber}; đủ điều kiện báo nghỉ trước ${Math.round(hoursBefore)}h.`,
                      assignedStaffId: staff.id,
                      dueAt: expiresAt,
                    },
                  });
                }
              }
            }
          }

          // Check consecutive absence threshold
          const recentAtts = await tx.attendance.findMany({
            where: { enrollmentId, makeupBookingId: null },
            include: { session: { select: { startTime: true } } },
            orderBy: { session: { startTime: 'desc' } },
            take: absenceThreshold,
          });
          if (recentAtts.length >= absenceThreshold && recentAtts.every((x) => x.status === 'ABSENT')) {
            const staff = await tx.staffUser.findFirst({ where: { role: 'ACADEMIC_STAFF', isActive: true } });
            if (staff) {
              await tx.actionTask.create({
                data: {
                  taskType: 'CONSECUTIVE_ABSENCE',
                  studentId,
                  referenceCode: enrollment.enrollmentCode,
                  title: `Liên hệ học viên ${enrollment.student.fullName} vắng ${absenceThreshold} buổi liên tiếp`,
                  description: `Ghi danh ${enrollment.enrollmentCode} đạt ngưỡng nhắc chuyên cần (${absenceThreshold} buổi vắng liên tiếp).`,
                  assignedStaffId: staff.id,
                  dueAt: new Date(Date.now() + 24 * 3600_000),
                },
              });
            }
          }
        }
      }

      await tx.classSession.update({
        where: { id: sessionId },
        data: { status: 'LOCKED' },
      });

      await writeAudit(
        tx,
        actor,
        'LOCK_ATTENDANCE_AND_ASSESSMENTS',
        'ClassSession',
        sessionId,
        `Chốt điểm danh & đánh giá buổi ${session.sessionNumber} lớp ${session.courseClass.classCode} (cấp ${grantedMakeupCount} quyền học bù mới)`,
      );

      return { locked: true, grantedMakeupCount };
    });

    return { ...result, message: 'Đã chốt điểm danh và lưu đánh giá tiến bộ âm nhạc.' };
  }

  @Get('enrollments/:enrollmentId/progress')
  async enrollmentProgress(@Param('enrollmentId') enrollmentId: string, @Req() req: Request) {
    const actor = await this.auth.actor(req);

    const enrollment = await this.db.enrollment.findUnique({
      where: { id: enrollmentId },
      include: {
        student: { select: { id: true, studentCode: true, fullName: true } },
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
            actualSession: {
              select: {
                id: true,
                sessionNumber: true,
                startTime: true,
                status: true,
                courseClass: { select: { classCode: true } },
              },
            },
            skillReference: { select: { id: true, skillName: true } },
            assessedByTeacher: { select: { fullName: true } },
          },
          orderBy: { actualSession: { startTime: 'desc' } },
        },
        attendances: {
          include: { session: { select: { status: true } } },
        },
      },
    });
    if (!enrollment) throw new NotFoundException('Không tìm thấy hồ sơ ghi danh.');
    if (actor.role === 'STUDENT' && enrollment.studentId !== actor.studentId) {
      throw new ForbiddenException('Bạn chỉ được xem Hồ sơ tiến bộ âm nhạc của chính mình.');
    }
    if (actor.role === 'TEACHER') {
      const assigned = await this.db.classSession.findFirst({
        where: {
          assignedTeacherId: actor.staffId!,
          OR: [
            { classId: enrollment.classId },
            { makeupBookings: { some: { makeupRight: { enrollmentId } } } },
          ],
        },
        select: { id: true },
      });
      if (!assigned) {
        throw new ForbiddenException('Giảng viên chỉ được xem Hồ sơ tiến bộ của học viên thuộc lớp mình giảng dạy.');
      }
    }

    const attBySession = new Map(enrollment.attendances.map((a) => [a.sessionId, a.status]));
    const records = enrollment.skillAssessments.map((sa) => ({
      assessmentId: sa.id,
      enrollmentId: sa.enrollmentId,
      actualSessionId: sa.actualSessionId,
      actualSessionStartTime: sa.actualSession.startTime,
      isSessionLocked: sa.actualSession.status === 'LOCKED',
      attendanceStatusAtSession: (attBySession.get(sa.actualSessionId) ?? 'PRESENT') as 'PRESENT' | 'ABSENT',
      skillReferenceId: sa.skillReferenceId,
      skillName: sa.skillReference.skillName,
      practiceSegment: sa.practiceSegment,
      level: sa.level as SkillLevel,
      comment: sa.comment ?? undefined,
      assessedByTeacherId: sa.assessedByTeacherId,
      isEffective: sa.isEffective,
    }));

    const summary = this.progress.summarizeEnrollmentProgress(
      enrollment.courseClass.program.skillReferences.map((s) => ({ skillReferenceId: s.id, skillName: s.skillName })),
      records,
    );

    return {
      enrollment: {
        id: enrollment.id,
        enrollmentCode: enrollment.enrollmentCode,
        studentName: enrollment.student.fullName,
        studentCode: enrollment.student.studentCode,
        classCode: enrollment.courseClass.classCode,
        className: enrollment.courseClass.name,
        programName: enrollment.courseClass.program.name,
        subjectName: enrollment.courseClass.program.subject.name,
        status: enrollment.status,
      },
      summary: summary.map((item) => ({
        ...item,
        history: item.history.map((h) => {
          const orig = enrollment.skillAssessments.find((sa) => sa.id === h.assessmentId);
          return {
            ...h,
            sessionNumber: orig?.actualSession.sessionNumber ?? null,
            actualClassCode: orig?.actualSession.courseClass.classCode ?? null,
            teacherName: orig?.assessedByTeacher.fullName ?? null,
          };
        }),
      })),
    };
  }

  @Get('enrollments')
  async listEnrollmentsForProgress(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER', 'STUDENT']);
    const where =
      actor.role === 'STUDENT'
        ? { studentId: actor.studentId! }
        : actor.role === 'TEACHER'
          ? {
              OR: [
                { courseClass: { sessions: { some: { assignedTeacherId: actor.staffId! } } } },
                { makeupRights: { some: { bookings: { some: { targetSession: { assignedTeacherId: actor.staffId! } } } } } },
              ],
            }
          : undefined;
    const list = await this.db.enrollment.findMany({
      where,
      orderBy: { enrolledAt: 'desc' },
      include: {
        student: { select: { id: true, studentCode: true, fullName: true } },
        courseClass: { include: { program: { include: { subject: true } } } },
      },
    });
    return {
      enrollments: list.map((e) => ({
        id: e.id,
        enrollmentCode: e.enrollmentCode,
        studentId: e.studentId,
        studentCode: e.student.studentCode,
        studentName: e.student.fullName,
        classId: e.classId,
        classCode: e.courseClass.classCode,
        className: e.courseClass.name,
        programName: e.courseClass.program.name,
        subjectName: e.courseClass.program.subject.name,
        status: e.status,
      })),
    };
  }

  @Post('sessions/:id/request-post-lock-edit')
  async requestPostLockEdit(@Param('id') sessionId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'TEACHER']);

    const session = await this.db.classSession.findUnique({
      where: { id: sessionId },
      include: { courseClass: true },
    });
    if (!session) throw new NotFoundException('Không tìm thấy buổi học.');
    if (session.status !== 'LOCKED') throw new BadRequestException('Buổi học chưa chốt, bạn có thể cập nhật trực tiếp.');
    if (actor.role === 'TEACHER' && session.assignedTeacherId !== actor.staffId) {
      throw new ForbiddenException('Chỉ giảng viên phụ trách buổi này mới được gửi đề nghị sửa.');
    }

    if (body.editKind !== 'ATTENDANCE' && body.editKind !== 'ASSESSMENT') {
      throw new BadRequestException('Loại đề nghị sửa sau chốt không hợp lệ (ATTENDANCE hoặc ASSESSMENT).');
    }
    const editKind = body.editKind === 'ATTENDANCE' ? 'POST_LOCK_ATTENDANCE_EDIT' : 'POST_LOCK_ASSESSMENT_EDIT';
    const studentId = typeof body.studentId === 'string' ? body.studentId : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (!studentId || !reason) throw new BadRequestException('Cần chọn học viên và nêu rõ lý do sửa sau chốt.');

    const student = await this.db.student.findUnique({ where: { id: studentId } });
    if (!student) throw new NotFoundException('Không tìm thấy học viên.');

    let referenceId = sessionId;
    let beforeSnapshot: Record<string, unknown> = {};
    let proposedSnapshot: Record<string, unknown> = {};

    if (editKind === 'POST_LOCK_ATTENDANCE_EDIT') {
      const att = await this.db.attendance.findUnique({
        where: { sessionId_studentId: { sessionId, studentId } },
      });
      if (!att) throw new NotFoundException('Không tìm thấy bản ghi điểm danh của học viên này.');
      if (body.proposedStatus !== 'PRESENT' && body.proposedStatus !== 'ABSENT') {
        throw new BadRequestException('Trạng thái điểm danh đề nghị chỉ được là PRESENT hoặc ABSENT.');
      }
      const proposedStatus = body.proposedStatus;
      referenceId = att.id;
      beforeSnapshot = {
        studentName: student.fullName,
        classCode: session.courseClass.classCode,
        sessionNumber: session.sessionNumber,
        status: att.status,
        note: att.note,
      };
      proposedSnapshot = {
        studentName: student.fullName,
        classCode: session.courseClass.classCode,
        sessionNumber: session.sessionNumber,
        status: proposedStatus,
        note: typeof body.proposedNote === 'string' ? body.proposedNote.trim() : att.note,
      };
    } else {
      const skillReferenceId = typeof body.skillReferenceId === 'string' ? body.skillReferenceId : '';
      const sa = await this.db.skillAssessment.findFirst({
        where: { actualSessionId: sessionId, studentId, ...(skillReferenceId ? { skillReferenceId } : {}) },
        include: { skillReference: true },
      });
      if (!sa) throw new NotFoundException('Không tìm thấy bản ghi đánh giá kỹ năng cần đề nghị sửa.');
      const proposedLevel = typeof body.proposedLevel === 'string' ? body.proposedLevel : sa.level;
      if (!VALID_SKILL_LEVELS.has(proposedLevel as SkillLevel)) {
        throw new BadRequestException('Mức đánh giá đề nghị không hợp lệ.');
      }
      referenceId = sa.id;
      beforeSnapshot = {
        studentName: student.fullName,
        skillName: sa.skillReference.skillName,
        level: sa.level,
        comment: sa.comment,
      };
      proposedSnapshot = {
        studentName: student.fullName,
        skillName: sa.skillReference.skillName,
        level: proposedLevel,
        comment: typeof body.proposedComment === 'string' ? body.proposedComment.trim() : sa.comment,
      };
    }

    const existingPending = await this.db.approvalRequest.findFirst({
      where: { approvalType: editKind, referenceId, status: 'PENDING' },
    });
    if (existingPending) {
      throw new BadRequestException('Bản ghi này đã có đề nghị sửa sau chốt đang chờ Quản lý phê duyệt.');
    }

    const approval = await this.db.approvalRequest.create({
      data: {
        approvalType: editKind,
        referenceId,
        requestedById: actor.staffId!,
        reason,
        beforeSnapshot: JSON.stringify(beforeSnapshot),
        proposedSnapshot: JSON.stringify(proposedSnapshot),
      },
    });
    await writeAudit(this.db, actor, 'REQUEST_POST_LOCK_EDIT', 'ApprovalRequest', approval.id, `Đề nghị sửa sau chốt cho ${student.fullName}`);
    return { approval, message: 'Đã gửi đề nghị sửa sau chốt lên Quản lý phê duyệt.' };
  }
}
