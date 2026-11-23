import { Controller, ForbiddenException, Get, Inject, NotFoundException, Param, Req } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { toNum } from '../auth/auth.helpers';
import { Actor, AuthService } from '../auth/auth.service';
import { DatabaseService } from '../database.service';
import { MusicProgressService, SkillLevel } from '../modules/attendance-progress/music-progress.service';

function scope(actor: Actor): Prisma.ClassSessionWhereInput {
  const scheduled: Prisma.ClassSessionWhereInput = {
    status: { in: ['SCHEDULED', 'LOCKED'] },
    courseClass: { status: { in: ['ONGOING', 'ENROLLING', 'COMPLETED'] } },
  };
  if (actor.role === 'TEACHER') return { ...scheduled, assignedTeacherId: actor.staffId! };
  if (actor.role !== 'STUDENT') return scheduled;
  return {
    ...scheduled,
    OR: [
      { isPrivateMakeupSession: false, courseClass: { enrollments: { some: { studentId: actor.studentId!, status: 'ACTIVE' } } } },
      {
        makeupBookings: {
          some: {
            status: { in: ['CONFIRMED', 'ATTENDED'] },
            makeupRight: {
              status: { in: ['SCHEDULED', 'USED'] },
              expiresAt: { gte: new Date(Date.now() - 30 * 24 * 3600_000) },
              enrollment: { studentId: actor.studentId!, status: { in: ['ACTIVE', 'COMPLETED'] } },
            },
          },
        },
      },
    ],
  };
}

const fields = {
  id: true,
  classId: true,
  sessionNumber: true,
  startTime: true,
  endTime: true,
  status: true,
  isPrivateMakeupSession: true,
  meetingPlatform: true,
  onlineMeetingUrl: true,
  room: { select: { name: true, roomCode: true } },
  topic: { select: { title: true, topicCode: true, objective: true, practiceMaterials: true } },
  assignedTeacher: { select: { fullName: true } },
  courseClass: {
    select: {
      classCode: true,
      name: true,
      deliveryMode: true,
      program: { select: { name: true, subject: { select: { code: true, name: true } } } },
    },
  },
} satisfies Prisma.ClassSessionSelect;

type SessionPayload = Prisma.ClassSessionGetPayload<{ select: typeof fields }>;

function view(session: SessionPayload, includeLink = false) {
  return {
    id: session.id,
    classId: session.classId,
    sessionNumber: session.sessionNumber,
    classCode: session.courseClass.classCode,
    className: session.courseClass.name,
    programName: session.courseClass.program.name,
    subjectCode: session.courseClass.program.subject.code,
    subjectName: session.courseClass.program.subject.name,
    startsAt: session.startTime,
    endsAt: session.endTime,
    status: session.status,
    isPrivateMakeupSession: session.isPrivateMakeupSession,
    mode: session.courseClass.deliveryMode,
    location:
      session.courseClass.deliveryMode === 'ONLINE'
        ? 'Phòng học trực tuyến (Meet/Zoom)'
        : session.room?.name ?? 'Chưa xếp phòng',
    roomCode: session.room?.roomCode ?? null,
    teacherName: session.assignedTeacher.fullName,
    topicCode: session.topic.topicCode,
    topicTitle: session.topic.title,
    topicObjective: session.topic.objective,
    practiceMaterials: session.topic.practiceMaterials,
    meetingPlatform: session.meetingPlatform,
    hasOnlineLink: session.courseClass.deliveryMode === 'ONLINE' && Boolean(session.onlineMeetingUrl),
    ...(includeLink ? { onlineMeetingUrl: session.onlineMeetingUrl } : {}),
  };
}

