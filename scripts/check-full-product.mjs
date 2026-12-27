// Comprehensive end-to-end verification against running Harmony stack (API + PostgreSQL).
import assert from 'node:assert/strict';

const base = new URL(process.env.STARTER_URL || 'http://127.0.0.1:3000');
const origin = process.env.STARTER_ORIGIN || base.origin.replace('127.0.0.1', 'localhost');

async function api(path, { method = 'GET', cookie, body, expected = [200] } = {}) {
  const headers = { Origin: origin };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(new URL('/api/v1' + path, base), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const okList = Array.isArray(expected) ? expected : [expected];
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  assert.ok(
    okList.includes(res.status),
    `${method} ${path} expected ${okList.join('/')} but got ${res.status}: ${text}`,
  );
  return { status: res.status, json, headers: res.headers };
}

async function login(email, password = 'HarmonyDemo2026!', expectedRole) {
  const fullEmail = email.includes('@') ? email : `${email}@harmony.test`;
  const res = await api('/auth/login', {
    method: 'POST',
    body: { email: fullEmail, password },
    expected: [200, 201],
  });
  const raw = res.headers.get('set-cookie') || '';
  const cookie = raw.split(';')[0];
  assert.ok(cookie, `Missing session cookie for ${fullEmail}`);
  const me = await api('/auth/me', { cookie });
  if (expectedRole) assert.equal(me.json.user.role, expectedRole);
  return { cookie, user: me.json.user };
}

console.log('1. Checking public catalog & consultation submission...');
const pub = await api('/public/programs');
assert.ok(pub.json.programs.length >= 6);
const consult = await api('/public/consultations', {
  method: 'POST',
  body: {
    studentName: 'Lê Hoàng Long',
    phoneNumber: '0909888777',
    subjectCode: 'PIANO',
    desiredLevel: 'Cơ bản',
    preferredTimeSlot: 'Cuối tuần sáng',
    notes: 'Kiểm thử form tư vấn công khai',
  },
  expected: [201],
});
assert.equal(consult.json.consultation.status, 'CONSULTING');

console.log('2. Checking online meeting link protection (Binh allowed, An 403 forbidden)...');
const binh = await login('binh', 'HarmonyDemo2026!', 'STUDENT');
const an = await login('an', 'HarmonyDemo2026!', 'STUDENT');
const binhSched = await api('/me/schedule', { cookie: binh.cookie });
const binhOnline = binhSched.json.sessions.find((s) => s.mode === 'ONLINE');
assert.ok(binhOnline, 'Binh must have an ONLINE session');
const linkRes = await api(`/me/sessions/${binhOnline.id}/meeting-link`, { cookie: binh.cookie });
assert.match(linkRes.json.onlineMeetingUrl, /^https:\/\/meet\.google\.com\//);
await api(`/me/sessions/${binhOnline.id}/meeting-link`, { cookie: an.cookie, expected: [403] });
await api('/students', { cookie: an.cookie, expected: [403] });

console.log('3. Checking RBAC boundaries across Teacher and Academic Staff...');
const teacher = await login('teacher', 'HarmonyDemo2026!', 'TEACHER');
const staff = await login('staff', 'HarmonyDemo2026!', 'ACADEMIC_STAFF');
const manager = await login('manager', 'HarmonyDemo2026!', 'MANAGER');

const teacherDash = await api('/dashboard/summary', { cookie: teacher.cookie });
assert.equal(teacherDash.json.kpis.totalTuitionCollected, null, 'Teacher must not see tuition revenue');
await api('/reports/reconciliation', { cookie: teacher.cookie, expected: [403] });
await api('/parameters', { cookie: teacher.cookie, expected: [403] });
await api('/audit-logs', { cookie: teacher.cookie, expected: [403] });
await api('/sessions/demo-session-an/lock-attendance', {
  method: 'POST',
  cookie: staff.cookie,
  body: { entries: [] },
  expected: [403],
});
await api('/approvals/non-existent/decision', {
  method: 'POST',
  cookie: staff.cookie,
  body: { decision: 'APPROVED' },
  expected: [403],
});

console.log('4. Checking One-Touch Enrollment, Idempotency, Duplicate BankRef & Last-Seat PendingFund...');
const { json: clsData } = await api('/classes', { cookie: staff.cookie });
const k15 = clsData.classes.find((c) => c.classCode === 'PN-CB1-K15');
const gt05 = clsData.classes.find((c) => c.classCode === 'GT-CB1-K05');
assert.ok(k15 && gt05);
assert.equal(k15.minRemainingSeats, 1, 'PN-CB1-K15 should start with 1 last seat remaining');

const { json: stuData } = await api('/students', { cookie: staff.cookie });
const vinh = stuData.students.find((s) => s.studentCode === 'HV-09');
const haMy = stuData.students.find((s) => s.studentCode === 'HV-03');
assert.ok(vinh && haMy);

const idemp1 = `e2e-vinh-${Date.now()}`;
const bankRef1 = `VCB-E2E-${Date.now()}`;
const enroll1 = await api('/enrollments/confirm', {
  method: 'POST',
  cookie: staff.cookie,
  body: {
    studentId: vinh.id,
    classId: k15.id,
    payerName: 'Ngô Thị Hạnh',
    receivedAmount: 2400000,
    paymentMethod: 'BANK_TRANSFER',
    bankReference: bankRef1,
    idempotencyKey: idemp1,
  },
  expected: [201],
});
assert.equal(enroll1.json.outcomeType, 'ENROLLED_AND_RECEIPT_ISSUED');

// Idempotent replay
const replay1 = await api('/enrollments/confirm', {
  method: 'POST',
  cookie: staff.cookie,
  body: {
    studentId: vinh.id,
    classId: k15.id,
    payerName: 'Ngô Thị Hạnh',
    receivedAmount: 2400000,
    paymentMethod: 'BANK_TRANSFER',
    bankReference: bankRef1,
    idempotencyKey: idemp1,
  },
  expected: [200, 201],
});
assert.equal(replay1.json.outcomeType, 'IDEMPOTENT_REPLAY');
assert.equal(replay1.json.receipt.receiptCode, enroll1.json.receipt.receiptCode);

// Duplicate BankReference -> 409
const dupBank = await api('/enrollments/confirm', {
  method: 'POST',
  cookie: staff.cookie,
  body: {
    studentId: haMy.id,
    classId: k15.id,
    payerName: 'Lê Thị Lan',
    receivedAmount: 2400000,
    paymentMethod: 'BANK_TRANSFER',
    bankReference: bankRef1,
    idempotencyKey: `e2e-dup-${Date.now()}`,
  },
  expected: [409],
});
assert.equal(dupBank.json.outcomeType, 'DUPLICATE_BANK_REFERENCE_REJECTED');

// Last-seat contention -> MOVED_TO_PENDING_FUND -> Allocate to GT-CB1-K05
const lastSeatRes = await api('/enrollments/confirm', {
  method: 'POST',
  cookie: staff.cookie,
  body: {
    studentId: haMy.id,
    classId: k15.id,
    payerName: 'Lê Thị Lan',
    receivedAmount: 2400000,
    paymentMethod: 'BANK_TRANSFER',
    bankReference: `VCB-E2E-LAST-${Date.now()}`,
    idempotencyKey: `e2e-last-${Date.now()}`,
  },
  expected: [201],
});
assert.equal(lastSeatRes.json.outcomeType, 'MOVED_TO_PENDING_FUND');

await api(`/pending-funds/${lastSeatRes.json.pendingFund.id}/allocate`, {
  method: 'POST',
  cookie: staff.cookie,
  body: { classId: gt05.id },
  expected: [200, 201],
});

console.log('5. Checking Student Account Provisioning after enrollment...');
const prov = await api(`/accounts/students/${vinh.id}/provision`, {
  method: 'POST',
  cookie: staff.cookie,
  body: {},
  expected: [200, 201],
});
const vinhAuth = await login(prov.json.account.email, prov.json.temporaryPassword || 'HarmonyDemo2026!', 'STUDENT');
const vinhSched = await api('/me/schedule', { cookie: vinhAuth.cookie });
assert.ok(vinhSched.json.sessions.some((s) => s.classCode === 'PN-CB1-K15'));

console.log('6. Checking 6-Criteria Makeup Assistant (eligible + full rejected) & 1:1 private makeup...');
const mrRes = await api('/makeup-rights', { cookie: staff.cookie });
const anRight = mrRes.json.makeupRights.find((r) => r.studentCode === 'HV-01' && r.status === 'PENDING_SLOT');
const tramRight = mrRes.json.makeupRights.find((r) => r.studentCode === 'HV-10' && r.status === 'PENDING_SLOT');
assert.ok(anRight && tramRight);

const followupRequests = await Promise.all([1, 2].map(() => api(`/makeup-rights/${tramRight.id}/followup`, {
  method: 'POST', cookie: staff.cookie, body: {}, expected: [201],
})));
assert.equal(followupRequests[0].json.taskId, followupRequests[1].json.taskId);
assert.equal(followupRequests.filter((result) => result.json.created).length, 1);
const candRes = await api(`/makeup-rights/${anRight.id}/candidates`, { cookie: staff.cookie });
const k14Cand = candRes.json.candidates.find((c) => c.classCode === 'PN-CB1-K14');
const k13FullCand = candRes.json.candidates.find((c) => c.classCode === 'PN-CB1-K13');
assert.ok(k14Cand?.isEligible, 'PN-CB1-K14 must be eligible');
assert.equal(k14Cand.priorityRank, 1);
assert.ok(k13FullCand && !k13FullCand.isEligible && !k13FullCand.criteriaResults.c4_roomAndSeatCapacity, 'PN-CB1-K13 must be rejected for capacity');

await api(`/makeup-rights/${anRight.id}/confirm`, {
  method: 'POST',
  cookie: staff.cookie,
  body: { targetSessionId: k14Cand.sessionId },
  expected: [200, 201],
});
const anSchedAfter = await api('/me/schedule', { cookie: an.cookie });
assert.ok(anSchedAfter.json.sessions.some((s) => s.id === k14Cand.sessionId), 'An must see confirmed makeup session on schedule');

// Private 1:1 makeup session visible only to Bao Tram
const roomsData = await api('/rooms', { cookie: staff.cookie });
const p103 = roomsData.json.rooms.find((r) => r.roomCode === 'P-103');
const catData = await api('/catalog/overview', { cookie: staff.cookie });
const maiTeacher = catData.json.teachers.find((t) => t.staffCode === 'GV-02');
const privStart = new Date(Date.now() + 2 * 24 * 3600_000);
privStart.setUTCHours(2, 0, 0, 0); // 09:00 Asia/Ho_Chi_Minh
await api(`/makeup-rights/${tramRight.id}/private-session`, {
  method: 'POST',
  cookie: staff.cookie,
  body: {
    teacherId: maiTeacher.id,
    roomId: p103.id,
    startTime: privStart.toISOString(),
  },
  expected: [200, 201],
});

console.log('7. Checking Teacher Attendance Locking, Absent Assessment Block, Post-Lock Edit & Manager Approval...');
const roster = await api('/sessions/demo-session-an/roster', { cookie: teacher.cookie });
const anEntry = roster.json.roster.find((r) => r.studentCode === 'HV-01');
const haMyEntry = roster.json.roster.find((r) => r.studentCode === 'HV-03');
const huyEntry = roster.json.roster.find((r) => r.studentCode === 'HV-04');
assert.ok(anEntry && haMyEntry && huyEntry);

// Must reject assessment when ABSENT
await api('/sessions/demo-session-an/lock-attendance', {
  method: 'POST',
  cookie: teacher.cookie,
  body: {
    entries: [
      {
        studentId: anEntry.studentId,
        enrollmentId: anEntry.enrollmentId,
        status: 'ABSENT',
        assessments: [{ skillReferenceId: anEntry.assessments[0].skillReferenceId, level: 'ACHIEVED' }],
      },
    ],
  },
  expected: [400],
});

// Lock session properly
await api('/sessions/demo-session-an/lock-attendance', {
  method: 'POST',
  cookie: teacher.cookie,
  body: {
    entries: [
      {
        studentId: anEntry.studentId,
        enrollmentId: anEntry.enrollmentId,
        status: 'PRESENT',
        note: 'Thực hành tốt hai tay',
        assessments: anEntry.assessments.map((a, idx) => ({
          skillReferenceId: a.skillReferenceId,
          practiceSegment: a.practiceSegment,
          level: idx === 1 ? 'ACHIEVED' : 'PRACTICING',
          comment: 'Giữ nhịp đều',
        })),
      },
      {
        studentId: haMyEntry.studentId,
        enrollmentId: haMyEntry.enrollmentId,
        status: 'ABSENT',
        note: 'Vắng không báo trước',
        assessments: [],
      },
      {
        studentId: huyEntry.studentId,
        enrollmentId: huyEntry.enrollmentId,
        status: 'PRESENT',
        note: 'Tốt',
        assessments: huyEntry.assessments.map((a) => ({
          skillReferenceId: a.skillReferenceId,
          practiceSegment: a.practiceSegment,
          level: 'PRACTICING',
          comment: 'Ổn định',
        })),
      },
    ],
  },
  expected: [200, 201],
});

const anProg = await api('/me/progress', { cookie: an.cookie });
assert.ok(anProg.json.enrollments[0].skills.some((s) => s.currentLevel === 'ACHIEVED'));

// Post-lock edit request + Manager approval
const editReq = await api('/sessions/demo-session-an/request-post-lock-edit', {
  method: 'POST',
  cookie: teacher.cookie,
  body: {
    editKind: 'ATTENDANCE',
    studentId: haMyEntry.studentId,
    proposedStatus: 'PRESENT',
    proposedNote: 'Điểm danh bổ sung (học viên vào muộn 5p)',
    reason: 'Nhầm trạng thái khi chốt sổ nhanh',
  },
  expected: [200, 201],
});
await api(`/approvals/${editReq.json.approval.id}/decision`, {
  method: 'POST',
  cookie: manager.cookie,
  body: { decision: 'APPROVED', reviewerNote: 'Đã kiểm tra camera phòng đàn' },
  expected: [200, 201],
});

console.log('8. Checking 12 Parameters, Reconciliation & Audit Logs as Manager...');
const params = await api('/parameters', { cookie: manager.cookie });
assert.equal(params.json.parameters.length, 12);
const recon = await api('/reports/reconciliation', { cookie: manager.cookie });
assert.ok(recon.json.financialSummary.enrolledRevenue > 0);
const logs = await api('/audit-logs', { cookie: manager.cookie });
assert.ok(logs.json.logs.some((l) => l.action === 'CONFIRM_MAKEUP_BOOKING'));
assert.ok(logs.json.logs.some((l) => l.action === 'APPROVAL_APPROVED'));

console.log('9. Checking RBAC /rooms, change-password, late-leave exception, expiry extension, release booking & concurrency...');
await api('/rooms', { cookie: an.cookie, expected: [403] });

// Change password for newly provisioned Vinh account
const newPw = 'VinhSecure2026!';
await api('/auth/change-password', {
  method: 'POST',
  cookie: vinhAuth.cookie,
  body: { currentPassword: prov.json.temporaryPassword || 'HarmonyDemo2026!', newPassword: newPw },
  expected: [200],
});
await api('/auth/login', {
  method: 'POST',
  body: { email: prov.json.account.email, password: prov.json.temporaryPassword || 'HarmonyDemo2026!' },
  expected: [401],
});
await login(prov.json.account.email, newPw, 'STUDENT');

// Release An's confirmed makeup booking & re-confirm after extending expiry via Manager approval
await api(`/makeup-rights/${anRight.id}/release-booking`, {
  method: 'POST',
  cookie: staff.cookie,
  body: { reason: 'Kiểm thử hủy lịch bù trả về PENDING_SLOT' },
  expected: [200, 201],
});
const extReq = await api(`/makeup-rights/${anRight.id}/request-extension`, {
  method: 'POST',
  cookie: staff.cookie,
  body: { extensionDays: 7, reason: 'Kiểm thử xin gia hạn 7 ngày' },
  expected: [200, 201],
});
await api(`/approvals/${extReq.json.approval.id}/decision`, {
  method: 'POST',
  cookie: manager.cookie,
  body: { decision: 'APPROVED', reviewerNote: 'Đồng ý gia hạn' },
  expected: [200, 201],
});
await api(`/makeup-rights/${anRight.id}/confirm`, {
  method: 'POST',
  cookie: staff.cookie,
  body: { targetSessionId: k14Cand.sessionId },
  expected: [200, 201],
});

// Late leave request (< 24h) -> Manager exception approval -> grants MakeupRight
const vinhEnrollList = await api('/enrollments', { cookie: staff.cookie });
const vinhEnroll = vinhEnrollList.json.enrollments.find((e) => e.studentId === vinh.id && e.classCode === 'PN-CB1-K15');
assert.ok(vinhEnroll, 'Vinh enrollment in PN-CB1-K15 must exist');
const k15Detail = await api(`/classes/${k15.id}`, { cookie: staff.cookie });
const futureK15Sess = k15Detail.json.sessions.find((s) => s.status === 'SCHEDULED' && new Date(s.startTime) > new Date());
assert.ok(futureK15Sess, 'PN-CB1-K15 must have a scheduled future session');
const lateReportedAt = new Date(new Date(futureK15Sess.startTime).getTime() - 2 * 3600_000).toISOString();
const lateLeave = await api('/leave-requests', {
  method: 'POST',
  cookie: staff.cookie,
  body: {
    enrollmentId: vinhEnroll.id,
    originalSessionId: futureK15Sess.id,
    reportedAt: lateReportedAt,
    contactChannel: 'Zalo phụ huynh',
    reason: 'Ốm đột xuất trước giờ học 2 tiếng',
  },
  expected: [200, 201],
});
assert.equal(lateLeave.json.meetsThreshold, false);
const excReq = await api(`/leave-requests/${lateLeave.json.leaveRequest.id}/request-exception`, {
  method: 'POST',
  cookie: staff.cookie,
  body: { reason: 'Phụ huynh gửi giấy khám bệnh' },
  expected: [200, 201],
});
await api(`/approvals/${excReq.json.approval.id}/decision`, {
  method: 'POST',
  cookie: manager.cookie,
  body: { decision: 'APPROVED', reviewerNote: 'Duyệt ngoại lệ ốm đột xuất' },
  expected: [200, 201],
});
const mrAfterExc = await api('/makeup-rights', { cookie: staff.cookie });
assert.ok(
  mrAfterExc.json.makeupRights.some((r) => r.studentId === vinh.id && r.originalSessionId === futureK15Sess.id),
  'Late leave exception approval must grant MakeupRight',
);

// Concurrent last-seat contention using Promise.all on GT-CB1-K05
const gtDetail = await api(`/classes/${gt05.id}`, { cookie: staff.cookie });
const gtTuition = Number(gtDetail.json.courseClass.committedTuitionFee);
const stuA = await api('/students', {
  method: 'POST',
  cookie: staff.cookie,
  body: { fullName: 'Phạm Concurrent A', phoneNumber: `0911${String(Date.now()).slice(-6)}` },
  expected: [201],
});
const stuB = await api('/students', {
  method: 'POST',
  cookie: staff.cookie,
  body: { fullName: 'Phạm Concurrent B', phoneNumber: `0922${String(Date.now()).slice(-6)}` },
  expected: [201],
});
const [resA, resB] = await Promise.all([
  api('/enrollments/confirm', {
    method: 'POST',
    cookie: staff.cookie,
    body: {
      studentId: stuA.json.student.id,
      classId: gt05.id,
      payerName: 'Phụ huynh A',
      receivedAmount: gtTuition,
      paymentMethod: 'CASH',
      idempotencyKey: `conc-a-${Date.now()}`,
    },
    expected: [201],
  }),
  api('/enrollments/confirm', {
    method: 'POST',
    cookie: staff.cookie,
    body: {
      studentId: stuB.json.student.id,
      classId: gt05.id,
      payerName: 'Phụ huynh B',
      receivedAmount: gtTuition,
      paymentMethod: 'CASH',
      idempotencyKey: `conc-b-${Date.now()}`,
    },
    expected: [201],
  }),
]);
assert.notEqual(resA.json.receipt.receiptCode, resB.json.receipt.receiptCode, 'Concurrent receipts must have distinct codes');

console.log('Checking concurrent fund allocation and refund approval...');
const fundsBefore = (await api('/pending-funds', { cookie: staff.cookie })).json.pendingFunds;
const refundFund = fundsBefore.find((fund) => fund.receiptCode === 'PT-2026-901');
const refundApproval = (await api('/approvals', { cookie: manager.cookie })).json.approvals.find(
  (approval) => approval.referenceId === refundFund.id && approval.approvalType === 'PENDING_FUND_REFUND',
);
const futureStart = new Date(Date.now() + 48 * 86_400_000);
futureStart.setUTCHours(11, 0, 0, 0);
const classDraft = {
  programId: gt05.programId,
  classCode: 'QA-FUND-RACE',
  name: 'Lớp kiểm thử tiền chờ',
  roomId: gt05.primaryRoom.id,
  teacherId: gt05.primaryTeacher.id,
  firstSessionStart: futureStart.toISOString(),
  sessionsToGenerate: 1,
  committedTuitionFee: refundFund.remainingBalance,
};
const previewed = await api('/classes/preview', {
  method: 'POST', cookie: staff.cookie, body: classDraft, expected: [201],
});
assert.equal(previewed.json.sessions.length, 1);
assert.equal(previewed.json.sessions[0].issue, null);
assert.ok(previewed.json.sessions[0].effectiveCapacity >= 2);
assert.ok(previewed.json.committedSessionsCount > 1);
assert.equal((await api('/classes', { cookie: staff.cookie })).json.classes.some(
  (item) => item.classCode === classDraft.classCode,
), false);
const refundTargetClass = (await api('/classes', {
  method: 'POST', cookie: staff.cookie, body: classDraft, expected: [201],
})).json.courseClass;
const calendarFrom = new Date(futureStart.getTime() - 86_400_000).toISOString();
const calendarTo = new Date(futureStart.getTime() + 86_400_000).toISOString();
const queryRange = new URLSearchParams({ from: calendarFrom, to: calendarTo });
const calendar = await api(`/calendar/master?${queryRange}`, { cookie: manager.cookie });
const planned = calendar.json.events.find((event) => event.classId === refundTargetClass.id);
assert.equal(planned.sessionNumber, 1);
assert.ok(planned.sessionId);
assert.equal(planned.startTime, previewed.json.sessions[0].startTime);
const conflictingDraft = { ...classDraft, classCode: 'QA-STALE-PREVIEW' };
const conflictPreview = await api('/classes/preview', {
  method: 'POST', cookie: staff.cookie, body: conflictingDraft, expected: [201],
});
assert.ok(conflictPreview.json.sessions[0].issue);
await api('/classes', { method: 'POST', cookie: staff.cookie, body: conflictingDraft, expected: [400] });
await api('/classes/preview', { method: 'POST', cookie: teacher.cookie, body: classDraft, expected: [403] });
const outcomes = await Promise.all([
  api(`/pending-funds/${refundFund.id}/allocate`, {
    method: 'POST',
    cookie: staff.cookie,
    body: { classId: refundTargetClass.id },
    expected: [201, 400, 409],
  }),
  api(`/approvals/${refundApproval.id}/decision`, {
    method: 'POST',
    cookie: manager.cookie,
    body: { decision: 'APPROVED' },
    expected: [201, 409],
  }),
]);
assert.equal(outcomes.filter((outcome) => outcome.status === 201).length, 1);
const settledFund = (await api('/pending-funds', { cookie: staff.cookie })).json.pendingFunds.find(
  (fund) => fund.id === refundFund.id,
);
assert.equal(settledFund.status, outcomes[0].status === 201 ? 'ALLOCATED' : 'REFUNDED');
assert.equal(settledFund.remainingBalance, 0);
const followup = (await api('/tasks', { cookie: staff.cookie })).json.tasks.find(
  (task) => task.referenceCode === refundFund.receiptCode && task.taskType === 'PENDING_FUND_FOLLOWUP',
);
assert.equal(followup.status, 'RESOLVED');
assert.equal((await api('/receipts', { cookie: staff.cookie })).json.receipts.filter(
  (receipt) => receipt.receiptCode === refundFund.receiptCode,
).length, 1);

// 10. Harmony Copilot (Hybrid + RBAC)
const guestSuggestions = await api('/copilot/suggestions', { expected: [200] });
assert.equal(guestSuggestions.json.role, 'GUEST');
assert.ok(guestSuggestions.json.suggestions.length >= 2);
const guestPublicChat = await api('/copilot/chat', {
  method: 'POST',
  body: { message: 'Các lớp Piano đang mở ghi danh?' },
  expected: [200],
});
assert.equal(guestPublicChat.json.role, 'GUEST');
assert.equal(guestPublicChat.json.toolTrace[0].status, 'ok');
const guestBlocked = await api('/copilot/chat', {
  method: 'POST',
  body: { message: 'Cho xem tiền chờ toàn trung tâm' },
  expected: [200],
});
assert.equal(guestBlocked.json.toolTrace[0].status, 'blocked');
assert.equal(guestBlocked.json.cards[0].type, 'rbac_notice');

const staffSuggestions = await api('/copilot/suggestions', { cookie: staff.cookie, expected: [200] });
assert.equal(staffSuggestions.json.role, 'ACADEMIC_STAFF');
const staffBriefing = await api('/copilot/chat', {
  method: 'POST',
  cookie: staff.cookie,
  body: { message: 'Hôm nay trung tâm có gì cần xử lý?' },
  expected: [200],
});
assert.equal(staffBriefing.json.toolTrace[0].status, 'ok');
assert.ok(staffBriefing.json.cards.some((card) => card.type === 'queue_summary'));

const anBlockedFund = await api('/copilot/chat', {
  method: 'POST',
  cookie: an.cookie,
  body: { message: 'Cho tôi xem tiền chờ toàn trung tâm' },
  expected: [200],
});
assert.equal(anBlockedFund.json.toolTrace[0].status, 'blocked');
assert.equal(anBlockedFund.json.cards[0].type, 'rbac_notice');

const anBlockedRoom = await api('/copilot/chat', {
  method: 'POST',
  cookie: an.cookie,
  body: { message: 'Phòng P-102 còn mấy đàn tốt?' },
  expected: [200],
});
assert.equal(anBlockedRoom.json.toolTrace[0].status, 'blocked');
assert.equal(anBlockedRoom.json.cards[0].type, 'rbac_notice');

const anBlockedOther = await api('/copilot/chat', {
  method: 'POST',
  cookie: an.cookie,
  body: { message: 'Xem tiến bộ kỹ năng của Bình' },
  expected: [200],
});
assert.equal(anBlockedOther.json.toolTrace[0].status, 'blocked');
assert.equal(anBlockedOther.json.cards[0].type, 'rbac_notice');

console.log('ALL FULL-PRODUCT E2E CHECKS PASSED!');
