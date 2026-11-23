import { Controller, Get, Inject, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { requireRoles, toNum, vnDayBounds } from '../../auth/auth.helpers';
import { AuthService } from '../../auth/auth.service';
import { DatabaseService } from '../../database.service';
import { CenterRulesService } from '../shared/center-rules.service';

@Controller()
export class DashboardController {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(CenterRulesService) private readonly rules: CenterRulesService,
  ) {}

  @Get('dashboard/summary')
  async summary(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    const now = new Date();
    const { startOfDay, endOfDay, dateLabel } = vnDayBounds(now);

    if (actor.role === 'STUDENT') {
      const [enrollments, makeupRights, receipts, sessions] = await Promise.all([
        this.db.enrollment.findMany({
          where: { studentId: actor.studentId!, status: 'ACTIVE' },
          include: { courseClass: { include: { program: { include: { subject: true } } } } },
        }),
        this.db.makeupRight.findMany({
          where: { enrollment: { studentId: actor.studentId! }, status: { in: ['PENDING_SLOT', 'SCHEDULED'] } },
        }),
        this.db.receipt.findMany({
          where: { enrollment: { studentId: actor.studentId! } },
          orderBy: { issuedAt: 'desc' },
          take: 3,
        }),
        this.db.classSession.findMany({
          where: {
            status: 'SCHEDULED',
            endTime: { gte: now },
            OR: [
              { isPrivateMakeupSession: false, courseClass: { enrollments: { some: { studentId: actor.studentId!, status: 'ACTIVE' } } } },
              { makeupBookings: { some: { status: 'CONFIRMED', makeupRight: { enrollment: { studentId: actor.studentId! } } } } },
            ],
          },
          orderBy: { startTime: 'asc' },
          take: 5,
          include: {
            topic: { select: { title: true, objective: true } },
            room: { select: { name: true, roomCode: true } },
            assignedTeacher: { select: { fullName: true } },
            courseClass: { select: { classCode: true, name: true, deliveryMode: true, program: { select: { name: true, subject: { select: { code: true, name: true } } } } } },
          },
        }),
      ]);

      const formatStudentSession = (s: (typeof sessions)[number]) => ({
        id: s.id,
        classCode: s.courseClass.classCode,
        className: s.courseClass.name,
        programName: s.courseClass.program.name,
        subjectCode: s.courseClass.program.subject.code,
        topicTitle: s.topic.title,
        topicObjective: s.topic.objective,
        startsAt: s.startTime,
        endsAt: s.endTime,
        mode: s.courseClass.deliveryMode,
        teacherName: s.assignedTeacher.fullName,
        location:
          s.courseClass.deliveryMode === 'ONLINE'
            ? 'Phòng học trực tuyến (Meet/Zoom)'
            : s.room?.name ?? 'Phòng học trung tâm',
      });

      const formattedSessions = sessions.slice(0, 3).map(formatStudentSession);

      return {
        role: actor.role,
        dateLabel,
        kpis: {
          activeClassesCount: enrollments.length,
          upcomingSessionsCount: sessions.length,
          pendingMakeupCount: makeupRights.filter((m) => m.status === 'PENDING_SLOT').length,
          scheduledMakeupCount: makeupRights.filter((m) => m.status === 'SCHEDULED').length,
        },
        nextSession: formattedSessions[0] ?? null,
        upcomingSessions: formattedSessions,
        recentReceiptsCount: receipts.length,
      };
    }

    const sessionFilter = actor.role === 'TEACHER' ? { assignedTeacherId: actor.staffId! } : {};

    const [activeClasses, activeStudentsCount, todaySessions, rooms, openTasks, pendingApprovals, pendingFunds, receipts] =
      await Promise.all([
        this.db.courseClass.findMany({
          where: { status: { in: ['ONGOING', 'ENROLLING'] } },
          select: { id: true, status: true, program: { select: { subject: { select: { name: true } } } } },
        }),
        this.db.student.count({ where: { isActive: true } }),
        this.db.classSession.findMany({
          where: {
            ...sessionFilter,
            status: { in: ['SCHEDULED', 'LOCKED'] },
            startTime: { gte: startOfDay, lt: endOfDay },
          },
          orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
          include: {
            topic: { select: { title: true } },
            room: { select: { roomCode: true, name: true, maintenanceStatus: true } },
            assignedTeacher: { select: { fullName: true } },
            courseClass: {
              select: {
                id: true,
                classCode: true,
                name: true,
                deliveryMode: true,
                classType: true,
                program: { select: { name: true, subject: { select: { code: true, name: true } } } },
              },
            },
          },
        }),
        this.db.room.findMany({
          orderBy: { roomCode: 'asc' },
          include: {
            sessions: {
              where: { status: 'SCHEDULED', startTime: { lte: new Date(now.getTime() + 6 * 3600_000) }, endTime: { gte: now } },
              orderBy: { startTime: 'asc' },
              take: 1,
            },
          },
        }),
        this.db.actionTask.count({
          where: {
            status: { in: ['OPEN', 'IN_PROGRESS'] },
            ...(actor.role === 'TEACHER' ? { assignedStaffId: actor.staffId! } : {}),
          },
        }),
        this.db.approvalRequest.findMany({
          where: {
            status: 'PENDING',
            ...(actor.role === 'TEACHER' ? { requestedById: actor.staffId! } : {}),
          },
          select: { id: true, approvalType: true },
        }),
        actor.role === 'TEACHER'
          ? Promise.resolve([])
          : this.db.pendingFund.findMany({ where: { status: 'PENDING' }, select: { id: true, remainingBalance: true } }),
        actor.role === 'TEACHER'
          ? Promise.resolve([])
          : this.db.receipt.findMany({ select: { amount: true, enrollmentId: true } }),
      ]);

    const todayItems = await Promise.all(
      todaySessions.map(async (s) => {
        const seat = await this.rules.getSessionSeatSummary(this.db, s.id);
        return {
          id: s.id,
          classId: s.courseClass.id,
          classCode: s.courseClass.classCode,
          className: s.courseClass.name,
          subjectCode: s.courseClass.program.subject.code,
          subjectName: s.courseClass.program.subject.name,
          deliveryMode: s.courseClass.deliveryMode,
          classType: s.courseClass.classType,
          sessionNumber: s.sessionNumber,
          topicTitle: s.topic.title,
          teacherName: s.assignedTeacher.fullName,
          roomCode: s.room?.roomCode ?? (s.courseClass.deliveryMode === 'ONLINE' ? 'ONLINE' : '—'),
          roomName: s.room?.name ?? 'Trực tuyến',
          startTime: s.startTime,
          endTime: s.endTime,
          status: s.status,
          occupiedSeats: seat.occupiedSeats,
          effectiveCapacity: seat.effectiveCapacity,
        };
      }),
    );

    const enrolledReceipts = receipts.filter((r) => Boolean(r.enrollmentId));
    const totalRevenue =
      actor.role === 'TEACHER' ? null : enrolledReceipts.reduce((sum, r) => sum + toNum(r.amount), 0);
    const pendingFundTotal =
      actor.role === 'TEACHER' ? null : pendingFunds.reduce((sum, p) => sum + toNum(p.remainingBalance), 0);

    return {
      role: actor.role,
      dateLabel,
      kpis: {
        ongoingClassesCount: activeClasses.filter((c) => c.status === 'ONGOING').length,
        enrollingClassesCount: activeClasses.filter((c) => c.status === 'ENROLLING').length,
        activeStudentsCount,
        totalTuitionCollected: totalRevenue,
        monthlyTuitionTarget: actor.role === 'TEACHER' ? null : 50_000_000,
        pendingApprovalsCount: pendingApprovals.length,
        pendingFundsCount: pendingFunds.length,
        openTasksCount: openTasks,
        totalActionItemsCount:
          actor.role === 'TEACHER'
            ? openTasks
            : pendingApprovals.length + pendingFunds.length + openTasks,
      },
      todaySessions: todayItems,
      actionQueue: {
        pendingApprovalsCount: pendingApprovals.length,
        pendingFundsCount: actor.role === 'TEACHER' ? 0 : pendingFunds.length,
        pendingFundTotal,
        maintenanceRoomsCount: rooms.filter((r) => r.maintenanceStatus !== 'READY').length,
        openTasksCount: openTasks,
      },
      roomsStatus: rooms.map((r) => {
        const activeSess = r.sessions[0] ?? null;
        let state: 'TEACHING' | 'READY' | 'MAINTENANCE' = 'READY';
        if (r.maintenanceStatus !== 'READY') state = 'MAINTENANCE';
        else if (activeSess && activeSess.startTime <= now && activeSess.endTime >= now) state = 'TEACHING';
        return {
          id: r.id,
          roomCode: r.roomCode,
          name: r.name,
          state,
          maintenanceNote: r.maintenanceNote,
          untilTime: activeSess ? activeSess.endTime : null,
        };
      }),
    };
  }

  @Get('reports/reconciliation')
  async reconciliation(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const [enrollments, receipts, pendingFunds, makeups, classes] = await Promise.all([
      this.db.enrollment.findMany({
        include: {
          student: { select: { studentCode: true, fullName: true } },
          courseClass: { include: { program: { include: { subject: true } } } },
        },
        orderBy: { enrolledAt: 'desc' },
      }),
      this.db.receipt.findMany({
        include: { createdByStaff: { select: { fullName: true } } },
        orderBy: { issuedAt: 'desc' },
      }),
      this.db.pendingFund.findMany({
        include: { student: { select: { studentCode: true, fullName: true } }, receipt: { select: { receiptCode: true } } },
        orderBy: { updatedAt: 'desc' },
      }),
      this.db.makeupRight.findMany({ select: { status: true } }),
      this.db.courseClass.findMany({
        include: {
          program: { include: { subject: true } },
          enrollments: { where: { status: 'ACTIVE' } },
        },
      }),
    ]);

    const enrolledReceiptAmount = receipts.filter((r) => r.enrollmentId).reduce((s, r) => s + toNum(r.amount), 0);
    const pendingBalance = pendingFunds
      .filter((p) => p.status === 'PENDING')
      .reduce((s, p) => s + toNum(p.remainingBalance), 0);
    const refundedAmount = pendingFunds
      .filter((p) => p.status === 'REFUNDED')
      .reduce((s, p) => s + toNum(p.originalAmount), 0);

    return {
      scope: actor.role === 'MANAGER' ? 'FULL_CENTER' : 'ACADEMIC_AND_COUNTER',
      academicSummary: {
        totalActiveEnrollments: enrollments.filter((e) => e.status === 'ACTIVE').length,
        totalClasses: classes.length,
        makeupPendingSlot: makeups.filter((m) => m.status === 'PENDING_SLOT').length,
        makeupScheduled: makeups.filter((m) => m.status === 'SCHEDULED').length,
        makeupUsed: makeups.filter((m) => m.status === 'USED').length,
        makeupRevoked: makeups.filter((m) => m.status === 'REVOKED').length,
        classOccupancy: classes.map((c) => ({
          classCode: c.classCode,
          name: c.name,
          subjectName: c.program.subject.name,
          deliveryMode: c.deliveryMode,
          status: c.status,
          enrolled: c.enrollments.length,
          maxCapacity: c.maxCapacity,
        })),
      },
      financialSummary:
        actor.role === 'MANAGER'
          ? {
              totalReceiptsCount: receipts.length,
              enrolledRevenue: enrolledReceiptAmount,
              pendingFundBalance: pendingBalance,
              refundedTotal: refundedAmount,
              netRecognizedTotal: enrolledReceiptAmount + pendingBalance,
            }
          : null,
    };
  }

  @Get('search')
  async quickSearch(@Req() req: Request, @Query('q') q = '') {
    const actor = await this.auth.actor(req);
    const term = q.trim();
    if (term.length < 2) return { results: [] };

    if (actor.role === 'STUDENT') {
      const classes = await this.db.enrollment.findMany({
        where: {
          studentId: actor.studentId!,
          courseClass: { name: { contains: term, mode: 'insensitive' } },
        },
        take: 5,
        include: { courseClass: true },
      });
      return {
        results: classes.map((e) => ({
          type: 'Lớp học của tôi',
          title: e.courseClass.name,
          subtitle: e.courseClass.classCode,
          route: `/app/classes/${e.courseClass.id}`,
        })),
      };
    }

    const [classes, students, programs] = await Promise.all([
      this.db.courseClass.findMany({
        where: { OR: [{ name: { contains: term, mode: 'insensitive' } }, { classCode: { contains: term, mode: 'insensitive' } }] },
        take: 5,
      }),
      actor.role === 'TEACHER'
        ? Promise.resolve([])
        : this.db.student.findMany({
            where: { OR: [{ fullName: { contains: term, mode: 'insensitive' } }, { studentCode: { contains: term, mode: 'insensitive' } }] },
            take: 5,
          }),
      this.db.program.findMany({
        where: { name: { contains: term, mode: 'insensitive' } },
        take: 4,
      }),
    ]);

    return {
      results: [
        ...classes.map((c) => ({ type: 'Lớp học', title: c.name, subtitle: c.classCode, route: `/app/classes/${c.id}` })),
        ...students.map((s) => ({ type: 'Học viên', title: s.fullName, subtitle: s.studentCode, route: `/app/students/${s.id}` })),
        ...programs.map((p) => ({ type: 'Chương trình', title: p.name, subtitle: p.code, route: '/app/programs' })),
      ],
    };
  }
}
