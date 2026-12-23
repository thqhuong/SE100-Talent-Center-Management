import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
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
import { AuthService, requireSameOrigin } from '../../auth/auth.service';
import { DatabaseService } from '../../database.service';
import { lockPendingFund, resolvePendingFundTasks } from './pending-fund-workflow';
import { CenterRulesService } from '../shared/center-rules.service';
import { EnrollmentBillingService } from './enrollment-billing.service';

function parseOptionalDate(raw: string | null): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) throw new BadRequestException('Ngày sinh không hợp lệ.');
  return d;
}

@Controller()
export class EnrollmentBillingController {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(EnrollmentBillingService) private readonly billing: EnrollmentBillingService,
    @Inject(CenterRulesService) private readonly rules: CenterRulesService,
  ) {}

  @Get('students')
  async listStudents(@Req() req: Request, @Query('q') q = '') {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const term = q.trim();
    const students = await this.db.student.findMany({
      where: term
        ? {
            OR: [
              { fullName: { contains: term, mode: 'insensitive' } },
              { studentCode: { contains: term, mode: 'insensitive' } },
              { contacts: { some: { contactPerson: { phoneNumber: { contains: term } } } } },
            ],
          }
        : undefined,
      orderBy: [{ studentCode: 'asc' }],
      include: {
        account: { select: { id: true, email: true } },
        contacts: { include: { contactPerson: true }, orderBy: { isPrimary: 'desc' } },
        enrollments: {
          include: { courseClass: { select: { id: true, classCode: true, name: true, deliveryMode: true } } },
        },
        pendingFunds: { where: { status: 'PENDING' }, select: { id: true, remainingBalance: true } },
      },
    });

    return {
      students: students.map((s) => ({
        id: s.id,
        studentCode: s.studentCode,
        fullName: s.fullName,
        dateOfBirth: s.dateOfBirth,
        learningNotes: s.learningNotes,
        isActive: s.isActive,
        accountEmail: s.account?.email ?? null,
        hasAccount: Boolean(s.account),
        primaryContact: s.contacts[0]
          ? {
              fullName: s.contacts[0].contactPerson.fullName,
              phoneNumber: s.contacts[0].contactPerson.phoneNumber,
              email: s.contacts[0].contactPerson.email,
              relationship: s.contacts[0].relationship,
            }
          : null,
        activeEnrollments: s.enrollments
          .filter((e) => e.status === 'ACTIVE')
          .map((e) => ({
            enrollmentId: e.id,
            enrollmentCode: e.enrollmentCode,
            classId: e.courseClass.id,
            classCode: e.courseClass.classCode,
            className: e.courseClass.name,
            deliveryMode: e.courseClass.deliveryMode,
          })),
        pendingFundsTotal: s.pendingFunds.reduce((sum, p) => sum + toNum(p.remainingBalance), 0),
      })),
    };
  }

  @Get('students/:id')
  async getStudentDetail(@Param('id') studentId: string, @Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    const s = await this.db.student.findUnique({
      where: { id: studentId },
      include: {
        account: { select: { id: true, email: true, mustChangePassword: true, createdAt: true } },
        contacts: { include: { contactPerson: true }, orderBy: { isPrimary: 'desc' } },
        enrollments: {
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
            receipts: { orderBy: { issuedAt: 'desc' } },
            attendances: { select: { id: true, status: true, sessionId: true } },
            skillAssessments: {
              orderBy: { assessedAt: 'desc' },
              include: {
                skillReference: { select: { id: true, skillName: true, skillCode: true } },
                actualSession: { select: { sessionNumber: true, startTime: true } },
                assessedByTeacher: { select: { fullName: true } },
              },
            },
            makeupRights: {
              orderBy: { createdAt: 'desc' },
              include: {
                originalSession: { include: { topic: { select: { title: true, topicCode: true } } } },
                bookings: {
                  where: { status: { in: ['CONFIRMED', 'ATTENDED'] } },
                  include: {
                    targetSession: {
                      include: {
                        courseClass: { select: { id: true, classCode: true, name: true } },
                        room: { select: { name: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        pendingFunds: {
          orderBy: { updatedAt: 'desc' },
          include: { receipt: { select: { receiptCode: true, issuedAt: true, paymentMethod: true } } },
        },
      },
    });
    if (!s) throw new NotFoundException('Không tìm thấy hồ sơ học viên.');

    if (actor.role === 'TEACHER') {
      const hasAccess = await this.db.classSession.findFirst({
        where: {
          assignedTeacherId: actor.staffId!,
          OR: [
            { courseClass: { enrollments: { some: { studentId } } } },
            { makeupBookings: { some: { makeupRight: { enrollment: { studentId } } } } },
          ],
        },
        select: { id: true },
      });
      if (!hasAccess) {
        throw new ForbiddenException('Giảng viên chỉ xem được hồ sơ học viên thuộc lớp mình phụ trách.');
      }
    }

    const isFinanceVisible = actor.role === 'MANAGER' || actor.role === 'ACADEMIC_STAFF';

    const enrollments = s.enrollments.map((e) => {
      const latestBySkill = new Map<string, (typeof e.skillAssessments)[number]>();
      for (const sa of e.skillAssessments) {
        if (!sa.isEffective) continue;
        if (!latestBySkill.has(sa.skillReferenceId)) latestBySkill.set(sa.skillReferenceId, sa);
      }
      const skillsSummary = e.courseClass.program.skillReferences.map((sr) => {
        const hit = latestBySkill.get(sr.id);
        return {
          skillReferenceId: sr.id,
          skillName: sr.skillName,
          level: hit?.level ?? 'NOT_ASSESSED',
          practiceSegment: hit?.practiceSegment ?? sr.referencePiece ?? '—',
          comment: hit?.comment ?? null,
          assessedAt: hit?.assessedAt ?? null,
        };
      });

      const presentCount = e.attendances.filter((a) => a.status === 'PRESENT').length;
      const absentCount = e.attendances.filter((a) => a.status === 'ABSENT').length;

      return {
        id: e.id,
        enrollmentCode: e.enrollmentCode,
        status: e.status,
        enrolledAt: e.enrolledAt,
        classId: e.courseClass.id,
        classCode: e.courseClass.classCode,
        className: e.courseClass.name,
        classStatus: e.courseClass.status,
        deliveryMode: e.courseClass.deliveryMode,
        classType: e.courseClass.classType,
        programName: e.courseClass.program.name,
        subjectCode: e.courseClass.program.subject.code,
        subjectName: e.courseClass.program.subject.name,
        agreedTuitionFee: isFinanceVisible ? toNum(e.agreedTuitionFee) : null,
        presentCount,
        absentCount,
        skills: skillsSummary,
      };
    });

    const receipts = isFinanceVisible
      ? s.enrollments.flatMap((e) =>
          e.receipts.map((r) => ({
            id: r.id,
            receiptCode: r.receiptCode,
            amount: toNum(r.amount),
            paymentMethod: r.paymentMethod,
            bankReference: r.bankReference,
            issuedAt: r.issuedAt,
            classCode: e.courseClass.classCode,
            className: e.courseClass.name,
          })),
        )
      : [];

    const makeupRights = s.enrollments.flatMap((e) =>
      e.makeupRights.map((mr) => ({
        id: mr.id,
        status: mr.status,
        expiresAt: mr.expiresAt,
        classCode: e.courseClass.classCode,
        originalTopicTitle: mr.originalSession.topic.title,
        originalStartTime: mr.originalSession.startTime,
        booking: mr.bookings[0]
          ? {
              targetClassCode: mr.bookings[0].targetSession.courseClass.classCode,
              targetStartTime: mr.bookings[0].targetSession.startTime,
              roomName: mr.bookings[0].targetSession.room?.name ?? 'Trực tuyến',
            }
          : null,
      })),
    );

    return {
      student: {
        id: s.id,
        studentCode: s.studentCode,
        fullName: s.fullName,
        dateOfBirth: s.dateOfBirth,
        learningNotes: s.learningNotes,
        isActive: s.isActive,
        createdAt: s.createdAt,
        account: s.account ? { id: s.account.id, email: s.account.email } : null,
        contacts: s.contacts.map((c) => ({
          id: c.id,
          fullName: c.contactPerson.fullName,
          phoneNumber: c.contactPerson.phoneNumber,
          email: c.contactPerson.email,
          relationship: c.relationship,
          isPrimary: c.isPrimary,
        })),
      },
      enrollments,
      receipts,
      pendingFunds: isFinanceVisible
        ? s.pendingFunds.map((pf) => ({
            id: pf.id,
            receiptCode: pf.receipt.receiptCode,
            originalAmount: toNum(pf.originalAmount),
            remainingBalance: toNum(pf.remainingBalance),
            status: pf.status,
            reason: pf.reason,
          }))
        : [],
      makeupRights,
    };
  }

  @Post('students')
  async createStudent(@Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const contactName = typeof body.contactName === 'string' ? body.contactName.trim() : fullName;
    const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
    const relationship = typeof body.relationship === 'string' ? body.relationship.trim() : 'Phụ huynh';
    const learningNotes = typeof body.learningNotes === 'string' ? body.learningNotes.trim() : '';
    const dobRaw = typeof body.dateOfBirth === 'string' && body.dateOfBirth ? body.dateOfBirth : null;

    if (fullName.length < 2 || phoneNumber.length < 8) {
      throw new BadRequestException('Vui lòng nhập họ tên học viên và số điện thoại liên hệ hợp lệ.');
    }

    const dateOfBirth = parseOptionalDate(dobRaw);

    const created = await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('code:HV'))`;
      const codes = await tx.student.findMany({ where: { studentCode: { startsWith: 'HV-' } }, select: { studentCode: true } });
      const maxSeq = codes.reduce((max, r) => {
        const n = Number(/^HV-(\d+)/.exec(r.studentCode)?.[1] ?? 0);
        return n > max ? n : max;
      }, 0);
      const studentCode = `HV-${String(maxSeq + 1).padStart(2, '0')}`;
      const student = await tx.student.create({
        data: {
          studentCode,
          fullName,
          dateOfBirth,
          learningNotes: learningNotes || null,
        },
      });
      const cp = await tx.contactPerson.create({
        data: {
          fullName: contactName || fullName,
          phoneNumber,
          email: typeof body.email === 'string' && body.email.trim() ? body.email.trim().toLowerCase() : null,
        },
      });
      await tx.studentContact.create({
        data: {
          studentId: student.id,
          contactPersonId: cp.id,
          relationship: relationship || 'Phụ huynh',
          isPrimary: true,
        },
      });
      await writeAudit(tx, actor, 'CREATE_STUDENT', 'Student', student.id, `Tạo hồ sơ học viên ${student.fullName} (${student.studentCode})`);
      return student;
    });

    return { student: created };
  }

  @Patch('students/:id')
  async updateStudent(@Param('id') studentId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const existing = await this.db.student.findUnique({
      where: { id: studentId },
      include: { contacts: { orderBy: { isPrimary: 'desc' }, take: 1, include: { contactPerson: true } } },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy hồ sơ học viên.');

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : existing.fullName;
    const phoneNumber =
      typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : existing.contacts[0]?.contactPerson.phoneNumber ?? '';
    const contactName =
      typeof body.contactName === 'string'
        ? body.contactName.trim()
        : existing.contacts[0]?.contactPerson.fullName ?? fullName;
    const relationship =
      typeof body.relationship === 'string' ? body.relationship.trim() : existing.contacts[0]?.relationship ?? 'Phụ huynh';
    const learningNotes =
      body.learningNotes !== undefined
        ? (typeof body.learningNotes === 'string' ? body.learningNotes.trim() || null : null)
        : existing.learningNotes;
    const email =
      body.email !== undefined
        ? (typeof body.email === 'string' && body.email.trim() ? body.email.trim().toLowerCase() : null)
        : existing.contacts[0]?.contactPerson.email ?? null;
    const dobRaw = body.dateOfBirth !== undefined ? (typeof body.dateOfBirth === 'string' && body.dateOfBirth ? body.dateOfBirth : null) : undefined;

    if (fullName.length < 2) {
      throw new BadRequestException('Họ tên học viên cần tối thiểu 2 ký tự.');
    }
    const dateOfBirth = dobRaw === undefined ? undefined : parseOptionalDate(dobRaw);
    if (phoneNumber && phoneNumber.length < 8) {
      throw new BadRequestException('Số điện thoại liên hệ không hợp lệ.');
    }

    const updated = await this.db.$transaction(async (tx) => {
      const student = await tx.student.update({
        where: { id: studentId },
        data: {
          fullName,
          learningNotes,
          ...(dateOfBirth !== undefined ? { dateOfBirth } : {}),
        },
      });
      const primaryLink = existing.contacts[0];
      if (primaryLink) {
        await tx.contactPerson.update({
          where: { id: primaryLink.contactPersonId },
          data: { fullName: contactName || fullName, phoneNumber, email },
        });
        await tx.studentContact.update({
          where: { id: primaryLink.id },
          data: { relationship: relationship || 'Phụ huynh' },
        });
      } else if (phoneNumber) {
        const cp = await tx.contactPerson.create({
          data: { fullName: contactName || fullName, phoneNumber, email },
        });
        await tx.studentContact.create({
          data: { studentId, contactPersonId: cp.id, relationship: relationship || 'Phụ huynh', isPrimary: true },
        });
      }
      await writeAudit(tx, actor, 'UPDATE_STUDENT', 'Student', student.id, `Cập nhật hồ sơ học viên ${student.fullName} (${student.studentCode})`);
      return student;
    });

    return { student: updated, message: 'Đã cập nhật hồ sơ học viên.' };
  }

  @Delete('students/:id')
  async deleteStudent(@Param('id') studentId: string, @Req() req: Request) {
    requireSameOrigin(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const student = await this.db.student.findUnique({
      where: { id: studentId },
      include: {
        account: { select: { id: true } },
        contacts: { select: { contactPersonId: true } },
        _count: {
          select: {
            enrollments: true,
            pendingFunds: true,
            attendances: true,
            skillAssessments: true,
            waitlistEntries: true,
            consultationNeeds: true,
          },
        },
      },
    });
    if (!student) throw new NotFoundException('Không tìm thấy hồ sơ học viên.');

    const hasActivity =
      Boolean(student.account) ||
      student._count.enrollments > 0 ||
      student._count.pendingFunds > 0 ||
      student._count.attendances > 0 ||
      student._count.skillAssessments > 0 ||
      student._count.waitlistEntries > 0 ||
      student._count.consultationNeeds > 0;
    if (hasActivity) {
      throw new ConflictException('Hồ sơ học viên đã phát sinh giao dịch hoặc tài khoản nên không thể xóa hoàn tác.');
    }

    await this.db.$transaction(async (tx) => {
      await tx.actionTask.deleteMany({ where: { studentId: student.id } });
      await tx.studentContact.deleteMany({ where: { studentId: student.id } });
      await tx.student.delete({ where: { id: student.id } });
      for (const link of student.contacts) {
        const remaining = await tx.studentContact.count({ where: { contactPersonId: link.contactPersonId } });
        if (remaining === 0) {
          await tx.contactPerson.delete({ where: { id: link.contactPersonId } });
        }
      }
      await writeAudit(tx, actor, 'DELETE_STUDENT', 'Student', student.id, `Xóa hồ sơ học viên ${student.fullName} (${student.studentCode})`);
    });

    return { deleted: true, id: student.id };
  }

  @Get('waitlist')
  async listWaitlistAndConsultations(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const [consultations, waitlist] = await Promise.all([
      this.db.consultationNeed.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          student: {
            include: { contacts: { include: { contactPerson: true }, take: 1 } },
          },
        },
      }),
      this.db.waitlistEntry.findMany({
        orderBy: { requestedAt: 'asc' },
        include: {
          student: {
            include: { contacts: { include: { contactPerson: true }, take: 1 } },
          },
          courseClass: { include: { program: true } },
        },
      }),
    ]);

    return {
      consultations: consultations.map((c) => ({
        id: c.id,
        studentId: c.studentId,
        studentCode: c.student.studentCode,
        studentName: c.student.fullName,
        phoneNumber: c.student.contacts[0]?.contactPerson.phoneNumber ?? '',
        subjectCode: c.subjectCode,
        desiredLevel: c.desiredLevel,
        preferredTimeSlot: c.preferredTimeSlot,
        notes: c.notes,
        status: c.status,
        createdAt: c.createdAt,
      })),
      waitlist: waitlist.map((w, idx) => ({
        id: w.id,
        queueOrder: idx + 1,
        studentId: w.studentId,
        studentCode: w.student.studentCode,
        studentName: w.student.fullName,
        phoneNumber: w.student.contacts[0]?.contactPerson.phoneNumber ?? '',
        classId: w.classId,
        classCode: w.courseClass.classCode,
        className: w.courseClass.name,
        programName: w.courseClass.program.name,
        status: w.status,
        skipReason: w.skipReason,
        requestedAt: w.requestedAt,
      })),
    };
  }

  @Post('waitlist')
  async addWaitlist(@Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const studentId = typeof body.studentId === 'string' ? body.studentId : '';
    const classId = typeof body.classId === 'string' ? body.classId : '';
    if (!studentId || !classId) throw new BadRequestException('Cần chọn học viên và lớp muốn chờ.');

    const entry = await this.db.waitlistEntry.create({
      data: { studentId, classId, status: 'WAITING' },
    });
    await writeAudit(this.db, actor, 'ADD_WAITLIST', 'WaitlistEntry', entry.id, `Đưa học viên vào danh sách chờ lớp`);
    return { entry };
  }

  @Patch('waitlist/:id')
  async updateWaitlist(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const status = typeof body.status === 'string' ? body.status : undefined;
    const skipReason = typeof body.skipReason === 'string' ? body.skipReason.trim() : undefined;
    const updated = await this.db.waitlistEntry.update({
      where: { id },
      data: {
        ...(status ? { status: status as 'WAITING' | 'CONTACTED' | 'ENROLLED' | 'SKIPPED' | 'CLOSED' } : {}),
        ...(skipReason !== undefined ? { skipReason } : {}),
      },
    });
    return { entry: updated };
  }

  @Patch('consultations/:id')
  async updateConsultation(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const status = typeof body.status === 'string' ? body.status : 'CONTACTED';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : undefined;
    const updated = await this.db.consultationNeed.update({
      where: { id },
      data: { status, ...(notes !== undefined ? { notes } : {}) },
    });
    return { consultation: updated };
  }

  @Get('enrollments/preview')
  async previewEnrollment(
    @Req() req: Request,
    @Query('studentId') studentId = '',
    @Query('classId') classId = '',
  ) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    if (!studentId || !classId) {
      throw new BadRequestException('Cần chọn học viên và lớp học.');
    }

    const [student, courseClass, existingEnrollment, seatSummary] = await Promise.all([
      this.db.student.findUnique({ where: { id: studentId }, include: { contacts: { include: { contactPerson: true }, take: 1 } } }),
      this.db.courseClass.findUnique({
        where: { id: classId },
        include: {
          program: { include: { subject: true } },
          sessions: { where: { status: 'SCHEDULED', isPrivateMakeupSession: false }, orderBy: { startTime: 'asc' } },
        },
      }),
      this.db.enrollment.findUnique({ where: { studentId_classId: { studentId, classId } } }),
      this.rules.getClassSeatSummary(this.db, classId),
    ]);

    if (!student || !courseClass) throw new NotFoundException('Không tìm thấy học viên hoặc lớp học.');

    let conflictMsg: string | null = null;
    for (const sess of courseClass.sessions) {
      const hit = await this.rules.findStudentScheduleConflict(this.db, studentId, sess.startTime, sess.endTime);
      if (hit) {
        conflictMsg = `Buổi ${sess.sessionNumber}: ${hit}`;
        break;
      }
    }

    const tuition = toNum(courseClass.committedTuitionFee);
    const checks = [
      {
        key: 'classStatus',
        label: 'Lớp ở trạng thái Đang tuyển sinh',
        passed: courseClass.status === 'ENROLLING',
        detail: courseClass.status === 'ENROLLING' ? 'Sẵn sàng tiếp nhận ghi danh trước khai giảng.' : `Trạng thái hiện tại: ${courseClass.status}`,
      },
      {
        key: 'duplicateEnrollment',
        label: 'Chưa ghi danh lớp này trước đó',
        passed: !existingEnrollment || existingEnrollment.status !== 'ACTIVE',
        detail: existingEnrollment?.status === 'ACTIVE' ? `Đã ghi danh (${existingEnrollment.enrollmentCode}).` : 'Hợp lệ.',
      },
      {
        key: 'remainingSeats',
        label: 'Còn chỗ trống trên toàn bộ lịch học',
        passed: seatSummary.minRemainingSeats > 0,
        detail:
          seatSummary.minRemainingSeats > 0
            ? `Còn ${seatSummary.minRemainingSeats} chỗ (${seatSummary.regularCount}/${seatSummary.effectiveCapacity} học viên).`
            : 'Lớp đã hết chỗ trống (0 chỗ còn lại).',
      },
      {
        key: 'scheduleConflict',
        label: 'Không trùng lịch cá nhân của học viên',
        passed: !conflictMsg,
        detail: conflictMsg ?? 'Không xung đột với các lớp/lịch bù hiện có.',
      },
      {
        key: 'fullTuitionRequired',
        label: 'Thu đủ học phí trọn khóa một lần',
        passed: true,
        detail: `Mức cam kết: ${tuition.toLocaleString('vi-VN')} ₫ (${courseClass.committedSessionsCount} buổi).`,
      },
    ];

    return {
      student: {
        id: student.id,
        studentCode: student.studentCode,
        fullName: student.fullName,
        payerSuggestion: student.contacts[0]?.contactPerson.fullName ?? student.fullName,
      },
      courseClass: {
        id: courseClass.id,
        classCode: courseClass.classCode,
        name: courseClass.name,
        deliveryMode: courseClass.deliveryMode,
        classType: courseClass.classType,
        status: courseClass.status,
        committedTuitionFee: tuition,
        committedSessionsCount: courseClass.committedSessionsCount,
        startDate: courseClass.startDate,
      },
      seatSummary,
      checks,
      canEnrollCleanly: checks.every((c) => c.passed),
    };
  }

  @Post('enrollments/confirm')
  @HttpCode(201)
  async confirmEnrollment(@Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const studentId = typeof body.studentId === 'string' ? body.studentId : '';
    const classId = typeof body.classId === 'string' ? body.classId : '';
    const payerName = typeof body.payerName === 'string' ? body.payerName.trim() : '';
    const receivedAmount = Number(body.receivedAmount ?? 0);
    const paymentMethod = body.paymentMethod === 'BANK_TRANSFER' ? 'BANK_TRANSFER' : 'CASH';
    const bankReference = typeof body.bankReference === 'string' && body.bankReference.trim() ? body.bankReference.trim().toUpperCase() : null;
    const idempotencyKey =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
        ? body.idempotencyKey.trim()
        : `enr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    if (!studentId || !classId || !payerName || receivedAmount <= 0) {
      throw new BadRequestException('Vui lòng nhập đủ học viên, lớp, người nộp và số tiền thực nhận.');
    }
    if (paymentMethod === 'BANK_TRANSFER' && !bankReference) {
      throw new BadRequestException('Chuyển khoản ngân hàng bắt buộc nhập mã giao dịch đối soát.');
    }

    const txResult = await this.db.$transaction(async (tx) => {
      // Lock per class to prevent race condition on the last seat
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${classId}))`;

      const [student, courseClass, existingByKey, existingByBank, minNoticeHours, expiryDays] = await Promise.all([
        tx.student.findUnique({ where: { id: studentId } }),
        tx.courseClass.findUnique({
          where: { id: classId },
          include: { sessions: { where: { status: 'SCHEDULED', isPrivateMakeupSession: false } } },
        }),
        tx.receipt.findUnique({
          where: { idempotencyKey },
          include: { enrollment: true, pendingFund: true },
        }),
        bankReference ? tx.receipt.findUnique({ where: { bankReference } }) : Promise.resolve(null),
        this.rules.getNumericParam(tx, 'MIN_LEAVE_NOTICE_HOURS', 24),
        this.rules.getNumericParam(tx, 'MAKEUP_EXPIRY_DAYS', 30),
      ]);

      if (!student || !courseClass) throw new NotFoundException('Không tìm thấy học viên hoặc lớp học.');

      const existingEnrollment = await tx.enrollment.findUnique({
        where: { studentId_classId: { studentId, classId } },
      });
      if (existingEnrollment && existingEnrollment.status === 'ACTIVE' && !existingByKey) {
        throw new BadRequestException('Học viên đã có ghi danh hiệu lực ở lớp này.');
      }

      const seatSummary = await this.rules.getClassSeatSummary(tx, classId);
      let hasConflict = false;
      for (const s of courseClass.sessions) {
        if (await this.rules.findStudentScheduleConflict(tx, studentId, s.startTime, s.endTime)) {
          hasConflict = true;
          break;
        }
      }

      const outcome = this.billing.evaluateEnrollmentConfirmation(
        {
          idempotencyKey,
          studentId,
          classId,
          payerName,
          receivedAmount,
          paymentMethod,
          bankReference: bankReference ?? undefined,
          staffId: actor.staffId!,
        },
        {
          classStatus: courseClass.status,
          committedTuitionFee: toNum(courseClass.committedTuitionFee),
          minRemainingSeatsAcrossAll24Sessions: seatSummary.minRemainingSeats,
          hasScheduleConflictForStudent: hasConflict,
          existingReceiptByIdempotencyKey: existingByKey
            ? {
                receiptCode: existingByKey.receiptCode,
                enrollmentCode: existingByKey.enrollment?.enrollmentCode,
              }
            : undefined,
          existingReceiptByBankReference: existingByBank ? { receiptCode: existingByBank.receiptCode } : undefined,
        },
      );

      if (outcome.outcomeType === 'IDEMPOTENT_REPLAY') {
        return { httpStatus: 200, payload: { ...outcome, receipt: existingByKey, enrollment: existingByKey?.enrollment ?? null } };
      }

      if (outcome.outcomeType === 'DUPLICATE_BANK_REFERENCE_REJECTED') {
        return { httpStatus: 409, payload: outcome };
      }

      if (outcome.outcomeType === 'MOVED_TO_PENDING_FUND') {
        const receiptCode = await this.rules.nextSequentialCode(tx, 'PT');
        const receipt = await tx.receipt.create({
          data: {
            receiptCode,
            enrollmentId: null,
            payerName,
            amount: receivedAmount,
            paymentMethod,
            bankReference,
            idempotencyKey,
            createdByStaffId: actor.staffId!,
          },
        });
        const pendingFund = await tx.pendingFund.create({
          data: {
            receiptId: receipt.id,
            studentId,
            originalAmount: receivedAmount,
            remainingBalance: receivedAmount,
            reason: outcome.pendingFundReason,
            status: 'PENDING',
          },
        });
        await tx.actionTask.create({
          data: {
            taskType: 'PENDING_FUND_FOLLOWUP',
            studentId,
            referenceCode: receiptCode,
            title: `Xử lý tiền chờ ${receivedAmount.toLocaleString('vi-VN')} ₫ · ${student.fullName}`,
            description: outcome.pendingFundReason,
            assignedStaffId: actor.staffId!,
            dueAt: new Date(Date.now() + 2 * 24 * 3600_000),
          },
        });
        await writeAudit(
          tx,
          actor,
          'ENROLLMENT_TO_PENDING_FUND',
          'PendingFund',
          pendingFund.id,
          `Chuyển ${receivedAmount.toLocaleString('vi-VN')} ₫ (${receiptCode}) vào Tiền chờ xử lý cho ${student.fullName}: ${outcome.pendingFundReason}`,
        );
        return { httpStatus: 201, payload: { ...outcome, receipt, pendingFund } };
      }

      if (hasConflict) {
        throw new BadRequestException('Học viên bị trùng lịch học cá nhân với lớp này.');
      }

      const enrollmentCode = await this.rules.nextSequentialCode(tx, 'GD');
      const receiptCode = await this.rules.nextSequentialCode(tx, 'PT');
      const enrollment = await tx.enrollment.create({
        data: {
          enrollmentCode,
          studentId,
          classId,
          status: 'ACTIVE',
          agreedTuitionFee: toNum(courseClass.committedTuitionFee),
          appliedMinLeaveNoticeHours: minNoticeHours,
          appliedMakeupExpiryDays: expiryDays,
          idempotencyKey,
        },
      });
      const receipt = await tx.receipt.create({
        data: {
          receiptCode,
          enrollmentId: enrollment.id,
          payerName,
          amount: receivedAmount,
          paymentMethod,
          bankReference,
          idempotencyKey,
          createdByStaffId: actor.staffId!,
        },
      });
      await tx.waitlistEntry.updateMany({
        where: { studentId, classId, status: { in: ['WAITING', 'CONTACTED'] } },
        data: { status: 'ENROLLED' },
      });
      await writeAudit(
        tx,
        actor,
        'CONFIRM_ENROLLMENT_AND_RECEIPT',
        'Enrollment',
        enrollment.id,
        `Ghi danh ${student.fullName} vào ${courseClass.classCode} (${enrollmentCode}) · Phiếu thu ${receiptCode}`,
      );

      return {
        httpStatus: 201,
        payload: { ...outcome, enrollment, receipt },
      };
    });

    if (txResult.httpStatus === 409) {
      throw new ConflictException(txResult.payload);
    }
    return txResult.payload;
  }

  @Get('receipts')
  async listReceipts(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const receipts = await this.db.receipt.findMany({
      orderBy: { issuedAt: 'desc' },
      include: {
        createdByStaff: { select: { fullName: true } },
        pendingFund: { select: { id: true, status: true } },
        enrollment: {
          include: {
            student: { select: { studentCode: true, fullName: true } },
            courseClass: { select: { classCode: true, name: true, deliveryMode: true, committedSessionsCount: true } },
          },
        },
      },
    });

    return {
      receipts: receipts.map((r) => ({
        id: r.id,
        receiptCode: r.receiptCode,
        payerName: r.payerName,
        amount: toNum(r.amount),
        paymentMethod: r.paymentMethod,
        bankReference: r.bankReference,
        issuedAt: r.issuedAt,
        staffName: r.createdByStaff.fullName,
        enrollmentCode: r.enrollment?.enrollmentCode ?? null,
        studentName: r.enrollment?.student.fullName ?? null,
        studentCode: r.enrollment?.student.studentCode ?? null,
        classCode: r.enrollment?.courseClass.classCode ?? null,
        className: r.enrollment?.courseClass.name ?? null,
        pendingFundStatus: r.pendingFund?.status ?? null,
      })),
    };
  }

  @Get('pending-funds')
  async listPendingFunds(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const funds = await this.db.pendingFund.findMany({
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
      include: {
        student: { select: { id: true, studentCode: true, fullName: true } },
        receipt: { select: { id: true, receiptCode: true, paymentMethod: true, bankReference: true, issuedAt: true } },
      },
    });

    return {
      pendingFunds: funds.map((f) => ({
        id: f.id,
        studentId: f.studentId,
        studentCode: f.student.studentCode,
        studentName: f.student.fullName,
        receiptCode: f.receipt.receiptCode,
        paymentMethod: f.receipt.paymentMethod,
        bankReference: f.receipt.bankReference,
        issuedAt: f.receipt.issuedAt,
        originalAmount: toNum(f.originalAmount),
        remainingBalance: toNum(f.remainingBalance),
        reason: f.reason,
        status: f.status,
      })),
    };
  }

  @Post('pending-funds/:id/allocate')
  async allocatePendingFund(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const targetClassId = typeof body.classId === 'string' ? body.classId : '';
    if (!targetClassId) throw new BadRequestException('Cần chọn lớp để phân bổ khoản tiền chờ.');

    const result = await this.db.$transaction(async (tx) => {
      await lockPendingFund(tx, id);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${targetClassId}))`;

      const [pf, courseClass, minNoticeHours, expiryDays] = await Promise.all([
        tx.pendingFund.findUnique({ where: { id }, include: { student: true, receipt: true } }),
        tx.courseClass.findUnique({
          where: { id: targetClassId },
          include: { sessions: { where: { status: 'SCHEDULED', isPrivateMakeupSession: false }, orderBy: { startTime: 'asc' } } },
        }),
        this.rules.getNumericParam(tx, 'MIN_LEAVE_NOTICE_HOURS', 24),
        this.rules.getNumericParam(tx, 'MAKEUP_EXPIRY_DAYS', 30),
      ]);
      if (!pf || pf.status !== 'PENDING') throw new BadRequestException('Khoản tiền chờ không còn ở trạng thái Chờ xử lý.');
      if (!courseClass || courseClass.status !== 'ENROLLING') throw new BadRequestException('Lớp đích không ở trạng thái Đang tuyển sinh.');

      const tuition = toNum(courseClass.committedTuitionFee);
      const balanceBefore = toNum(pf.remainingBalance);
      if (balanceBefore < tuition) {
        throw new BadRequestException(`Số dư tiền chờ (${balanceBefore.toLocaleString('vi-VN')} ₫) nhỏ hơn học phí lớp (${tuition.toLocaleString('vi-VN')} ₫).`);
      }

      const existing = await tx.enrollment.findUnique({
        where: { studentId_classId: { studentId: pf.studentId, classId: targetClassId } },
      });
      if (existing && existing.status === 'ACTIVE') {
        throw new BadRequestException('Học viên đã ghi danh lớp đích này.');
      }

      for (const s of courseClass.sessions) {
        const hit = await this.rules.findStudentScheduleConflict(tx, pf.studentId, s.startTime, s.endTime);
        if (hit) {
          throw new BadRequestException(`Không thể phân bổ do trùng lịch học viên (Buổi ${s.sessionNumber}: ${hit}).`);
        }
      }

      const seat = await this.rules.getClassSeatSummary(tx, targetClassId);
      if (seat.minRemainingSeats <= 0) {
        throw new ConflictException('Lớp đích vừa hết chỗ trống, vui lòng chọn lớp khác.');
      }

      const enrollmentCode = await this.rules.nextSequentialCode(tx, 'GD');
      const enrollment = await tx.enrollment.create({
        data: {
          enrollmentCode,
          studentId: pf.studentId,
          classId: targetClassId,
          status: 'ACTIVE',
          agreedTuitionFee: tuition,
          appliedMinLeaveNoticeHours: minNoticeHours,
          appliedMakeupExpiryDays: expiryDays,
          idempotencyKey: `pf-alloc-${pf.id}`,
        },
      });
      // Link existing receipt without creating a duplicate receipt (prevents double-counting revenue)
      await tx.receipt.update({
        where: { id: pf.receiptId },
        data: { enrollmentId: enrollment.id },
      });
      const remainingAfter = Math.max(0, balanceBefore - tuition);
      const updatedPf = await tx.pendingFund.update({
        where: { id: pf.id },
        data: {
          remainingBalance: remainingAfter,
          status: remainingAfter > 0 ? 'PENDING' : 'ALLOCATED',
        },
      });
      if (remainingAfter === 0) {
        await resolvePendingFundTasks(
          tx, pf.receipt.receiptCode, pf.studentId,
          `Đã phân bổ sang lớp ${courseClass.classCode} (${enrollmentCode}).`,
        );
      }
      await writeAudit(
        tx,
        actor,
        'ALLOCATE_PENDING_FUND',
        'PendingFund',
        pf.id,
        `Phân bổ ${tuition.toLocaleString('vi-VN')} ₫ từ ${pf.receipt.receiptCode} cho ${pf.student.fullName} vào lớp ${courseClass.classCode} (${enrollmentCode})`,
      );
      return { enrollment, pendingFund: updatedPf, remainingAfter, tuition };
    });

    return {
      enrollment: result.enrollment,
      pendingFund: result.pendingFund,
      message:
        result.remainingAfter > 0
          ? `Đã phân bổ ${result.tuition.toLocaleString('vi-VN')} ₫ vào lớp mới; còn dư ${result.remainingAfter.toLocaleString('vi-VN')} ₫ trong Tiền chờ xử lý.`
          : 'Đã phân bổ tiền chờ thành ghi danh hợp lệ mà không tạo trùng phiếu thu.',
    };
  }

  @Post('pending-funds/:id/request-refund')
  async requestRefund(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const pf = await this.db.pendingFund.findUnique({ where: { id }, include: { student: true, receipt: true } });
    if (!pf || pf.status !== 'PENDING') throw new BadRequestException('Khoản tiền chờ không hợp lệ để trình duyệt hoàn trả.');

    const reason = typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : 'Đề nghị hoàn trả khoản tiền chờ theo yêu cầu phụ huynh';
    const existingApproval = await this.db.approvalRequest.findFirst({
      where: { approvalType: 'PENDING_FUND_REFUND', referenceId: pf.id, status: 'PENDING' },
    });
    if (existingApproval) throw new BadRequestException('Khoản tiền chờ này đã có yêu cầu hoàn trả đang chờ Quản lý duyệt.');

    const reqCreated = await this.db.approvalRequest.create({
      data: {
        approvalType: 'PENDING_FUND_REFUND',
        referenceId: pf.id,
        requestedById: actor.staffId!,
        reason,
        beforeSnapshot: JSON.stringify({
          receiptCode: pf.receipt.receiptCode,
          studentName: pf.student.fullName,
          remainingBalance: toNum(pf.remainingBalance),
          status: pf.status,
        }),
        proposedSnapshot: JSON.stringify({
          receiptCode: pf.receipt.receiptCode,
          studentName: pf.student.fullName,
          refundAmount: toNum(pf.remainingBalance),
          status: 'REFUNDED',
        }),
      },
    });
    await writeAudit(this.db, actor, 'REQUEST_PENDING_FUND_REFUND', 'ApprovalRequest', reqCreated.id, `Trình duyệt hoàn trả ${pf.receipt.receiptCode}`);
    return { approval: reqCreated, message: 'Đã gửi yêu cầu hoàn trả lên Trung tâm Phê duyệt của Quản lý.' };
  }
}
