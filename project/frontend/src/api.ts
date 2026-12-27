export type Role = 'MANAGER' | 'ACADEMIC_STAFF' | 'TEACHER' | 'STUDENT';
export type DeliveryMode = 'ONSITE' | 'ONLINE';
export type ClassType = 'GROUP' | 'ONE_ON_ONE';
export type SkillLevel = 'NOT_ASSESSED' | 'PRACTICING' | 'ACHIEVED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  mustChangePassword?: boolean;
}

export interface ProgramTopicItem {
  id: string;
  sessionOrder: number;
  topicCode: string;
  title: string;
  objective?: string | null;
  practiceMaterials?: string | null;
}

export interface SkillReferenceItem {
  id: string;
  skillCode: string;
  skillName: string;
  referencePiece?: string | null;
  displayOrder?: number;
}

export interface PublicOpenClass {
  id: string;
  classCode: string;
  name: string;
  deliveryMode: DeliveryMode;
  classType: ClassType;
  status: string;
  startDate: string;
  tuitionFee: number;
  occupiedSeats: number;
  maxCapacity: number;
}

export interface Program {
  id: string;
  code: string;
  name: string;
  subject: string;
  subjectCode: string;
  requiresIndividualInstrument: boolean;
  level: string;
  description: string;
  deliveryModes: DeliveryMode[];
  supportedClassTypes: ClassType[];
  defaultSessionsCount: number;
  defaultDurationMinutes: number;
  defaultGroupTuition: number;
  defaultOneOnOneTuition: number;
  topics: ProgramTopicItem[];
  skills: SkillReferenceItem[];
  openClasses: PublicOpenClass[];
}

export interface Session {
  id: string;
  classId?: string;
  sessionNumber: number;
  classCode: string;
  className: string;
  programName: string;
  subjectCode: string;
  subjectName: string;
  startsAt: string;
  endsAt: string;
  status: string;
  isPrivateMakeupSession: boolean;
  mode: DeliveryMode;
  location: string;
  roomCode: string | null;
  teacherName: string;
  topicCode: string;
  topicTitle: string;
  topicObjective?: string | null;
  practiceMaterials?: string | null;
  meetingPlatform?: string | null;
  hasOnlineLink: boolean;
}

export interface StudentUpcomingSession {
  id: string;
  classCode: string;
  className: string;
  programName: string;
  subjectCode: string;
  topicTitle: string;
  topicObjective: string | null;
  startsAt: string;
  endsAt: string;
  mode: DeliveryMode;
  teacherName: string;
  location: string;
}

export interface DashboardSummary {
  role: Role;
  dateLabel: string;
  kpis: {
    ongoingClassesCount?: number;
    enrollingClassesCount?: number;
    activeStudentsCount?: number;
    totalTuitionCollected?: number | null;
    monthlyTuitionTarget?: number | null;
    pendingApprovalsCount?: number;
    pendingFundsCount?: number;
    openTasksCount?: number;
    totalActionItemsCount?: number;
    activeClassesCount?: number;
    upcomingSessionsCount?: number;
    pendingMakeupCount?: number;
    scheduledMakeupCount?: number;
  };
  todaySessions?: Array<{
    id: string;
    classId: string;
    classCode: string;
    className: string;
    subjectCode: string;
    subjectName: string;
    deliveryMode: DeliveryMode;
    classType: ClassType;
    sessionNumber: number;
    topicTitle: string;
    teacherName: string;
    roomCode: string;
    roomName: string;
    startTime: string;
    endTime: string;
    status: string;
    occupiedSeats: number;
    effectiveCapacity: number;
  }>;
  actionQueue?: {
    pendingApprovalsCount: number;
    pendingFundsCount: number;
    pendingFundTotal: number | null;
    maintenanceRoomsCount: number;
    openTasksCount: number;
  };
  roomsStatus?: Array<{
    id: string;
    roomCode: string;
    name: string;
    state: 'TEACHING' | 'READY' | 'MAINTENANCE';
    maintenanceNote: string | null;
    untilTime: string | null;
  }>;
  nextSession?: StudentUpcomingSession | null;
  upcomingSessions?: StudentUpcomingSession[];
  recentReceiptsCount?: number;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly serverMessage?: string,
    public readonly payload?: unknown,
  ) {
    super(serverMessage || `HTTP ${status}`);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch('/api/v1' + path, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  const text = await response.text();
  let parsed: Record<string, unknown> | undefined;
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : undefined;
  } catch {
    parsed = undefined;
  }
  if (!response.ok) {
    const rawMsg = parsed?.message;
    const msg = Array.isArray(rawMsg) ? rawMsg.join(', ') : typeof rawMsg === 'string' ? rawMsg : undefined;
    throw new ApiError(response.status, msg, parsed);
  }
  return (parsed ?? undefined) as T;
}