@Controller('me')
export class ScheduleController {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MusicProgressService) private readonly progress: MusicProgressService,
  ) { }

  @Get('schedule')
  async schedule(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    const sessions = await this.db.classSession.findMany({
      where: scope(actor),
      select: fields,
      orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
    });
    return { sessions: sessions.map((s) => view(s, false)) };
  }

  @Get('sessions/:id')
  async detail(@Req() req: Request, @Param('id') id: string) {
    const actor = await this.auth.actor(req);
    const session = await this.db.classSession.findFirst({
      where: { AND: [scope(actor), { id }] },
      select: fields,
    });
    if (!session) throw new NotFoundException('Không tìm thấy buổi học.');
    return { session: view(session, false) };
  }

  @Get('sessions/:id/meeting-link')
  async meetingLink(@Req() req: Request, @Param('id') id: string) {
    const actor = await this.auth.actor(req);
    const exists = await this.db.classSession.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Không tìm thấy buổi học.');

    const permitted = await this.db.classSession.findFirst({
      where: { AND: [scope(actor), { id }] },
      select: fields,
    });
    if (!permitted) {
      throw new ForbiddenException('Bạn không có phân công hoặc ghi danh hợp lệ cho buổi học trực tuyến này.');
    }
    if (permitted.courseClass.deliveryMode !== 'ONLINE' || !permitted.onlineMeetingUrl) {
      throw new NotFoundException('Buổi học này không sử dụng phòng trực tuyến.');
    }

    return {
      sessionId: permitted.id,
      className: permitted.courseClass.name,
      platform: permitted.meetingPlatform ?? 'GOOGLE_MEET',
      onlineMeetingUrl: permitted.onlineMeetingUrl,
    };
  }

  @Get('progress')
  async myProgress(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    if (actor.role !== 'STUDENT') {
      throw new ForbiddenException('Chỉ tài khoản học viên mới sử dụng trang tiến bộ cá nhân.');
    }

    const enrollments = await this.db.enrollment.findMany({
      where: { studentId: actor.studentId! },
      orderBy: { enrolledAt: 'desc' },
      include: {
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
              select: { sessionNumber: true, startTime: true, status: true, courseClass: { select: { classCode: true } } },
            },
            skillReference: { select: { skillName: true } },
            assessedByTeacher: { select: { fullName: true } },
          },
        },
        attendances: true,
      },
    });

    return {
      enrollments: enrollments.map((e) => {
        const attMap = new Map(e.attendances.map((a) => [a.sessionId, a.status]));
        const summary = this.progress.summarizeEnrollmentProgress(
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
          enrollmentId: e.id,
          enrollmentCode: e.enrollmentCode,
          classCode: e.courseClass.classCode,
          className: e.courseClass.name,
          programName: e.courseClass.program.name,
          subjectName: e.courseClass.program.subject.name,
          deliveryMode: e.courseClass.deliveryMode,
          skills: summary,
        };
      }),
    };
  }

  @Get('makeup-rights')
  async myMakeupRights(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    if (actor.role !== 'STUDENT') return { makeupRights: [] };

    const rights = await this.db.makeupRight.findMany({
      where: { enrollment: { studentId: actor.studentId! } },
      orderBy: { createdAt: 'desc' },
      include: {
        enrollment: { include: { courseClass: { select: { classCode: true, name: true } } } },
        originalSession: { include: { topic: { select: { title: true } } } },
        bookings: {
          where: { status: { in: ['CONFIRMED', 'ATTENDED'] } },
          include: {
            targetSession: {
              include: {
                courseClass: { select: { classCode: true, name: true } },
                room: { select: { name: true } },
              },
            },
          },
        },
      },
    });
    return { makeupRights: rights };
  }

  @Get('receipts')
  async myReceipts(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    if (actor.role !== 'STUDENT') return { receipts: [] };

    const receipts = await this.db.receipt.findMany({
      where: { enrollment: { studentId: actor.studentId! } },
      orderBy: { issuedAt: 'desc' },
      include: {
        enrollment: {
          include: {
            courseClass: { select: { classCode: true, name: true, committedSessionsCount: true, deliveryMode: true } },
          },
        },
      },
    });
    return {
      receipts: receipts.map((r) => ({
        id: r.id,
        receiptCode: r.receiptCode,
        amount: toNum(r.amount),
        paymentMethod: r.paymentMethod,
        bankReference: r.bankReference,
        issuedAt: r.issuedAt,
        enrollmentCode: r.enrollment?.enrollmentCode ?? null,
        classCode: r.enrollment?.courseClass.classCode ?? null,
        className: r.enrollment?.courseClass.name ?? null,
      })),
    };
  }
}
