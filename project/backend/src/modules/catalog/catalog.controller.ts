import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { requireJsonMutation, requireRoles, toNum, writeAudit } from '../../auth/auth.helpers';
import { AuthService, requireSameOrigin } from '../../auth/auth.service';
import { DatabaseService } from '../../database.service';

@Controller()
export class CatalogController {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @Get('health')
  async health() {
    try {
      await this.db.$queryRaw`SELECT 1`;
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException('Cơ sở dữ liệu chưa sẵn sàng.');
    }
  }

  @Get('public/programs')
  async publicPrograms() {
    const programs = await this.db.program.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
      include: {
        subject: { select: { code: true, name: true, requiresIndividualInstrument: true } },
        topics: {
          orderBy: { sessionOrder: 'asc' },
          take: 6,
          select: { id: true, sessionOrder: true, topicCode: true, title: true, objective: true },
        },
        skillReferences: {
          where: { isActive: true },
          orderBy: { displayOrder: 'asc' },
          select: { id: true, skillCode: true, skillName: true, referencePiece: true },
        },
        classes: {
          where: { status: { in: ['ENROLLING', 'ONGOING'] } },
          select: {
            id: true,
            classCode: true,
            name: true,
            deliveryMode: true,
            classType: true,
            status: true,
            maxCapacity: true,
            startDate: true,
            committedTuitionFee: true,
            enrollments: { where: { status: 'ACTIVE' }, select: { id: true } },
          },
        },
      },
    });

    return {
      programs: programs.map((p) => {
        const defaultGroupTuition = toNum(p.defaultGroupTuition);
        const defaultOneOnOneTuition = toNum(p.defaultOneOnOneTuition);
        const isDedicatedOneOnOne = p.code.endsWith('-11') || p.name.includes('1:1');
        const supportedClassTypes: Array<'GROUP' | 'ONE_ON_ONE'> = isDedicatedOneOnOne
          ? ['ONE_ON_ONE']
          : [
              ...(defaultGroupTuition > 0 ? (['GROUP'] as const) : []),
              ...(defaultOneOnOneTuition > 0 ? (['ONE_ON_ONE'] as const) : []),
            ];
        return {
          id: p.id,
          code: p.code,
          name: p.name,
          subject: p.subject.name,
          subjectCode: p.subject.code,
          requiresIndividualInstrument: p.subject.requiresIndividualInstrument,
          level: p.levelName,
          description: p.objective ?? '',
          deliveryModes: p.deliveryModes,
          supportedClassTypes: supportedClassTypes.length > 0 ? supportedClassTypes : ['GROUP'],
          defaultSessionsCount: p.defaultSessionsCount,
          defaultDurationMinutes: p.defaultDurationMinutes,
          defaultGroupTuition,
          defaultOneOnOneTuition,
          topics: p.topics,
          skills: p.skillReferences,
          openClasses: p.classes.map((c) => ({
            id: c.id,
            classCode: c.classCode,
            name: c.name,
            deliveryMode: c.deliveryMode,
            classType: c.classType,
            status: c.status,
            startDate: c.startDate,
            tuitionFee: toNum(c.committedTuitionFee),
            occupiedSeats: c.enrollments.length,
            maxCapacity: c.maxCapacity,
          })),
        };
      }),
    };
  }

  @Post('public/consultations')
  @HttpCode(201)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  async submitConsultation(@Body() body: Record<string, unknown>, @Req() req: Request) {
    requireSameOrigin(req);
    if (!req.is('application/json')) {
      throw new BadRequestException('Cần gửi dữ liệu JSON.');
    }
    const studentName = typeof body.studentName === 'string' ? body.studentName.trim() : '';
    const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
    const contactName = typeof body.contactName === 'string' ? body.contactName.trim() : studentName;
    const subjectCode = typeof body.subjectCode === 'string' ? body.subjectCode.trim().toUpperCase() : '';
    const desiredLevel = typeof body.desiredLevel === 'string' ? body.desiredLevel.trim() : 'Cơ bản';
    const preferredTimeSlot = typeof body.preferredTimeSlot === 'string' ? body.preferredTimeSlot.trim() : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

    if (studentName.length < 2 || phoneNumber.length < 8 || !subjectCode) {
      throw new BadRequestException('Vui lòng nhập họ tên học viên, số điện thoại liên hệ và bộ môn quan tâm.');
    }

    const result = await this.db.$transaction(async (tx) => {
      const existingContact = await tx.contactPerson.findFirst({
        where: { phoneNumber },
        include: { studentLinks: { include: { student: true }, take: 1 } },
      });

      let student = existingContact?.studentLinks[0]?.student ?? null;
      if (!student) {
        const suffix = String(Date.now()).slice(-5);
        student = await tx.student.create({
          data: {
            studentCode: `TV-${suffix}`,
            fullName: studentName,
            learningNotes: notes || null,
          },
        });
        const cp = existingContact ?? (await tx.contactPerson.create({ data: { fullName: contactName || studentName, phoneNumber } }));
        await tx.studentContact.create({
          data: {
            studentId: student.id,
            contactPersonId: cp.id,
            relationship: contactName && contactName !== studentName ? 'Phụ huynh / Người liên hệ' : 'Bản thân',
            isPrimary: true,
          },
        });
      }

      const need = await tx.consultationNeed.create({
        data: {
          studentId: student.id,
          subjectCode,
          desiredLevel: desiredLevel || null,
          preferredTimeSlot: preferredTimeSlot || null,
          notes: notes || null,
          status: 'CONSULTING',
        },
      });

      return { need, student };
    });

    return {
      consultation: {
        id: result.need.id,
        studentCode: result.student.studentCode,
        studentName: result.student.fullName,
        subjectCode: result.need.subjectCode,
        status: result.need.status,
      },
      message: 'Harmony đã tiếp nhận nhu cầu tư vấn. Giáo vụ sẽ liên hệ qua số điện thoại của bạn trong giờ làm việc.',
    };
  }

  @Get('catalog/overview')
  async catalogOverview(@Req() req: Request) {
    await this.auth.actor(req);
    const [subjects, programs, teachers] = await Promise.all([
      this.db.subject.findMany({ orderBy: { code: 'asc' } }),
      this.db.program.findMany({
        orderBy: { code: 'asc' },
        include: {
          subject: true,
          topics: { orderBy: { sessionOrder: 'asc' } },
          skillReferences: { where: { isActive: true }, orderBy: { displayOrder: 'asc' } },
          _count: { select: { classes: true } },
        },
      }),
      this.db.staffUser.findMany({
        where: { role: 'TEACHER', isActive: true },
        orderBy: { staffCode: 'asc' },
        include: {
          teacherQualifications: { include: { subject: true } },
        },
      }),
    ]);

    return {
      subjects,
      programs: programs.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        levelName: p.levelName,
        subjectId: p.subjectId,
        subjectCode: p.subject.code,
        subjectName: p.subject.name,
        requiresIndividualInstrument: p.subject.requiresIndividualInstrument,
        deliveryModes: p.deliveryModes,
        objective: p.objective,
        defaultSessionsCount: p.defaultSessionsCount,
        defaultDurationMinutes: p.defaultDurationMinutes,
        defaultGroupTuition: toNum(p.defaultGroupTuition),
        defaultOneOnOneTuition: toNum(p.defaultOneOnOneTuition),
        classCount: p._count.classes,
        topics: p.topics,
        skills: p.skillReferences,
      })),
      teachers: teachers.map((t) => ({
        id: t.id,
        staffCode: t.staffCode,
        fullName: t.fullName,
        phoneNumber: t.phoneNumber,
        transitionBufferMinutes: t.transitionBufferMinutes,
        qualifications: t.teacherQualifications.map((q) => ({
          id: q.id,
          subjectId: q.subjectId,
          subjectCode: q.subject.code,
          subjectName: q.subject.name,
          levelName: q.levelName,
        })),
      })),
    };
  }

  @Post('catalog/programs')
  async createProgram(@Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const subjectId = typeof body.subjectId === 'string' ? body.subjectId : '';
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const levelName = typeof body.levelName === 'string' ? body.levelName.trim() : 'Cơ bản';
    const objective = typeof body.objective === 'string' ? body.objective.trim() : '';
    const deliveryModes: Array<'ONSITE' | 'ONLINE'> =
      Array.isArray(body.deliveryModes) && body.deliveryModes.length
        ? body.deliveryModes.filter((m): m is 'ONSITE' | 'ONLINE' => m === 'ONSITE' || m === 'ONLINE')
        : ['ONSITE'];
    const defaultSessionsCount = Math.max(1, Number(body.defaultSessionsCount ?? 24));
    const defaultDurationMinutes = Math.max(30, Number(body.defaultDurationMinutes ?? 60));
    const defaultGroupTuition = Math.max(0, Number(body.defaultGroupTuition ?? 2400000));
    const defaultOneOnOneTuition = Math.max(0, Number(body.defaultOneOnOneTuition ?? 6000000));

    if (!subjectId || !code || !name) {
      throw new BadRequestException('Cần chọn bộ môn, mã chương trình và tên chương trình.');
    }

    const exists = await this.db.program.findUnique({ where: { code } });
    if (exists) throw new BadRequestException(`Mã chương trình ${code} đã tồn tại.`);

    const created = await this.db.program.create({
      data: {
        subjectId,
        code,
        name,
        levelName,
        objective: objective || null,
        deliveryModes,
        defaultSessionsCount,
        defaultDurationMinutes,
        defaultGroupTuition,
        defaultOneOnOneTuition,
      },
    });
    await writeAudit(this.db, actor, 'CREATE_PROGRAM', 'Program', created.id, `Thêm chương trình ${created.code} · ${created.name}`);
    return { program: created };
  }

  @Post('catalog/programs/:id/topics')
  async addProgramTopic(@Param('id') programId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const topicCode = typeof body.topicCode === 'string' ? body.topicCode.trim().toUpperCase() : '';
    const objective = typeof body.objective === 'string' ? body.objective.trim() : '';
    const practiceMaterials = typeof body.practiceMaterials === 'string' ? body.practiceMaterials.trim() : '';
    if (!title) throw new BadRequestException('Vui lòng nhập tên chủ đề buổi học.');

    const program = await this.db.program.findUnique({
      where: { id: programId },
      include: { topics: { orderBy: { sessionOrder: 'desc' }, take: 1 } },
    });
    if (!program) throw new NotFoundException('Không tìm thấy chương trình.');

    const nextOrder = Number(body.sessionOrder ?? (program.topics[0]?.sessionOrder ?? 0) + 1);
    const created = await this.db.programTopic.create({
      data: {
        programId,
        sessionOrder: nextOrder,
        topicCode: topicCode || `${program.code}-T${String(nextOrder).padStart(2, '0')}`,
        title,
        objective: objective || null,
        practiceMaterials: practiceMaterials || null,
      },
    });
    await writeAudit(this.db, actor, 'ADD_PROGRAM_TOPIC', 'ProgramTopic', created.id, `Thêm chủ đề ${created.topicCode} vào ${program.code}`);
    return { topic: created };
  }

  @Post('catalog/programs/:id/skills')
  async addProgramSkill(@Param('id') programId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const skillName = typeof body.skillName === 'string' ? body.skillName.trim() : '';
    const requestedCode = typeof body.skillCode === 'string' ? body.skillCode.trim().toUpperCase() : '';
    const referencePiece = typeof body.referencePiece === 'string' ? body.referencePiece.trim() : '';
    if (!skillName) throw new BadRequestException('Vui lòng nhập tên kỹ năng tham chiếu.');

    const program = await this.db.program.findUnique({
      where: { id: programId },
      include: { skillReferences: { orderBy: { displayOrder: 'desc' }, select: { displayOrder: true, skillCode: true } } },
    });
    if (!program) throw new NotFoundException('Không tìm thấy chương trình.');

    const existingCodes = new Set(program.skillReferences.map((s) => s.skillCode));
    const maxOrder = program.skillReferences[0]?.displayOrder ?? 0;
    const requestedOrder =
      typeof body.displayOrder === 'number' && Number.isFinite(body.displayOrder)
        ? Math.max(1, Math.floor(body.displayOrder))
        : null;
    const displayOrder = requestedOrder ?? maxOrder + 1;

    let skillCode = requestedCode;
    if (!skillCode || existingCodes.has(skillCode)) {
      let suffix = Math.max(displayOrder, maxOrder + 1);
      while (existingCodes.has(`${program.code}-SK${suffix}`)) {
        suffix += 1;
      }
      skillCode = `${program.code}-SK${suffix}`;
    }

    const created = await this.db.skillReference.create({
      data: {
        programId,
        skillCode,
        skillName,
        referencePiece: referencePiece || null,
        displayOrder,
      },
    });
    await writeAudit(this.db, actor, 'ADD_SKILL_REFERENCE', 'SkillReference', created.id, `Thêm kỹ năng ${created.skillName} cho ${program.code}`);
    return { skill: created };
  }

  @Patch('catalog/programs/:id/skills/:skillId')
  async updateProgramSkill(
    @Param('id') programId: string,
    @Param('skillId') skillId: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
  ) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const existing = await this.db.skillReference.findFirst({
      where: { id: skillId, programId },
      include: { program: { select: { code: true } } },
    });
    if (!existing) throw new NotFoundException('Không tìm thấy kỹ năng tham chiếu.');

    const previousSnapshot = {
      skillName: existing.skillName,
      referencePiece: existing.referencePiece ?? '',
      isActive: existing.isActive,
    };

    const data: { skillName?: string; referencePiece?: string | null; isActive?: boolean } = {};
    if (body.skillName !== undefined) {
      const trimmedName = typeof body.skillName === 'string' ? body.skillName.trim() : '';
      if (!trimmedName) throw new BadRequestException('Vui lòng nhập tên kỹ năng tham chiếu.');
      data.skillName = trimmedName;
    }
    if (body.referencePiece !== undefined) {
      const trimmedPiece = typeof body.referencePiece === 'string' ? body.referencePiece.trim() : '';
      data.referencePiece = trimmedPiece || null;
    }
    if (typeof body.isActive === 'boolean') {
      data.isActive = body.isActive;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Không có thông tin nào cần cập nhật.');
    }

    const updated = await this.db.skillReference.update({
      where: { id: existing.id },
      data,
    });
    const actionType = !existing.isActive && data.isActive === true ? 'RESTORE_SKILL_REFERENCE' : 'UPDATE_SKILL_REFERENCE';
    const actionDesc =
      actionType === 'RESTORE_SKILL_REFERENCE'
        ? `Khôi phục kỹ năng ${updated.skillName} cho ${existing.program.code}`
        : `Cập nhật kỹ năng ${updated.skillName} cho ${existing.program.code}`;
    await writeAudit(this.db, actor, actionType, 'SkillReference', updated.id, actionDesc);
    return { skill: updated, previousSnapshot };
  }

  @Delete('catalog/programs/:id/topics/:topicId')
  async deleteProgramTopic(@Param('id') programId: string, @Param('topicId') topicId: string, @Req() req: Request) {
    requireSameOrigin(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const topic = await this.db.programTopic.findFirst({
      where: { id: topicId, programId },
      include: { _count: { select: { sessions: true } } },
    });
    if (!topic) throw new NotFoundException('Không tìm thấy chủ đề buổi học.');
    if (topic._count.sessions > 0) {
      throw new ConflictException('Chủ đề đã được gắn vào lịch buổi học nên không thể xóa hoàn tác.');
    }

    await this.db.programTopic.delete({ where: { id: topic.id } });
    await writeAudit(this.db, actor, 'DELETE_PROGRAM_TOPIC', 'ProgramTopic', topic.id, `Xóa chủ đề ${topic.topicCode}`);
    return { deleted: true, id: topic.id };
  }

  @Delete('catalog/programs/:id/skills/:skillId')
  async deleteProgramSkill(@Param('id') programId: string, @Param('skillId') skillId: string, @Req() req: Request) {
    requireSameOrigin(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const skill = await this.db.skillReference.findFirst({
      where: { id: skillId, programId },
      include: {
        program: { select: { code: true } },
        _count: { select: { assessments: true } },
      },
    });
    if (!skill) throw new NotFoundException('Không tìm thấy kỹ năng tham chiếu.');

    if (skill._count.assessments > 0) {
      await this.db.skillReference.update({
        where: { id: skill.id },
        data: { isActive: false },
      });
      await writeAudit(
        this.db,
        actor,
        'DELETE_SKILL_REFERENCE',
        'SkillReference',
        skill.id,
        `Ẩn kỹ năng ${skill.skillName} khỏi ${skill.program.code} (giữ lịch sử đánh giá)`,
      );
      return {
        deleted: true,
        id: skill.id,
        mode: 'SOFT_DELETED' as const,
        skillName: skill.skillName,
        restorePayload: null,
      };
    }

    await this.db.skillReference.delete({ where: { id: skill.id } });
    await writeAudit(
      this.db,
      actor,
      'DELETE_SKILL_REFERENCE',
      'SkillReference',
      skill.id,
      `Xóa kỹ năng ${skill.skillName} khỏi ${skill.program.code}`,
    );
    return {
      deleted: true,
      id: skill.id,
      mode: 'HARD_DELETED' as const,
      skillName: skill.skillName,
      restorePayload: {
        skillCode: skill.skillCode,
        skillName: skill.skillName,
        referencePiece: skill.referencePiece ?? '',
        displayOrder: skill.displayOrder,
      },
    };
  }

  @Get('rooms')
  async listRooms(@Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);
    const now = new Date();
    const rooms = await this.db.room.findMany({
      orderBy: { roomCode: 'asc' },
      include: {
        equipments: { include: { subject: true }, orderBy: { equipmentName: 'asc' } },
        sessions: {
          where: { status: 'SCHEDULED', endTime: { gte: now } },
          orderBy: { startTime: 'asc' },
          take: 8,
          include: {
            courseClass: { select: { classCode: true, name: true, maxCapacity: true } },
            assignedTeacher: { select: { fullName: true } },
          },
        },
      },
    });

    return {
      rooms: rooms.map((r) => {
        const currentSession = r.sessions.find((s) => s.startTime <= now && s.endTime >= now) ?? null;
        const nextSession = r.sessions.find((s) => s.startTime > now) ?? null;
        return {
          id: r.id,
          roomCode: r.roomCode,
          name: r.name,
          maxHumanCapacity: r.maxHumanCapacity,
          bufferMinutes: r.bufferMinutes,
          maintenanceStatus: r.maintenanceStatus,
          maintenanceNote: r.maintenanceNote,
          isActive: r.isActive,
          currentSession,
          nextSession,
          upcomingCount: r.sessions.length,
          equipments: r.equipments.map((e) => ({
            id: e.id,
            subjectId: e.subjectId,
            subjectCode: e.subject.code,
            subjectName: e.subject.name,
            equipmentName: e.equipmentName,
            totalQuantity: e.totalQuantity,
            goodQuantity: e.goodQuantity,
            isIndividualUnit: e.isIndividualUnit,
          })),
          upcomingSessions: r.sessions,
        };
      }),
    };
  }

  @Get('rooms/:id')
  async getRoomDetail(@Param('id') roomId: string, @Req() req: Request) {
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER', 'ACADEMIC_STAFF', 'TEACHER']);

    const room = await this.db.room.findUnique({
      where: { id: roomId },
      include: {
        equipments: { include: { subject: true }, orderBy: { equipmentName: 'asc' } },
        sessions: {
          orderBy: [{ startTime: 'asc' }],
          take: 40,
          include: {
            courseClass: {
              include: {
                program: { include: { subject: true } },
                _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } },
              },
            },
            assignedTeacher: { select: { id: true, fullName: true } },
            topic: { select: { title: true, topicCode: true } },
          },
        },
      },
    });
    if (!room) throw new NotFoundException('Không tìm thấy phòng học.');

    return {
      room: {
        id: room.id,
        roomCode: room.roomCode,
        name: room.name,
        maxHumanCapacity: room.maxHumanCapacity,
        bufferMinutes: room.bufferMinutes,
        maintenanceStatus: room.maintenanceStatus,
        maintenanceNote: room.maintenanceNote,
        isActive: room.isActive,
      },
      equipments: room.equipments.map((e) => ({
        id: e.id,
        subjectCode: e.subject.code,
        subjectName: e.subject.name,
        equipmentName: e.equipmentName,
        totalQuantity: e.totalQuantity,
        goodQuantity: e.goodQuantity,
        brokenQuantity: Math.max(0, e.totalQuantity - e.goodQuantity),
        isIndividualUnit: e.isIndividualUnit,
      })),
      sessions: room.sessions.map((s) => ({
        id: s.id,
        classId: s.classId,
        classCode: s.courseClass.classCode,
        className: s.courseClass.name,
        subjectCode: s.courseClass.program.subject.code,
        sessionNumber: s.sessionNumber,
        topicTitle: s.topic.title,
        teacherId: s.assignedTeacher.id,
        teacherName: s.assignedTeacher.fullName,
        enrolledCount: s.courseClass._count.enrollments,
        startTime: s.startTime,
        endTime: s.endTime,
        status: s.status,
      })),
    };
  }

  @Patch('rooms/:id')
  async updateRoom(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const room = await this.db.room.findUnique({ where: { id } });
    if (!room) throw new NotFoundException('Không tìm thấy phòng học.');

    const maintenanceStatus =
      body.maintenanceStatus === 'READY' || body.maintenanceStatus === 'MAINTENANCE'
        ? body.maintenanceStatus
        : room.maintenanceStatus;
    const maintenanceNote =
      typeof body.maintenanceNote === 'string' ? body.maintenanceNote.trim() || null : room.maintenanceNote;
    const maxHumanCapacity =
      body.maxHumanCapacity !== undefined ? Math.max(1, Number(body.maxHumanCapacity)) : room.maxHumanCapacity;

    const updated = await this.db.room.update({
      where: { id },
      data: { maintenanceStatus, maintenanceNote, maxHumanCapacity },
    });

    let affectedFutureSessions = 0;
    if (maintenanceStatus === 'MAINTENANCE') {
      const future = await this.db.classSession.findMany({
        where: { roomId: id, status: 'SCHEDULED', startTime: { gt: new Date() } },
        include: { courseClass: true },
      });
      affectedFutureSessions = future.length;
      if (affectedFutureSessions > 0) {
        const staff = await this.db.staffUser.findFirst({ where: { role: 'ACADEMIC_STAFF', isActive: true } });
        if (staff) {
          await this.db.actionTask.create({
            data: {
              taskType: 'SCHEDULE_CHANGE_NOTIFY',
              referenceCode: room.roomCode,
              title: `Chuyển phòng cho ${affectedFutureSessions} buổi tại ${room.roomCode}`,
              description: `Phòng ${room.roomCode} vừa chuyển sang trạng thái bảo trì (${maintenanceNote ?? 'kiểm tra thiết bị'}).`,
              assignedStaffId: staff.id,
              dueAt: new Date(Date.now() + 24 * 3600_000),
            },
          });
        }
      }
    }

    await writeAudit(this.db, actor, 'UPDATE_ROOM', 'Room', id, `Cập nhật phòng ${room.roomCode}: ${maintenanceStatus}`, {
      affectedFutureSessions,
    });
    return { room: updated, affectedFutureSessions };
  }

  @Patch('rooms/:roomId/equipments/:equipmentId')
  async updateEquipment(
    @Param('roomId') roomId: string,
    @Param('equipmentId') equipmentId: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
  ) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const eq = await this.db.roomEquipment.findFirst({
      where: { id: equipmentId, roomId },
      include: { room: true, subject: true },
    });
    if (!eq) throw new NotFoundException('Không tìm thấy thiết bị trong phòng.');

    const totalQuantity = body.totalQuantity !== undefined ? Math.max(1, Number(body.totalQuantity)) : eq.totalQuantity;
    const goodQuantity = Math.max(0, Math.min(totalQuantity, Number(body.goodQuantity ?? eq.goodQuantity)));

    const updated = await this.db.roomEquipment.update({
      where: { id: eq.id },
      data: { totalQuantity, goodQuantity },
    });

    // Scan future sessions in this room that exceed new goodQuantity
    let affectedSessionsCount = 0;
    if (eq.isIndividualUnit) {
      const future = await this.db.classSession.findMany({
        where: {
          roomId,
          status: 'SCHEDULED',
          startTime: { gt: new Date() },
          courseClass: { program: { subjectId: eq.subjectId } },
        },
        include: {
          courseClass: { include: { enrollments: { where: { status: 'ACTIVE' } } } },
          makeupBookings: { where: { status: 'CONFIRMED' } },
        },
      });
      const impacted = future.filter(
        (s) => s.courseClass.enrollments.length + s.makeupBookings.length > goodQuantity,
      );
      affectedSessionsCount = impacted.length;
    }

    await writeAudit(
      this.db,
      actor,
      'UPDATE_ROOM_EQUIPMENT',
      'RoomEquipment',
      eq.id,
      `Cập nhật ${eq.equipmentName} (${eq.room.roomCode}): ${goodQuantity}/${totalQuantity} tốt`,
      { affectedSessionsCount },
    );

    return { equipment: updated, affectedSessionsCount };
  }

  @Post('rooms')
  async createRoom(@Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const roomCode = typeof body.roomCode === 'string' ? body.roomCode.trim().toUpperCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const maxHumanCapacity = Math.max(1, Math.min(30, Math.floor(Number(body.maxHumanCapacity ?? 5) || 5)));
    const bufferMinutes = Math.max(0, Math.min(60, Math.floor(Number(body.bufferMinutes ?? 10) || 10)));
    const subjectId = typeof body.subjectId === 'string' && body.subjectId ? body.subjectId : '';
    const equipmentName = typeof body.equipmentName === 'string' ? body.equipmentName.trim() : '';
    const totalQuantity = Math.max(1, Math.floor(Number(body.totalQuantity ?? maxHumanCapacity) || maxHumanCapacity));
    const goodQuantity = Math.max(0, Math.min(totalQuantity, Math.floor(Number(body.goodQuantity ?? totalQuantity))));
    const isIndividualUnit = body.isIndividualUnit !== undefined ? Boolean(body.isIndividualUnit) : true;

    if (!roomCode || !name) {
      throw new BadRequestException('Cần nhập mã phòng và tên phòng học.');
    }
    const existing = await this.db.room.findUnique({ where: { roomCode } });
    if (existing) {
      throw new BadRequestException(`Mã phòng ${roomCode} đã tồn tại.`);
    }
    if (subjectId && equipmentName && !(await this.db.subject.findUnique({ where: { id: subjectId }, select: { id: true } }))) {
      throw new BadRequestException('Bộ môn đã chọn không tồn tại.');
    }

    const created = await this.db.$transaction(async (tx) => {
      const room = await tx.room.create({
        data: { roomCode, name, maxHumanCapacity, bufferMinutes, maintenanceStatus: 'READY', isActive: true },
      });
      if (subjectId && equipmentName) {
        await tx.roomEquipment.create({
          data: {
            roomId: room.id,
            subjectId,
            equipmentName,
            totalQuantity,
            goodQuantity,
            isIndividualUnit,
          },
        });
      }
      await writeAudit(tx, actor, 'CREATE_ROOM', 'Room', room.id, `Thêm phòng đàn mới ${room.roomCode} (${room.name})`);
      return room;
    }).catch((err: unknown) => {
      if ((err as { code?: string })?.code === 'P2002') {
        throw new BadRequestException(`Mã phòng ${roomCode} đã tồn tại.`);
      }
      throw err;
    });

    return { room: created, message: `Đã tạo phòng ${created.roomCode}.` };
  }

  @Post('rooms/:roomId/equipments')
  async addEquipment(@Param('roomId') roomId: string, @Body() body: Record<string, unknown>, @Req() req: Request) {
    requireJsonMutation(req);
    const actor = await this.auth.actor(req);
    requireRoles(actor, ['MANAGER']);

    const room = await this.db.room.findUnique({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Không tìm thấy phòng học.');

    const subjectId = typeof body.subjectId === 'string' ? body.subjectId : '';
    const equipmentName = typeof body.equipmentName === 'string' ? body.equipmentName.trim() : '';
    const totalQuantity = Math.max(1, Math.floor(Number(body.totalQuantity ?? 1) || 1));
    const goodQuantity = Math.max(0, Math.min(totalQuantity, Math.floor(Number(body.goodQuantity ?? totalQuantity))));
    const isIndividualUnit = body.isIndividualUnit !== undefined ? Boolean(body.isIndividualUnit) : true;

    if (!subjectId || !equipmentName) {
      throw new BadRequestException('Cần chọn bộ môn và tên thiết bị / nhạc cụ.');
    }
    if (!(await this.db.subject.findUnique({ where: { id: subjectId }, select: { id: true } }))) {
      throw new BadRequestException('Bộ môn đã chọn không tồn tại.');
    }

    const eq = await this.db.roomEquipment.create({
      data: { roomId, subjectId, equipmentName, totalQuantity, goodQuantity, isIndividualUnit },
    });
    await writeAudit(this.db, actor, 'ADD_ROOM_EQUIPMENT', 'RoomEquipment', eq.id, `Bổ sung ${eq.equipmentName} vào phòng ${room.roomCode}`);
    return { equipment: eq, message: `Đã thêm thiết bị ${eq.equipmentName} vào phòng ${room.roomCode}.` };
  }
}