export const api = {
  // Public & Auth
  publicPrograms(signal?: AbortSignal) {
    return request<{ programs: Program[] }>('/public/programs', { signal }).then((r) => r.programs);
  },
  submitConsultation(payload: Record<string, unknown>) {
    return request<{ consultation: Record<string, unknown>; message: string }>('/public/consultations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async currentUser(signal?: AbortSignal) {
    try {
      return (await request<{ user: User }>('/auth/me', { signal })).user;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
  login(email: string, password: string) {
    return request<{ user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }).then((r) => r.user);
  },
  logout() {
    return request<void>('/auth/logout', { method: 'POST' });
  },
  changePassword(payload: { currentPassword: string; newPassword: string }) {
    return request<{ changed: boolean; mustChangePassword: boolean; message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Personal & Student Portal
  schedule(signal?: AbortSignal) {
    return request<{ sessions: Session[] }>('/me/schedule', { signal }).then((r) => r.sessions);
  },
  meetingLink(sessionId: string) {
    return request<{ sessionId: string; className: string; platform: string; onlineMeetingUrl: string }>(
      `/me/sessions/${encodeURIComponent(sessionId)}/meeting-link`,
    );
  },
  myProgress() {
    return request<{ enrollments: Array<Record<string, unknown>> }>('/me/progress').then((r) => r.enrollments);
  },
  myMakeupRights() {
    return request<{ makeupRights: Array<Record<string, unknown>> }>('/me/makeup-rights').then((r) => r.makeupRights);
  },
  myReceipts() {
    return request<{ receipts: Array<Record<string, unknown>> }>('/me/receipts').then((r) => r.receipts);
  },

  // Dashboard & Search & Reports
  dashboardSummary(signal?: AbortSignal) {
    return request<DashboardSummary>('/dashboard/summary', { signal });
  },
  quickSearch(q: string) {
    return request<{ results: Array<{ type: string; title: string; subtitle: string; route: string }> }>(
      `/search?q=${encodeURIComponent(q)}`,
    ).then((r) => r.results);
  },
  reconciliationReport() {
    return request<{ scope: string; academicSummary: Record<string, unknown>; financialSummary: Record<string, unknown> | null }>(
      '/reports/reconciliation',
    );
  },

  // Catalog & Rooms
  catalogOverview() {
    return request<{
      subjects: Array<{ id: string; code: string; name: string; requiresIndividualInstrument: boolean }>;
      programs: Array<Record<string, unknown>>;
      teachers: Array<Record<string, unknown>>;
    }>('/catalog/overview');
  },
  createProgram(payload: Record<string, unknown>) {
    return request('/catalog/programs', { method: 'POST', body: JSON.stringify(payload) });
  },
  addProgramTopic(programId: string, payload: Record<string, unknown>) {
    return request<{ topic: Record<string, unknown> }>(`/catalog/programs/${encodeURIComponent(programId)}/topics`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteProgramTopic(programId: string, topicId: string) {
    return request<{ deleted: boolean; id: string }>(
      `/catalog/programs/${encodeURIComponent(programId)}/topics/${encodeURIComponent(topicId)}`,
      { method: 'DELETE' },
    );
  },
  addProgramSkill(programId: string, payload: Record<string, unknown>) {
    return request<{ skill: Record<string, unknown> }>(`/catalog/programs/${encodeURIComponent(programId)}/skills`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateProgramSkill(
    programId: string,
    skillId: string,
    payload: { skillName?: string; referencePiece?: string; isActive?: boolean },
  ) {
    return request<{
      skill: Record<string, unknown>;
      previousSnapshot: { skillName: string; referencePiece: string; isActive: boolean };
    }>(`/catalog/programs/${encodeURIComponent(programId)}/skills/${encodeURIComponent(skillId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  deleteProgramSkill(programId: string, skillId: string) {
    return request<{
      deleted: boolean;
      id: string;
      mode?: 'SOFT_DELETED' | 'HARD_DELETED';
      skillName?: string;
      restorePayload?: { skillCode: string; skillName: string; referencePiece: string; displayOrder: number } | null;
    }>(`/catalog/programs/${encodeURIComponent(programId)}/skills/${encodeURIComponent(skillId)}`, { method: 'DELETE' });
  },
  rooms() {
    return request<{ rooms: Array<Record<string, unknown>> }>('/rooms').then((r) => r.rooms);
  },
  roomDetail(id: string) {
    return request<{
      room: Record<string, unknown>;
      equipments: Array<Record<string, unknown>>;
      sessions: Array<Record<string, unknown>>;
    }>(`/rooms/${encodeURIComponent(id)}`);
  },
  updateRoom(id: string, payload: Record<string, unknown>) {
    return request(`/rooms/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  updateEquipment(roomId: string, eqId: string, payload: Record<string, unknown>) {
    return request(`/rooms/${encodeURIComponent(roomId)}/equipments/${encodeURIComponent(eqId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  createRoom(payload: Record<string, unknown>) {
    return request<{ room: Record<string, unknown>; message: string }>('/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  addRoomEquipment(roomId: string, payload: Record<string, unknown>) {
    return request<{ equipment: Record<string, unknown>; message: string }>(
      `/rooms/${encodeURIComponent(roomId)}/equipments`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  // Classes & Schedule
  classes() {
    return request<{ classes: Array<Record<string, unknown>> }>('/classes').then((r) => r.classes);
  },
  classDetail(id: string) {
    return request<{
      courseClass: Record<string, unknown>;
      seatSummary: Record<string, unknown>;
      topics: ProgramTopicItem[];
      skills: SkillReferenceItem[];
      sessions: Array<Record<string, unknown>>;
      enrollments: Array<Record<string, unknown>>;
    }>(`/classes/${encodeURIComponent(id)}`);
  },
  previewClass(payload: Record<string, unknown>) {
    return request<{
      sessions: {
        sessionNumber: number; topicTitle: string; startTime: string; endTime: string;
        effectiveCapacity: number; issue: string | null;
      }[];
      committedSessionsCount: number;
      needsApproval: boolean;
    }>('/classes/preview', { method: 'POST', body: JSON.stringify(payload) });
  },
  createClass(payload: Record<string, unknown>) {
    return request<{ courseClass: Record<string, unknown>; generatedSessions: number; needsApproval: boolean; message: string }>(
      '/classes',
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },
  updateClass(id: string, payload: Record<string, unknown>) {
    return request<{ courseClass: Record<string, unknown>; previousSnapshot?: Record<string, unknown>; message: string }>(
      `/classes/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    );
  },
  deleteClass(id: string) {
    return request<{ deleted: boolean; id: string; classCode: string; restorePayload?: Record<string, unknown> | null; message: string }>(
      `/classes/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },
  weeklySchedule(params?: { from?: string; to?: string; roomId?: string; teacherId?: string }) {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.roomId) qs.set('roomId', params.roomId);
    if (params?.teacherId) qs.set('teacherId', params.teacherId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ sessions: Array<Record<string, unknown>> }>(`/schedule/week${suffix}`).then((r) => r.sessions);
  },
  masterCalendar(params?: { from?: string; to?: string; roomId?: string; teacherId?: string; subjectCode?: string }) {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.roomId) qs.set('roomId', params.roomId);
    if (params?.teacherId) qs.set('teacherId', params.teacherId);
    if (params?.subjectCode) qs.set('subjectCode', params.subjectCode);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      range: { from: string; to: string };
      events: Array<{
        id: string;
        category: 'CLASS_SESSION' | 'MAKEUP_SESSION' | 'FACILITY_MAINTENANCE' | 'ACTION_TASK';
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
      }>;
      counts: Record<'CLASS_SESSION' | 'MAKEUP_SESSION' | 'FACILITY_MAINTENANCE' | 'ACTION_TASK', number>;
      filters: {
        rooms: Array<{ id: string; roomCode: string; name: string }>;
        teachers: Array<{ id: string; fullName: string }>;
        subjects: Array<{ id: string; code: string; name: string }>;
      };
    }>(`/calendar/master${suffix}`);
  },
  adjustSession(sessionId: string, payload: Record<string, unknown>) {
    return request<{ session: Record<string, unknown>; message: string }>(
      `/sessions/${encodeURIComponent(sessionId)}/adjust`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    );
  },

  // Students, Waitlist, Enrollment & Billing
  students(q = '') {
    return request<{ students: Array<Record<string, unknown>> }>(
      `/students${q ? `?q=${encodeURIComponent(q)}` : ''}`,
    ).then((r) => r.students);
  },
  studentDetail(id: string) {
    return request<{
      student: Record<string, unknown>;
      enrollments: Array<Record<string, unknown>>;
      receipts: Array<Record<string, unknown>>;
      pendingFunds: Array<Record<string, unknown>>;
      makeupRights: Array<Record<string, unknown>>;
    }>(`/students/${encodeURIComponent(id)}`);
  },
  createStudent(payload: Record<string, unknown>) {
    return request<{ student: Record<string, unknown> }>('/students', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateStudent(id: string, payload: Record<string, unknown>) {
    return request<{ student: Record<string, unknown>; message: string }>(`/students/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  deleteStudent(id: string) {
    return request<{ deleted: boolean; id: string }>(`/students/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  waitlistAndConsultations() {
    return request<{ consultations: Array<Record<string, unknown>>; waitlist: Array<Record<string, unknown>> }>('/waitlist');
  },
  addWaitlist(payload: Record<string, unknown>) {
    return request('/waitlist', { method: 'POST', body: JSON.stringify(payload) });
  },
  updateWaitlist(id: string, payload: Record<string, unknown>) {
    return request(`/waitlist/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  updateConsultation(id: string, payload: Record<string, unknown>) {
    return request(`/consultations/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  previewEnrollment(studentId: string, classId: string) {
    return request<{
      student: { id: string; studentCode: string; fullName: string; payerSuggestion: string };
      courseClass: { id: string; name: string; startDate: string | null; committedTuitionFee: number };
      checks: { key: string; label: string; passed: boolean; detail: string }[];
    }>(
      `/enrollments/preview?studentId=${encodeURIComponent(studentId)}&classId=${encodeURIComponent(classId)}`,
    );
  },
  confirmEnrollment(payload: Record<string, unknown>) {
    return request<Record<string, unknown>>('/enrollments/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  receipts() {
    return request<{ receipts: Array<Record<string, unknown>> }>('/receipts').then((r) => r.receipts);
  },
  pendingFunds() {
    return request<{ pendingFunds: Array<Record<string, unknown>> }>('/pending-funds').then((r) => r.pendingFunds);
  },
  allocatePendingFund(id: string, classId: string) {
    return request<{ message: string }>(`/pending-funds/${encodeURIComponent(id)}/allocate`, {
      method: 'POST',
      body: JSON.stringify({ classId }),
    });
  },
  requestPendingFundRefund(id: string, reason: string) {
    return request<{ message: string }>(`/pending-funds/${encodeURIComponent(id)}/request-refund`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  // Attendance & Music Progress
  sessionRoster(sessionId: string) {
    return request<{
      session: Record<string, unknown>;
      skills: SkillReferenceItem[];
      roster: Array<Record<string, unknown>>;
    }>(`/sessions/${encodeURIComponent(sessionId)}/roster`);
  },
  lockAttendance(sessionId: string, entries: Array<Record<string, unknown>>) {
    return request<{ locked: boolean; grantedMakeupCount: number; message: string }>(
      `/sessions/${encodeURIComponent(sessionId)}/lock-attendance`,
      { method: 'POST', body: JSON.stringify({ entries }) },
    );
  },
  requestPostLockEdit(sessionId: string, payload: Record<string, unknown>) {
    return request<{ message: string }>(`/sessions/${encodeURIComponent(sessionId)}/request-post-lock-edit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  enrollments() {
    return request<{ enrollments: Array<Record<string, unknown>> }>('/enrollments').then((r) => r.enrollments);
  },
  enrollmentProgress(enrollmentId: string) {
    return request<{ enrollment: Record<string, unknown>; summary: Array<Record<string, unknown>> }>(
      `/enrollments/${encodeURIComponent(enrollmentId)}/progress`,
    );
  },

  // Leave & Makeup Assistant
  leaveRequests() {
    return request<{ leaveRequests: Array<Record<string, unknown>> }>('/leave-requests').then((r) => r.leaveRequests);
  },
  createLeaveRequest(payload: Record<string, unknown>) {
    return request<{ leaveRequest: Record<string, unknown>; meetsThreshold: boolean; message: string }>(
      '/leave-requests',
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },
  makeupRights() {
    return request<{ makeupRights: Array<Record<string, unknown>> }>('/makeup-rights').then((r) => r.makeupRights);
  },
  followupMakeup(rightId: string) {
    return request<{ taskId: string; created: boolean }>(`/makeup-rights/${encodeURIComponent(rightId)}/followup`, {
      method: 'POST', body: JSON.stringify({}),
    });
  },
  makeupCandidates(rightId: string) {
    return request<{ makeupRight: Record<string, unknown>; candidates: Array<Record<string, unknown>> }>(
      `/makeup-rights/${encodeURIComponent(rightId)}/candidates`,
    );
  },
  confirmMakeup(rightId: string, targetSessionId: string) {
    return request<{ message: string }>(`/makeup-rights/${encodeURIComponent(rightId)}/confirm`, {
      method: 'POST',
      body: JSON.stringify({ targetSessionId }),
    });
  },
  createPrivateMakeupSession(rightId: string, payload: Record<string, unknown>) {
    return request<{ message: string }>(`/makeup-rights/${encodeURIComponent(rightId)}/private-session`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  requestLateLeaveException(leaveId: string, reason: string) {
    return request<{ approval: Record<string, unknown>; message: string }>(
      `/leave-requests/${encodeURIComponent(leaveId)}/request-exception`,
      { method: 'POST', body: JSON.stringify({ reason }) },
    );
  },
  requestMakeupExpiryExtension(rightId: string, payload: { extensionDays?: number; reason: string }) {
    return request<{ approval: Record<string, unknown>; message: string }>(
      `/makeup-rights/${encodeURIComponent(rightId)}/request-extension`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },
  releaseMakeupBooking(rightId: string, reason?: string) {
    return request<{ makeupRight: Record<string, unknown>; message: string }>(
      `/makeup-rights/${encodeURIComponent(rightId)}/release-booking`,
      { method: 'POST', body: JSON.stringify({ reason }) },
    );
  },

  // Governance
  parameters() {
    return request<{ parameters: Array<Record<string, unknown>> }>('/parameters').then((r) => r.parameters);
  },
  updateParameter(id: string, payload: Record<string, unknown>) {
    return request<{ parameter: Record<string, unknown>; message: string }>(
      `/parameters/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    );
  },
  tasks() {
    return request<{ tasks: Array<Record<string, unknown>> }>('/tasks').then((r) => r.tasks);
  },
  updateTask(id: string, payload: Record<string, unknown>) {
    return request(`/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  approvals() {
    return request<{ approvals: Array<Record<string, unknown>> }>('/approvals').then((r) => r.approvals);
  },
  decideApproval(id: string, decision: 'APPROVED' | 'REJECTED', reviewerNote: string) {
    return request<{ approval: Record<string, unknown>; effectSummary: string }>(
      `/approvals/${encodeURIComponent(id)}/decision`,
      { method: 'POST', body: JSON.stringify({ decision, reviewerNote }) },
    );
  },
  accounts() {
    return request<{ accounts: Array<Record<string, unknown>> }>('/accounts').then((r) => r.accounts);
  },
  teacherDetail(id: string) {
    return request<{
      teacher: Record<string, unknown>;
      qualifications: Array<Record<string, unknown>>;
      assignedClasses: Array<Record<string, unknown>>;
      sessions: Array<Record<string, unknown>>;
    }>(`/teachers/${encodeURIComponent(id)}`);
  },
  createStaffAccount(payload: Record<string, unknown>) {
    return request<{ account: Record<string, unknown>; temporaryPassword: string }>('/accounts/staff', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  provisionStudentAccount(studentId: string, payload: Record<string, unknown> = {}) {
    return request<{ alreadyExists: boolean; account: Record<string, unknown>; temporaryPassword?: string; message: string }>(
      `/accounts/students/${encodeURIComponent(studentId)}/provision`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },
  toggleAccountStatus(id: string, isActive: boolean) {
    return request(`/accounts/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
  },
  auditLogs() {
    return request<{ logs: Array<Record<string, unknown>> }>('/audit-logs').then((r) => r.logs);
  },
  copilotSuggestions(route = '') {
    const qs = route ? `?route=${encodeURIComponent(route)}` : '';
    return request<CopilotSuggestionsResponse>(`/copilot/suggestions${qs}`);
  },
  copilotChat(payload: { message: string; currentRoute?: string }) {
    return request<CopilotChatResponse>('/copilot/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

export type CopilotRole = Role | 'GUEST';
export type CopilotMode = 'gemini' | 'local';
export type CopilotTone = 'brand' | 'mint' | 'peach' | 'cream' | 'coral';

export interface CopilotToolTraceStep {
  tool: string;
  label: string;
  detail: string;
  status: 'ok' | 'blocked';
}

export type CopilotCard =
  | {
      type: 'class_capacity';
      id: string;
      code: string;
      title: string;
      subtitle: string;
      deliveryMode?: DeliveryMode;
      statusLabel: string;
      tone: CopilotTone;
      occupiedSeats: number;
      maxCapacity: number;
      metrics: Array<{ label: string; value: string }>;
      explanation: string;
      actionLabel?: string;
      actionPath?: string;
    }
  | {
      type: 'makeup_option';
      id: string;
      studentName: string;
      originalLabel: string;
      candidateLabel: string;
      scheduleText: string;
      roomOrMode: string;
      criteriaPassed: number;
      criteriaTotal: number;
      isEligible: boolean;
      summary: string;
      failedReasons: string[];
      tone: CopilotTone;
      actionLabel?: string;
      actionPath?: string;
    }
  | {
      type: 'schedule_item';
      id: string;
      title: string;
      subtitle: string;
      timeText: string;
      location: string;
      teacherName: string;
      deliveryMode: DeliveryMode;
      badgeLabel: string;
      tone: CopilotTone;
      onlineUrl?: string | null;
      onlineLinkStatus?: 'AVAILABLE' | 'LOCKED' | 'NOT_ONLINE';
      actionLabel?: string;
      actionPath?: string;
    }
  | {
      type: 'progress_snapshot';
      id: string;
      studentName: string;
      classLabel: string;
      achievedCount: number;
      practicingCount: number;
      notAssessedCount: number;
      skills: Array<{
        skillName: string;
        level: SkillLevel;
        levelLabel: string;
      }>;
      actionLabel?: string;
      actionPath?: string;
    }
  | {
      type: 'queue_summary';
      id: string;
      title: string;
      value: string;
      subtitle: string;
      tone: CopilotTone;
      actionLabel?: string;
      actionPath?: string;
    }
  | {
      type: 'rbac_notice';
      title: string;
      message: string;
      allowedRoleHint: string;
      actionLabel?: string;
      actionPath?: string;
    };

export interface CopilotSuggestionChip {
  id: string;
  label: string;
  prompt: string;
}

export interface CopilotSuggestionsResponse {
  role: CopilotRole;
  roleLabel: string;
  greeting: string;
  summaryLine: string;
  modeAvailable: CopilotMode;
  suggestions: CopilotSuggestionChip[];
}

export interface CopilotChatResponse {
  reply: string;
  mode: CopilotMode;
  role: CopilotRole;
  roleLabel: string;
  generatedAt: string;
  toolTrace: CopilotToolTraceStep[];
  cards: CopilotCard[];
  followUps: string[];
  groundedNote: string;
}
