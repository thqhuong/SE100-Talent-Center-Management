import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { requireJsonMutation, requireRoles, toNum, writeAudit } from '../../auth/auth.helpers';
import { AuthService } from '../../auth/auth.service';
import { encodePassword } from '../../auth/password';
import { DatabaseService } from '../../database.service';
import { lockPendingFund, resolvePendingFundTasks } from '../enrollment-billing/pending-fund-workflow';

@Controller()
export class GovernanceController {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Get('parameters')
  async listParameters(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);
    const parameters = await this.db.systemParameter.findMany({ orderBy: { paramOrder: 'asc' } });
    return { parameters };
  }

  @Patch('parameters/:id')
  async updateParameter(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const expectedValue = typeof body.expectedValue === 'string' ? body.expectedValue.trim() : '';
    const shortRule = typeof body.shortRule === 'string' ? body.shortRule.trim() : undefined;
    const effectiveFromRaw = typeof body.effectiveFrom === 'string' ? body.effectiveFrom : undefined;

    if (!expectedValue) throw new BadRequestException('Giá trị tham số không được để trống.');

    const existing = await this.db.systemParameter.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy tham số nghiệp vụ.');

    const updated = await this.db.systemParameter.update({
      where: { id },
      data: {
        expectedValue,
        ...(shortRule ? { shortRule } : {}),
        ...(effectiveFromRaw ? { effectiveFrom: new Date(effectiveFromRaw) } : {}),
        updatedByStaffId: actor.staffId!,
      },
    });
    await writeAudit(
      this.db,
      actor,
      'UPDATE_PARAMETER',
      'SystemParameter',
      updated.id,
      `Cập nhật tham số #${updated.paramOrder} (${updated.paramName}): "${existing.expectedValue}" → "${updated.expectedValue}"`,
    );
    return { parameter: updated, message: 'Đã lưu cấu hình tham số và ghi nhật ký hiệu lực.' };
  }

  @Get('tasks')
  async listTasks(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    const tasks = await this.db.actionTask.findMany({
      where: actor.role === 'TEACHER' ? { assignedStaffId: actor.staffId! } : undefined,
      orderBy: [{ status: 'asc' }, { dueAt: 'asc' }],
      include: {
        student: {
          select: {
            studentCode: true,
            fullName: true,
            contacts: { include: { contactPerson: true }, take: 1 },
          },
        },
        assignedStaff: { select: { id: true, fullName: true } },
      },
    });

    return {
      tasks: tasks.map((t) => ({
        id: t.id,
        taskType: t.taskType,
        referenceCode: t.referenceCode,
        title: t.title,
        description: t.description,
        status: t.status,
        latestContactResult: t.latestContactResult,
        dueAt: t.dueAt,
        createdAt: t.createdAt,
        assignedStaffId: t.assignedStaffId,
        assignedStaffName: t.assignedStaff.fullName,
        studentName: t.student?.fullName ?? null,
        studentCode: t.student?.studentCode ?? null,
        contactPhone: t.student?.contacts[0]?.contactPerson.phoneNumber ?? null,
      })),
    };
  }

  @Patch('tasks/:id')
  async updateTask(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    const status =
      body.status === 'OPEN' || body.status === 'IN_PROGRESS' || body.status === 'RESOLVED' ? body.status : undefined;
    const latestContactResult =
      typeof body.latestContactResult === 'string' ? body.latestContactResult.trim() : undefined;

    const updated = await this.db.actionTask.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(latestContactResult !== undefined ? { latestContactResult } : {}),
      },
    });
    await writeAudit(this.db, actor, 'UPDATE_ACTION_TASK', 'ActionTask', updated.id, `Cập nhật việc "${updated.title}" → ${updated.status}`);
    return { task: updated };
  }

  @Get('approvals')
  async listApprovals(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    const approvals = await this.db.approvalRequest.findMany({
      where: actor.role === 'TEACHER' ? { requestedById: actor.staffId! } : undefined,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: {
        requestedBy: { select: { fullName: true, role: true } },
        reviewedBy: { select: { fullName: true } },
      },
    });

    return {
      approvals: approvals.map((a) => ({
        id: a.id,
        approvalType: a.approvalType,
        referenceId: a.referenceId,
        reason: a.reason,
        beforeSnapshot: a.beforeSnapshot,
        proposedSnapshot: a.proposedSnapshot,
        status: a.status,
        reviewerNote: a.reviewerNote,
        createdAt: a.createdAt,
        reviewedAt: a.reviewedAt,
        requestedByName: a.requestedBy.fullName,
        requestedByRole: a.requestedBy.role,
        reviewedByName: a.reviewedBy?.fullName ?? null,
      })),
    };
  }

  @Post('approvals/:id/decision')
  async decideApproval(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const decision = body.decision === 'REJECTED' ? 'REJECTED' : body.decision === 'APPROVED' ? 'APPROVED' : null;
    const reviewerNote = typeof body.reviewerNote === 'string' ? body.reviewerNote.trim() : '';
    if (!decision) throw new BadRequestException('Cần chọn Phê duyệt (APPROVED) hoặc Từ chối (REJECTED).');

    const result = await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'approval:' + id}))`;
      const approval = await tx.approvalRequest.findUnique({ where: { id } });
      if (!approval) throw new NotFoundException('Không tìm thấy yêu cầu phê duyệt.');
      if (approval.status !== 'PENDING') {
        throw new BadRequestException('Yêu cầu này đã được xử lý trước đó.');
      }

      let effectSummary = '';
      if (decision === 'APPROVED') {
        const targetKey = `approval-target:${approval.approvalType}:${approval.referenceId}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${targetKey}))`;
        const before = approval.beforeSnapshot ? (JSON.parse(approval.beforeSnapshot) as Record<string, unknown>) : {};
        const proposed = approval.proposedSnapshot ? (JSON.parse(approval.proposedSnapshot) as Record<string, unknown>) : {};

        if (approval.approvalType === 'POST_LOCK_ATTENDANCE_EDIT') {
          const att = await tx.attendance.findUnique({
            where: { id: approval.referenceId },
            include: { student: true },
          });
          if (!att || (before.status !== undefined && before.status !== att.status) ||
              (before.note !== undefined && before.note !== att.note)) {
            throw new ConflictException('Điểm danh đã thay đổi. Hãy kiểm tra lại đề nghị.');
          }
          const nextStatus = proposed.status === 'PRESENT' ? 'PRESENT' : 'ABSENT';
          await tx.attendance.update({
            where: { id: att.id },
            data: {
              status: nextStatus,
              note: typeof proposed.note === 'string' ? proposed.note : att.note,
            },
          });
          // Revoke unused makeup right when ABSENT -> PRESENT!
          if (att.status === 'ABSENT' && nextStatus === 'PRESENT') {
            const mr = await tx.makeupRight.findUnique({
              where: {
                enrollmentId_originalSessionId: {
                  enrollmentId: att.enrollmentId,
                  originalSessionId: att.sessionId,
                },
              },
            });
            if (mr && (mr.status === 'PENDING_SLOT' || mr.status === 'SCHEDULED')) {
              await tx.makeupBooking.updateMany({
                where: { makeupRightId: mr.id, status: 'CONFIRMED' },
                data: { status: 'RELEASED' },
              });
              await tx.makeupRight.update({
                where: { id: mr.id },
                data: {
                  status: 'REVOKED',
                  revocationOrExtensionReason: `Thu hồi tự động do Quản lý duyệt sửa điểm danh từ Vắng sang Có mặt (${reviewerNote || 'đã kiểm tra lại'}).`,
                },
              });
              effectSummary = `Đã cập nhật điểm danh ${att.student.fullName} sang Có mặt và thu hồi quyền học bù chưa dùng.`;
            } else {
              effectSummary = `Đã cập nhật điểm danh ${att.student.fullName} sang Có mặt.`;
            }
          }
        } else if (approval.approvalType === 'POST_LOCK_ASSESSMENT_EDIT') {
          const sa = await tx.skillAssessment.findUnique({ where: { id: approval.referenceId } });
          if (!sa || (before.level !== undefined && before.level !== sa.level) ||
              (before.comment !== undefined && before.comment !== sa.comment)) {
            throw new ConflictException('Đánh giá kỹ năng đã thay đổi. Hãy kiểm tra lại đề nghị.');
          }
          await tx.skillAssessment.update({
            where: { id: sa.id },
            data: {
              level: (typeof proposed.level === 'string' ? proposed.level : sa.level) as 'NOT_ASSESSED' | 'PRACTICING' | 'ACHIEVED',
              comment: typeof proposed.comment === 'string' ? proposed.comment : sa.comment,
              assessedAt: new Date(),
            },
          });
          effectSummary = 'Đã cập nhật đánh giá kỹ năng sau chốt và lưu lịch sử.';
        } else if (approval.approvalType === 'PENDING_FUND_REFUND') {
          await lockPendingFund(tx, approval.referenceId);
          const pf = await tx.pendingFund.findUnique({
            where: { id: approval.referenceId },
            include: { receipt: { select: { receiptCode: true } } },
          });
          if (!pf || pf.status !== 'PENDING' || toNum(pf.remainingBalance) !== Number(proposed.refundAmount)) {
            throw new ConflictException('Khoản tiền hoặc số dư đã thay đổi. Hãy từ chối yêu cầu này và kiểm tra lại khoản tiền.');
          }
          await tx.pendingFund.update({
            where: { id: pf.id },
            data: { status: 'REFUNDED', remainingBalance: 0, approvedByManagerId: actor.staffId! },
          });
          effectSummary = 'Đã ghi nhận hoàn trả khoản tiền chờ xử lý.';
          await resolvePendingFundTasks(tx, pf.receipt.receiptCode, pf.studentId, effectSummary);
        } else if (approval.approvalType === 'UNDER_MIN_CAPACITY_CLASS') {
          const isEarlyStart = proposed.status === 'ONGOING';
          const updatedClass = await tx.courseClass.updateMany({
            where: { id: approval.referenceId, status: isEarlyStart ? 'ENROLLING' : 'PREPARING' },
            data: { status: isEarlyStart ? 'ONGOING' : 'ENROLLING' },
          });
          if (!updatedClass.count) {
            throw new ConflictException('Trạng thái lớp đã thay đổi. Hãy kiểm tra lại đề nghị.');
          }
          effectSummary = isEarlyStart ? 'Đã duyệt khai giảng sớm.' : 'Đã duyệt cho lớp bắt đầu tuyển sinh.';
        } else if (approval.approvalType === 'MAKEUP_EXPIRY_EXTENSION') {
          const mr = await tx.makeupRight.findUnique({ where: { id: approval.referenceId } });
          if (!mr || (mr.status !== 'PENDING_SLOT' && mr.status !== 'EXPIRED') ||
              (before.expiresAt && before.expiresAt !== mr.expiresAt.toISOString())) {
            throw new ConflictException('Quyền học bù hoặc hạn sử dụng đã thay đổi. Hãy kiểm tra lại đề nghị.');
          }
          const days = Math.max(1, Math.min(30, Number(proposed.extensionDays ?? 7) || 7));
          const nextExpiry = new Date(Math.max(mr.expiresAt.getTime(), Date.now()) + days * 24 * 3600_000);
          await tx.makeupRight.update({
            where: { id: mr.id },
            data: {
              expiresAt: nextExpiry,
              ...(mr.status === 'EXPIRED' ? { status: 'PENDING_SLOT' } : {}),
              revocationOrExtensionReason: reviewerNote || `Quản lý duyệt gia hạn thêm ${days} ngày.`,
            },
          });
          effectSummary = `Đã gia hạn quyền học bù thêm ${days} ngày.`;
        } else if (approval.approvalType === 'LATE_LEAVE_MAKEUP_EXCEPTION') {
          const leave = await tx.leaveRequest.findUnique({
            where: { id: approval.referenceId },
            include: {
              enrollment: { include: { student: true, courseClass: true } },
              originalSession: true,
              makeupRight: true,
            },
          });
          if (!leave || leave.makeupRight) {
            throw new ConflictException('Đơn báo nghỉ đã thay đổi hoặc đã có quyền học bù.');
          }
          const baseTime = Math.max(leave.originalSession.endTime.getTime(), Date.now());
          const expiresAt = new Date(baseTime + leave.enrollment.appliedMakeupExpiryDays * 24 * 3600_000);
          await tx.makeupRight.create({
            data: {
              enrollmentId: leave.enrollmentId,
              originalSessionId: leave.originalSessionId,
              leaveRequestId: leave.id,
              expiresAt,
              status: 'PENDING_SLOT',
              revocationOrExtensionReason: `Cấp ngoại lệ báo nghỉ muộn theo phê duyệt của Quản lý (${reviewerNote || 'ngoại lệ hợp lệ'}).`,
            },
          });
          effectSummary = `Đã duyệt ngoại lệ báo nghỉ muộn và cấp quyền học bù cho ${leave.enrollment.student.fullName}.`;
        }
      }

      const updated = await tx.approvalRequest.update({
        where: { id },
        data: {
          status: decision,
          reviewedById: actor.staffId!,
          reviewerNote: reviewerNote || (decision === 'APPROVED' ? 'Đã phê duyệt.' : 'Từ chối yêu cầu.'),
          reviewedAt: new Date(),
        },
      });

      await writeAudit(
        tx,
        actor,
        `APPROVAL_${decision}`,
        'ApprovalRequest',
        updated.id,
        `${decision === 'APPROVED' ? 'Phê duyệt' : 'Từ chối'} yêu cầu ${updated.approvalType}. ${effectSummary}`.trim(),
      );

      return { approval: updated, effectSummary };
    });

    return result;
  }

  @Get('accounts')
  async listAccounts(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const accounts = await this.db.account.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        staff: { select: { id: true, staffCode: true, fullName: true, role: true, isActive: true, phoneNumber: true } },
        student: {
          select: {
            id: true,
            studentCode: true,
            fullName: true,
            isActive: true,
            enrollments: { where: { status: 'ACTIVE' }, select: { enrollmentCode: true } },
          },
        },
      },
    });

    return {
      accounts: accounts.map((a) => ({
        id: a.id,
        email: a.email,
        mustChangePassword: a.mustChangePassword,
        createdAt: a.createdAt,
        role: a.staff ? a.staff.role : 'STUDENT',
        staffId: a.staff?.id ?? null,
        studentId: a.student?.id ?? null,
        fullName: a.staff?.fullName ?? a.student?.fullName ?? '',
        code: a.staff?.staffCode ?? a.student?.studentCode ?? '',
        isActive: a.staff?.isActive ?? a.student?.isActive ?? false,
        activeEnrollmentsCount: a.student?.enrollments.length ?? null,
      })),
    };
  }

  @Get('teachers/:id')
  async getTeacherDetail(@Param('id') staffId: string, @Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    const staff = await this.db.staffUser.findUnique({
      where: { id: staffId },
      include: {
        account: { select: { id: true, email: true } },
        teacherQualifications: { include: { subject: true } },
        assignedSessions: {
          orderBy: [{ startTime: 'asc' }],
          take: 60,
          include: {
            courseClass: {
              include: {
                program: { include: { subject: true } },
                _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } },
              },
            },
            room: { select: { id: true, roomCode: true, name: true } },
            topic: { select: { topicCode: true, title: true } },
          },
        },
      },
    });
    if (!staff) throw new NotFoundException('Không tìm thấy hồ sơ giảng viên / nhân sự.');

    const classMap = new Map<
      string,
      {
        id: string;
        classCode: string;
        name: string;
        status: string;
        deliveryMode: string;
        subjectCode: string;
        subjectName: string;
        enrolledCount: number;
        sessionsCount: number;
      }
    >();

    for (const s of staff.assignedSessions) {
      const existing = classMap.get(s.courseClass.id);
      if (existing) {
        existing.sessionsCount += 1;
      } else {
        classMap.set(s.courseClass.id, {
          id: s.courseClass.id,
          classCode: s.courseClass.classCode,
          name: s.courseClass.name,
          status: s.courseClass.status,
          deliveryMode: s.courseClass.deliveryMode,
          subjectCode: s.courseClass.program.subject.code,
          subjectName: s.courseClass.program.subject.name,
          enrolledCount: s.courseClass._count.enrollments,
          sessionsCount: 1,
        });
      }
    }

    return {
      teacher: {
        id: staff.id,
        staffCode: staff.staffCode,
        fullName: staff.fullName,
        phoneNumber: staff.phoneNumber,
        role: staff.role,
        isActive: staff.isActive,
        transitionBufferMinutes: staff.transitionBufferMinutes,
        email: staff.account?.email ?? null,
      },
      qualifications: staff.teacherQualifications.map((q) => ({
        id: q.id,
        subjectCode: q.subject.code,
        subjectName: q.subject.name,
        levelName: q.levelName,
      })),
      assignedClasses: Array.from(classMap.values()),
      sessions: staff.assignedSessions.map((s) => ({
        id: s.id,
        classId: s.classId,
        classCode: s.courseClass.classCode,
        className: s.courseClass.name,
        subjectCode: s.courseClass.program.subject.code,
        deliveryMode: s.courseClass.deliveryMode,
        sessionNumber: s.sessionNumber,
        topicTitle: s.topic.title,
        roomId: s.roomId,
        roomName: s.room?.name ?? 'Phòng trực tuyến',
        startTime: s.startTime,
        endTime: s.endTime,
        status: s.status,
      })),
    };
  }

  @Post('accounts/staff')
  async createStaffAccount(@Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
    const role = body.role === 'MANAGER' || body.role === 'ACADEMIC_STAFF' || body.role === 'TEACHER' ? body.role : null;
    const password = typeof body.password === 'string' && body.password.length >= 8 ? body.password : 'HarmonyStaff2026!';

    if (!email || !fullName || !role) {
      throw new BadRequestException('Cần nhập họ tên, email và vai trò hợp lệ.');
    }
    if (await this.db.account.findUnique({ where: { email } })) {
      throw new BadRequestException(`Email ${email} đã có tài khoản.`);
    }

    const passwordHash = await encodePassword(password);
    const prefix = role === 'MANAGER' ? 'QL' : role === 'ACADEMIC_STAFF' ? 'GVU' : 'GV';
    const created = await this.db.$transaction(async (tx) => {
      const staffCount = await tx.staffUser.count();
      const acc = await tx.account.create({
        data: {
          email,
          passwordHash,
          mustChangePassword: true,
          staff: {
            create: {
              staffCode: `${prefix}-${String(staffCount + 1).padStart(2, '0')}`,
              fullName,
              phoneNumber: phoneNumber || null,
              role,
            },
          },
        },
        include: { staff: true },
      });
      await writeAudit(tx, actor, 'CREATE_STAFF_ACCOUNT', 'Account', acc.id, `Cấp tài khoản nhân sự ${fullName} (${role}) · ${email}`);
      return acc;
    });

    return { account: { id: created.id, email: created.email, role: created.staff?.role, fullName: created.staff?.fullName }, temporaryPassword: password };
  }

  @Post('accounts/students/:studentId/provision')
  async provisionStudentAccount(
    @Param('studentId') studentId: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
  ) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF']);

    const student = await this.db.student.findUnique({
      where: { id: studentId },
      include: {
        account: true,
        enrollments: { where: { status: 'ACTIVE' } },
      },
    });
    if (!student) throw new NotFoundException('Không tìm thấy học viên.');
    if (student.account) {
      return {
        alreadyExists: true,
        account: { id: student.account.id, email: student.account.email },
        message: `Học viên đã có tài khoản ${student.account.email}.`,
      };
    }
    if (student.enrollments.length === 0) {
      throw new BadRequestException('Chỉ cấp tài khoản cổng học viên sau khi học viên đã ghi danh hiệu lực.');
    }

    const fallbackSlug = student.studentCode.toLowerCase().replace(/[^a-z0-9]/g, '');
    const email =
      typeof body.email === 'string' && body.email.trim()
        ? body.email.trim().toLowerCase()
        : `${fallbackSlug}@student.harmony.test`;
    const password =
      typeof body.password === 'string' && body.password.length >= 8 ? body.password : 'HarmonyDemo2026!';

    if (await this.db.account.findUnique({ where: { email } })) {
      throw new BadRequestException(`Email ${email} đã được sử dụng.`);
    }

    const passwordHash = await encodePassword(password);
    const acc = await this.db.account.create({
      data: {
        email,
        passwordHash,
        studentId: student.id,
        mustChangePassword: true,
      },
    });
    await writeAudit(
      this.db,
      actor,
      'PROVISION_STUDENT_ACCOUNT',
      'Account',
      acc.id,
      `Cấp tài khoản cổng học viên cho ${student.fullName} (${student.studentCode}) · ${email}`,
    );

    return {
      alreadyExists: false,
      account: { id: acc.id, email: acc.email, studentCode: student.studentCode, fullName: student.fullName },
      temporaryPassword: password,
      message: `Đã cấp tài khoản ${email} cho học viên ${student.fullName}.`,
    };
  }

  @Patch('accounts/:id/status')
  async toggleAccountStatus(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const isActive = Boolean(body.isActive);
    const acc = await this.db.account.findUnique({ where: { id }, include: { staff: true, student: true } });
    if (!acc) throw new NotFoundException('Không tìm thấy tài khoản.');
    if (acc.id === actor.id && !isActive) {
      throw new BadRequestException('Không thể tự khóa tài khoản Quản lý đang đăng nhập.');
    }

    await this.db.$transaction(async (tx) => {
      if (acc.staffId) await tx.staffUser.update({ where: { id: acc.staffId }, data: { isActive } });
      if (acc.studentId) await tx.student.update({ where: { id: acc.studentId }, data: { isActive } });
      if (!isActive) await tx.authSession.deleteMany({ where: { accountId: acc.id } });
      await writeAudit(tx, actor, 'TOGGLE_ACCOUNT_STATUS', 'Account', acc.id, `${isActive ? 'Kích hoạt' : 'Khóa'} tài khoản ${acc.email}`);
    });
    return { id: acc.id, isActive };
  }

  @Get('audit-logs')
  async listAuditLogs(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);
    const logs = await this.db.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { logs };
  }
}
