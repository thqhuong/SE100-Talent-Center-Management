// QA round 1 (issue #12): executes the API-verifiable functional test cases from
// docs/testing/functional_test_cases.md against a freshly seeded local stack.
//
//   docker compose down -v && docker compose up --build -d --wait
//   node scripts/qa/round1-api.mjs [output.json]
//
// Cases run in order because later cases reuse data created by earlier ones.
// UI-only checks (menus, disabled inputs, print views, labels) are done by hand.
// Dates for new data are relative to the run day because the seed schedules that way.
import { writeFileSync } from 'node:fs';
import { api, login, msg, createRecorder } from './lib.mjs';

const { run, results } = createRecorder();
const S = {}; // shared state between cases

// The seed schedules sessions relative to the day it runs, so new data must be too.
// at(7, '03:00') -> ISO string for 03:00 UTC, 7 days after today (UTC).
const at = (days, hhmm = '00:00') => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  const [h, m] = hhmm.split(':').map(Number);
  d.setUTCHours(h, m);
  return d.toISOString();
};

const mgr = await login('manager');
const staff = await login('staff');
const nam = await login('teacher');
const mai = await login('teacher.mai');
const an = await login('an');
const binh = await login('binh');

const sessionsAll = async () =>
  (await api('/schedule/week?from=2026-11-01&to=2027-03-31', { cookie: mgr.cookie })).json.sessions;
const classes = async () => (await api('/classes', { cookie: staff.cookie })).json.classes;
const classByCode = async (code) => (await classes()).find((c) => c.classCode === code);
const students = async () => (await api('/students', { cookie: staff.cookie })).json.students;
const studentByCode = async (code) => (await students()).find((s) => s.studentCode === code);
const rights = async () => (await api('/makeup-rights', { cookie: staff.cookie })).json.makeupRights;
const approvals = async () => (await api('/approvals', { cookie: mgr.cookie })).json.approvals;
const revenue = async () => (await api('/dashboard/summary', { cookie: mgr.cookie })).json.kpis?.totalTuitionCollected;
const receipts = async () => (await api('/receipts', { cookie: staff.cookie })).json.receipts;
const preview = async (studentId, classId) =>
  (await api(`/enrollments/preview?studentId=${studentId}&classId=${classId}`, { cookie: staff.cookie })).json;
const roster = async (sessionId, cookie) => (await api(`/sessions/${sessionId}/roster`, { cookie })).json;
const key = () => `qa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const programs = (await api('/catalog/overview', { cookie: staff.cookie })).json.programs;
const prog = (code) => programs.find((p) => p.code === code || p.programCode === code);
const rooms = (await api('/rooms', { cookie: mgr.cookie })).json.rooms;
const room = (code) => rooms.find((r) => r.roomCode === code);

async function eligibleStudentsFor(classId, exclude = []) {
  const out = [];
  for (const s of await students()) {
    if (exclude.includes(s.id)) continue;
    const p = await preview(s.id, classId);
    if (p.canEnrollCleanly) out.push(s);
  }
  return out;
}

// ---------------------------------------------------------------- AU
await run('TC-AU-01', 'Đăng nhập đúng vai trò bằng 5 tài khoản mẫu', async () => {
  const expected = { manager: 'MANAGER', staff: 'ACADEMIC_STAFF', teacher: 'TEACHER', an: 'STUDENT', binh: 'STUDENT' };
  const got = [];
  for (const [u, role] of Object.entries(expected)) {
    const l = await login(u);
    const me = await api('/auth/me', { cookie: l.cookie });
    got.push(`${u}=${me.json?.user?.role}/${me.json?.user?.fullName}`);
    if (me.json?.user?.role !== role) return { pass: false, actual: got.join('; ') };
  }
  return { actual: got.join('; ') };
});

await run('TC-AU-02', 'Sai mật khẩu bị từ chối, không lộ email tồn tại', async () => {
  const wrong = await login('staff', 'wrong-password-123');
  const ghost = await login('khong.ton.tai@harmony.test', 'wrong-password-123');
  const same = wrong.status === ghost.status && JSON.stringify(wrong.json?.message) === JSON.stringify(ghost.json?.message);
  return {
    pass: wrong.status >= 400 && !wrong.cookie && same,
    actual: `email đúng/mk sai → ${msg(wrong)}; email không tồn tại → ${msg(ghost)}`,
  };
});

await run('TC-AU-03', 'Khóa và mở lại tài khoản nhân sự', async () => {
  const accs = (await api('/accounts', { cookie: mgr.cookie })).json.accounts;
  const ha = accs.find((a) => a.email === 'staff@harmony.test');
  const lock = await api(`/accounts/${ha.id}/status`, { method: 'PATCH', cookie: mgr.cookie, body: { isActive: false } });
  const whileLocked = await login('staff');
  const oldSession = await api('/auth/me', { cookie: staff.cookie });
  const unlock = await api(`/accounts/${ha.id}/status`, { method: 'PATCH', cookie: mgr.cookie, body: { isActive: true } });
  const after = await login('staff');
  staff.cookie = after.cookie;
  const audit = (await api('/audit-logs', { cookie: mgr.cookie })).json;
  const logs = (audit.auditLogs || audit.logs || audit.items || []).filter((l) => (l.action || '').includes('TOGGLE_ACCOUNT_STATUS'));
  return {
    pass: lock.status < 300 && !whileLocked.cookie && oldSession.status === 401 && unlock.status < 300 && !!after.cookie && logs.length >= 2,
    actual: `khóa ${lock.status}; đăng nhập khi khóa ${msg(whileLocked)}; phiên cũ ${oldSession.status}; mở ${unlock.status}; đăng nhập lại ${after.status}; nhật ký ${logs.length} dòng`,
  };
});

// ---------------------------------------------------------------- RB
await run('TC-RB-02', 'Giảng viên gọi thẳng API tài chính bị từ chối', async () => {
  const r1 = await api('/receipts', { cookie: nam.cookie });
  const r2 = await api('/pending-funds', { cookie: nam.cookie });
  const d = await api('/dashboard/summary', { cookie: nam.cookie });
  return {
    pass: r1.status === 403 && r2.status === 403 && d.json?.kpis?.totalTuitionCollected == null,
    actual: `/receipts ${r1.status}; /pending-funds ${r2.status}; doanh thu trên tổng quan = ${d.json?.kpis?.totalTuitionCollected}`,
  };
});

await run('TC-RB-03', 'Học viên chỉ thấy dữ liệu của mình', async () => {
  const codes = [];
  for (const p of ['/students', '/receipts', '/classes', '/pending-funds', '/approvals']) codes.push(`${p} ${(await api(p, { cookie: an.cookie })).status}`);
  const mine = (await api('/me/receipts', { cookie: an.cookie })).json;
  const list = mine.receipts || mine.items || [];
  return { pass: codes.every((c) => c.endsWith('403')), actual: `${codes.join('; ')}; /me/receipts ${list.length} phiếu của An` };
});

await run('TC-RB-04', 'Nhật ký chỉ Quản lý xem được', async () => {
  const st = await api('/audit-logs', { cookie: staff.cookie });
  const mg = await api('/audit-logs', { cookie: mgr.cookie });
  const n = (mg.json?.auditLogs || mg.json?.logs || mg.json?.items || []).length;
  return { pass: st.status === 403 && mg.status === 200 && n > 0, actual: `Giáo vụ ${st.status}; Quản lý ${mg.status}, ${n} dòng` };
});

// ---------------------------------------------------------------- CL
const piano = prog('PIANO-CB1');
const classBody = (over) => ({
  programId: piano.id,
  classCode: `QA-PN-${Date.now().toString().slice(-6)}`,
  name: 'Lớp kiểm thử QA',
  deliveryMode: 'ONSITE',
  classType: 'GROUP',
  committedTuitionFee: 2400000,
  roomId: room('P-101').id,
  teacherId: 'demo-staff-teacher',
  firstSessionStart: at(17, '03:00'),
  sessionsToGenerate: 4,
  minCapacity: 2,
  maxCapacity: 5,
  ...over,
});

await run('TC-CL-01', 'Mở lớp tại trung tâm, sinh lịch, Hoàn tác', async () => {
  const body = classBody({});
  const r = await api('/classes', { method: 'POST', cookie: staff.cookie, body });
  const id = r.json?.courseClass?.id;
  const sess = (await sessionsAll()).filter((x) => x.classId === id);
  const topics = sess.map((x) => x.topicCode).join(',');
  const del = id ? await api(`/classes/${id}`, { method: 'DELETE', cookie: staff.cookie }) : { status: 0 };
  const gone = !(await classes()).some((c) => c.id === id);
  return {
    pass: r.status === 201 && r.json.courseClass.status === 'ENROLLING' && sess.length === 4 && sess.every((x) => x.topicCode) && del.status < 300 && gone,
    actual: `${msg(r)}; trạng thái ${r.json?.courseClass?.status}; ${sess.length} buổi [${topics}]; Hoàn tác (DELETE) ${del.status}, lớp đã xóa: ${gone}`,
  };
});

await run('TC-CL-02', 'Chặn buổi ngoài giờ hoạt động (22:00)', async () => {
  const r = await api('/classes', { method: 'POST', cookie: staff.cookie, body: classBody({ firstSessionStart: at(17, '15:00') }) });
  return { pass: r.status === 400 && /Buổi #1/.test(JSON.stringify(r.json)), actual: msg(r) };
});

await run('TC-CL-03', 'Lớp nhóm dưới sĩ số tối thiểu chờ Quản lý duyệt', async () => {
  const r = await api('/classes', {
    method: 'POST',
    cookie: staff.cookie,
    body: classBody({ minCapacity: 1, firstSessionStart: at(19, '03:00'), underMinReason: 'QA: kiểm thử lớp dưới sĩ số' }),
  });
  const id = r.json?.courseClass?.id;
  const ap = (await approvals()).find((a) => a.approvalType === 'UNDER_MIN_CAPACITY_CLASS' && a.referenceId === id && a.status === 'PENDING');
  const anyStudent = (await students())[2];
  const pv = id ? await preview(anyStudent.id, id) : null;
  const statusCheck = pv?.checks?.find((c) => c.key === 'classStatus');
  const dec = ap ? await api(`/approvals/${ap.id}/decision`, { method: 'POST', cookie: mgr.cookie, body: { decision: 'APPROVED', reviewerNote: 'QA' } }) : { status: 0 };
  const after = (await classes()).find((c) => c.id === id);
  if (id) await api(`/classes/${id}`, { method: 'DELETE', cookie: staff.cookie });
  return {
    pass: r.status === 201 && r.json.courseClass.status === 'PREPARING' && !!ap && statusCheck?.passed === false && after?.status === 'ENROLLING',
    actual: `${msg(r)}; trạng thái ${r.json?.courseClass?.status}; đề nghị duyệt: ${!!ap}; ghi danh khi chưa duyệt: ${statusCheck?.passed ? 'cho phép' : 'chặn'}; sau duyệt ${dec.status} → ${after?.status}`,
  };
});

await run('TC-CL-04', 'Sức chứa theo đàn dùng tốt (P-102: 5 chỗ, 4 đàn tốt)', async () => {
  const p102 = room('P-102');
  const eq = p102.equipments[0];
  const k13 = await classByCode('PN-CB1-K13');
  return {
    pass: eq.goodQuantity === 4 && eq.totalQuantity === 5 && k13.effectiveCapacity === 4,
    actual: `P-102 ${eq.goodQuantity}/${eq.totalQuantity} đàn tốt; lớp K13 ở P-102 sức chứa hiệu dụng ${k13.effectiveCapacity}. ${k13.limitingNote || ''}`,
  };
});

await run('TC-CL-05', 'Số đàn tốt không vượt tổng; Thanh nhạc không giới hạn theo micro', async () => {
  const p102 = room('P-102');
  const eq = p102.equipments[0];
  const r = await api(`/rooms/${p102.id}/equipments/${eq.id}`, { method: 'PATCH', cookie: mgr.cookie, body: { goodQuantity: 9 } });
  const saved = r.json?.equipment?.goodQuantity;
  await api(`/rooms/${p102.id}/equipments/${eq.id}`, { method: 'PATCH', cookie: mgr.cookie, body: { goodQuantity: 4 } });
  const vocal = prog('VOCAL-CB1');
  const c = await api('/classes', {
    method: 'POST',
    cookie: staff.cookie,
    body: classBody({ programId: vocal.id, roomId: room('P-301').id, firstSessionStart: at(18, '03:00'), sessionsToGenerate: 1 }),
  });
  const id = c.json?.courseClass?.id;
  const cap = (await classes()).find((x) => x.id === id)?.effectiveCapacity;
  if (id) await api(`/classes/${id}`, { method: 'DELETE', cookie: staff.cookie });
  return {
    pass: saved === 5 && c.status === 201 && cap === 5,
    actual: `gửi 9 → lưu ${saved}/5; lớp Thanh nhạc ở P-301 (2 micro): ${msg(c)}, sức chứa hiệu dụng ${cap}`,
  };
});

await run('TC-CL-06', 'Đàn hỏng giữa khóa: báo buổi ảnh hưởng, không khóa điểm danh', async () => {
  const p102 = room('P-102');
  const eq = p102.equipments[0];
  const r = await api(`/rooms/${p102.id}/equipments/${eq.id}`, { method: 'PATCH', cookie: mgr.cookie, body: { goodQuantity: 3 } });
  const k13s2 = (await sessionsAll()).find((x) => x.classCode === 'PN-CB1-K13' && x.sessionNumber === 2);
  const rs = await api(`/sessions/${k13s2.id}/roster`, { cookie: mai.cookie });
  const restore = await api(`/rooms/${p102.id}/equipments/${eq.id}`, { method: 'PATCH', cookie: mgr.cookie, body: { goodQuantity: 4 } });
  return {
    pass: r.status === 200 && r.json.affectedSessionsCount >= 1 && rs.status === 200,
    actual: `còn 3/5 → affectedSessionsCount=${r.json?.affectedSessionsCount}; giảng viên mở danh sách điểm danh K13 buổi 2: ${rs.status}; khôi phục 4/5: ${restore.status}`,
  };
});

// ---------------------------------------------------------------- MK (part 1: rights that EN cases will not disturb)
const tn = await classByCode('TN-CB1-K02');
const k14 = await classByCode('PN-CB1-K14');
const sess = await sessionsAll();
const tnS2 = sess.find((x) => x.classCode === 'TN-CB1-K02' && x.sessionNumber === 2);
const k14S2 = sess.find((x) => x.classCode === 'PN-CB1-K14' && x.sessionNumber === 2);

await run('TC-MK-01', 'Báo đúng hạn nhưng Giáo vụ nhập muộn vẫn Đạt', async () => {
  const rs = await roster(k14S2.id, mai.cookie);
  const target = rs.roster.find((r) => r.entryType === 'REGULAR');
  S.mk = { student: target, session: k14S2 };
  const reportedAt = new Date(new Date(k14S2.startTime).getTime() - 26 * 3600_000).toISOString();
  const r = await api('/leave-requests', {
    method: 'POST',
    cookie: staff.cookie,
    body: { enrollmentId: target.enrollmentId, originalSessionId: k14S2.id, reportedAt, contactChannel: 'Zalo phụ huynh', reason: 'QA: báo trước 26 giờ' },
  });
  S.mk.leaveId = r.json?.leaveRequest?.id;
  const recordedAt = r.json?.leaveRequest?.recordedAt;
  return {
    pass: r.status === 201 && r.json.meetsThreshold === true && recordedAt && recordedAt !== r.json.leaveRequest.reportedAt,
    actual: `${target.studentName} K14 buổi 2: ${msg(r)}; thực báo ${reportedAt}, giờ nhập ${recordedAt}; meetsThreshold=${r.json?.meetsThreshold}`,
  };
});

await run('TC-MK-02', 'Báo nghỉ dưới 24 giờ là Báo muộn', async () => {
  const rs = await roster(tnS2.id, nam.cookie);
  const target = rs.roster.find((r) => r.entryType === 'REGULAR' && r.studentCode !== 'HV-02') || rs.roster[0];
  S.late = { student: target, session: tnS2 };
  const reportedAt = new Date(new Date(tnS2.startTime).getTime() - 10 * 3600_000).toISOString();
  const r = await api('/leave-requests', {
    method: 'POST',
    cookie: staff.cookie,
    body: { enrollmentId: target.enrollmentId, originalSessionId: tnS2.id, reportedAt, contactChannel: 'Điện thoại', reason: 'QA: báo trước 10 giờ' },
  });
  S.late.leaveId = r.json?.leaveRequest?.id;
  return { pass: r.status === 201 && r.json.meetsThreshold === false, actual: `${target.studentName} TN-K02 buổi 2: ${msg(r)}; meetsThreshold=${r.json?.meetsThreshold}` };
});

await run('TC-AT-05', 'Chốt Vắng có báo nghỉ muộn: không cấp quyền bù', async () => {
  const rs = await roster(tnS2.id, nam.cookie);
  const entries = rs.roster.map((r) => ({
    studentId: r.studentId,
    enrollmentId: r.enrollmentId,
    makeupBookingId: r.makeupBookingId,
    status: r.studentId === S.late.student.studentId ? 'ABSENT' : 'PRESENT',
    assessments: [],
  }));
  const r = await api(`/sessions/${tnS2.id}/lock-attendance`, { method: 'POST', cookie: nam.cookie, body: { entries } });
  const has = (await rights()).some((x) => x.originalSessionId === tnS2.id && x.studentId === S.late.student.studentId);
  return { pass: r.status === 201 && r.json.grantedMakeupCount === 0 && !has, actual: `${msg(r)}; grantedMakeupCount=${r.json?.grantedMakeupCount}; có quyền bù: ${has}` };
});

await run('TC-MK-03', 'Chốt Vắng có báo nghỉ Đạt thì cấp đúng 1 quyền bù', async () => {
  const rs = await roster(k14S2.id, mai.cookie);
  const entries = rs.roster.map((r) => ({
    studentId: r.studentId,
    enrollmentId: r.enrollmentId,
    makeupBookingId: r.makeupBookingId,
    status: r.studentId === S.mk.student.studentId ? 'ABSENT' : 'PRESENT',
    assessments: [],
  }));
  const r = await api(`/sessions/${k14S2.id}/lock-attendance`, { method: 'POST', cookie: mai.cookie, body: { entries } });
  const mine = (await rights()).filter((x) => x.originalSessionId === k14S2.id && x.studentId === S.mk.student.studentId);
  S.mk.right = mine[0];
  const expect = new Date(new Date(k14S2.endTime).getTime() + 30 * 86400_000).toISOString();
  const again = await api('/leave-requests', {
    method: 'POST',
    cookie: staff.cookie,
    body: { enrollmentId: S.mk.student.enrollmentId, originalSessionId: k14S2.id, reportedAt: new Date().toISOString(), reason: 'QA lặp' },
  });
  const tasks = (await api('/tasks', { cookie: staff.cookie })).json;
  const taskList = tasks.tasks || tasks.items || [];
  const task = taskList.some((t) => t.taskType === 'MAKEUP_EXPIRING_SOON' && (t.title || '').includes(S.mk.student.studentName));
  return {
    pass: r.status === 201 && mine.length === 1 && mine[0].status === 'PENDING_SLOT' && mine[0].expiresAt === expect && again.status === 400 && task,
    actual: `${msg(r)}; số quyền: ${mine.length} (${mine[0]?.status}, hạn ${mine[0]?.expiresAt}, mong đợi ${expect}); việc nhắc: ${task}; báo nghỉ lặp: ${msg(again)}`,
  };
});

await run('TC-MK-04', 'Trợ lý gợi ý đúng 6 tiêu chí và xếp hạng', async () => {
  const anRight = (await rights()).find((x) => x.studentCode === 'HV-01' && x.status === 'PENDING_SLOT');
  S.anRight = anRight;
  const c = (await api(`/makeup-rights/${anRight.id}/candidates`, { cookie: staff.cookie })).json.candidates;
  const ok = c.filter((x) => x.isEligible).sort((a, b) => a.priorityRank - b.priorityRank);
  const k13 = c.find((x) => x.classCode === 'PN-CB1-K13');
  const gt = c.find((x) => x.classCode === 'GT-CB1-K05');
  const sixCriteria = c.every((x) => Array.isArray(x.criteriaResults) ? x.criteriaResults.length === 6 : Object.keys(x.criteriaResults || {}).length === 6);
  return {
    pass: ok.length > 0 && ok[0].priorityRank === 1 && k13 && !k13.isEligible && /chỗ/.test(k13.explanationReason) && gt && !gt.isEligible && /bộ môn/i.test(gt.explanationReason) && sixCriteria,
    actual: `đề xuất: ${ok.map((x) => `#${x.priorityRank} ${x.classCode} b${x.sessionNumber}`).join(', ')}; K13: ${k13?.explanationReason}; GT: ${gt?.explanationReason}; mỗi buổi đủ 6 tiêu chí: ${sixCriteria}`,
  };
});

await run('TC-MK-06', 'Hai quầy cùng xác nhận chỗ bù cuối', async () => {
  const k15s2 = (await sessionsAll()).find((x) => x.classCode === 'PN-CB1-K15' && x.sessionNumber === 2);
  const cA = (await api(`/makeup-rights/${S.anRight.id}/candidates`, { cookie: staff.cookie })).json.candidates.find((x) => x.sessionId === k15s2.id);
  const cB = (await api(`/makeup-rights/${S.mk.right.id}/candidates`, { cookie: staff.cookie })).json.candidates.find((x) => x.sessionId === k15s2.id);
  const staff2 = await login('staff');
  const [a, b] = await Promise.all([
    api(`/makeup-rights/${S.anRight.id}/confirm`, { method: 'POST', cookie: staff.cookie, body: { targetSessionId: k15s2.id } }),
    api(`/makeup-rights/${S.mk.right.id}/confirm`, { method: 'POST', cookie: staff2.cookie, body: { targetSessionId: k15s2.id } }),
  ]);
  const wins = [a, b].filter((x) => x.status < 300).length;
  const loser = [a, b].find((x) => x.status >= 400);
  const seats = (await sessionsAll()).find((x) => x.id === k15s2.id);
  S.k15s2 = k15s2;
  S.mk6Winner = a.status < 300 ? S.anRight : S.mk.right;
  const anSched = (await api('/me/schedule', { cookie: an.cookie })).json.sessions.some((x) => x.id === k15s2.id);
  return {
    pass: wins === 1 && loser?.status === 409 && seats.occupiedSeats <= seats.effectiveCapacity,
    actual: `trước khi bấm: An ${cA?.isEligible ? 'đạt' : 'loại'} (còn ${cA?.remainingSeats}), ${S.mk.student.studentName} ${cB?.isEligible ? 'đạt' : 'loại'}; kết quả: An ${msg(a)} | ${S.mk.student.studentName} ${msg(b)}; buổi K15#2 ${seats.occupiedSeats}/${seats.effectiveCapacity}; An thấy lịch bù trên cổng: ${anSched}`,
  };
});

await run('TC-MK-07', 'Tạo buổi bù riêng 1:1, không thu phí', async () => {
  const tram = (await rights()).find((x) => x.studentCode === 'HV-10' && x.status === 'PENDING_SLOT');
  S.tramRight = tram;
  const before = (await receipts()).length;
  const r = await api(`/makeup-rights/${tram.id}/private-session`, {
    method: 'POST',
    cookie: staff.cookie,
    body: { teacherId: 'demo-staff-mai', roomId: room('P-103').id, startTime: at(6, '03:00') },
  });
  const after = (await receipts()).length;
  S.tramSession = r.json?.session?.id;
  S.tramBooking = r.json?.booking?.id;
  const maiSees = (await api(`/schedule/week?from=${at(4).slice(0, 10)}&to=${at(10).slice(0, 10)}`, { cookie: mai.cookie })).json.sessions.some((x) => x.id === S.tramSession);
  const namSees = (await api(`/schedule/week?from=${at(4).slice(0, 10)}&to=${at(10).slice(0, 10)}`, { cookie: nam.cookie })).json.sessions.some((x) => x.id === S.tramSession);
  const st = (await rights()).find((x) => x.id === tram.id)?.status;
  return {
    pass: r.status === 201 && after === before && maiSees && !namSees && st === 'SCHEDULED',
    actual: `${msg(r)}; phiếu thu ${before} → ${after}; GV Mai Anh thấy buổi: ${maiSees}, GV Nam thấy: ${namSees}; quyền ${st}`,
  };
});

await run('TC-MK-08', 'Không đổi lịch bù; vắng buổi bù là hết lượt', async () => {
  // Step 1: the API must not offer a way to cancel a confirmed makeup booking (decision Đ3).
  const rel = await api(`/makeup-rights/${S.mk6Winner.id}/release-booking`, { method: 'POST', cookie: staff.cookie, body: { reason: 'QA: thử đổi lịch bù' } });
  const afterRel = (await rights()).find((x) => x.id === S.mk6Winner.id)?.status;
  // Step 2-3: student is absent at the confirmed makeup session.
  const rs = await roster(S.tramSession, mai.cookie);
  const entries = rs.roster.map((r) => ({ studentId: r.studentId, enrollmentId: r.enrollmentId, makeupBookingId: r.makeupBookingId, status: 'ABSENT', assessments: [] }));
  const lock = await api(`/sessions/${S.tramSession}/lock-attendance`, { method: 'POST', cookie: mai.cookie, body: { entries } });
  const tramRights = (await rights()).filter((x) => x.studentCode === 'HV-10');
  const st = tramRights.find((x) => x.id === S.tramRight.id)?.status;
  const step1 = rel.status >= 400;
  return {
    pass: step1 && lock.status === 201 && st === 'NO_SHOW' && tramRights.length === 1,
    actual: `Bước 1 hủy lịch bù đã xác nhận: ${msg(rel)} → quyền ${afterRel}${step1 ? '' : ' (vẫn hủy được, trái Đ3)'}; Bước 2 chốt Vắng buổi bù 1:1: ${msg(lock)}; quyền Trâm ${st}, tổng ${tramRights.length} quyền`,
  };
});

await run('TC-MK-09', 'Ngoại lệ báo nghỉ muộn được duyệt thì cấp quyền bù', async () => {
  const r1 = await api(`/leave-requests/${S.late.leaveId}/request-exception`, { method: 'POST', cookie: staff.cookie, body: { reason: 'QA: con ốm đột xuất, có giấy khám' } });
  const r2 = await api(`/leave-requests/${S.late.leaveId}/request-exception`, { method: 'POST', cookie: staff.cookie, body: { reason: 'QA lặp' } });
  const dec = await api(`/approvals/${r1.json?.approval?.id}/decision`, { method: 'POST', cookie: mgr.cookie, body: { decision: 'APPROVED', reviewerNote: 'QA duyệt' } });
  const got = (await rights()).find((x) => x.originalSessionId === tnS2.id && x.studentId === S.late.student.studentId);
  return {
    pass: r1.status === 201 && r2.status === 400 && dec.status === 201 && got?.status === 'PENDING_SLOT',
    actual: `trình: ${msg(r1)}; trình lặp: ${msg(r2)}; duyệt: ${dec.status} ${dec.json?.effectSummary || ''}; quyền: ${got?.status}`,
  };
});

// ---------------------------------------------------------------- EN
const gt = await classByCode('GT-CB1-K05');
const vy = await studentByCode('HV-06');
let gtEligible = await eligibleStudentsFor(gt.id);

await run('TC-EN-02', 'Chặn ghi danh trùng lớp và trùng lịch', async () => {
  const p = await preview(vy.id, gt.id);
  const dup = p.checks.find((c) => c.key === 'duplicateEnrollment');
  const conf = p.checks.find((c) => c.key === 'scheduleConflict');
  const r = await api('/enrollments/confirm', {
    method: 'POST',
    cookie: staff.cookie,
    body: { studentId: vy.id, classId: gt.id, payerName: 'QA', receivedAmount: 2400000, paymentMethod: 'CASH', idempotencyKey: key() },
  });
  return {
    pass: !dup.passed && !conf.passed && r.status === 400,
    actual: `điều kiện 2: ${dup.detail}; điều kiện 4: ${conf.detail}; xác nhận: ${msg(r)}`,
  };
});

await run('TC-EN-03', 'Chuyển khoản bắt buộc mã giao dịch', async () => {
  const s = gtEligible[0];
  const r = await api('/enrollments/confirm', {
    method: 'POST',
    cookie: staff.cookie,
    body: { studentId: s.id, classId: gt.id, payerName: 'QA', receivedAmount: 2400000, paymentMethod: 'BANK_TRANSFER', idempotencyKey: key() },
  });
  return { pass: r.status === 400, actual: msg(r) };
});

await run('TC-EN-04', 'Chỗ trống trừ cả người học bù', async () => {
  const k13 = await classByCode('PN-CB1-K13');
  const s = gtEligible[0];
  const p = await preview(s.id, k13.id);
  const seat = p.checks.find((c) => c.key === 'remainingSeats');
  return {
    pass: !seat.passed && /học bù/.test(p.seatSummary.limitingNote) && !/0 học bù/.test(p.seatSummary.limitingNote),
    actual: `${seat.detail}; ${p.seatSummary.limitingNote}`,
  };
});

const newStudent = async (label) =>
  (await api('/students', {
    method: 'POST',
    cookie: staff.cookie,
    body: { fullName: `Học viên QA ${label}`, phoneNumber: '0909000' + String(Date.now()).slice(-3), contactName: 'Phụ huynh QA', relationship: 'Phụ huynh', dateOfBirth: '2014-01-01' },
  })).json.student;

await run('TC-EN-01', 'Ghi danh và thu tiền mặt thành công', async () => {
  const s = await newStudent('EN01');
  const rev0 = await revenue();
  const c0 = (await classByCode('GT-CB1-K05')).enrollmentsCount;
  const r = await api('/enrollments/confirm', {
    method: 'POST',
    cookie: staff.cookie,
    body: { studentId: s.id, classId: gt.id, payerName: 'Phụ huynh QA', receivedAmount: 2400000, paymentMethod: 'CASH', idempotencyKey: key() },
  });
  const c1 = (await classByCode('GT-CB1-K05')).enrollmentsCount;
  const rev1 = await revenue();
  S.enrolled = s;
  return {
    pass: r.status === 201 && /^GD-/.test(r.json?.enrollment?.enrollmentCode) && /^PT-/.test(r.json?.receipt?.receiptCode) && c1 === c0 + 1 && rev1 - rev0 === 2400000,
    actual: `${s.fullName}: ${r.status} ${r.json?.enrollment?.enrollmentCode}/${r.json?.receipt?.receiptCode}; sĩ số ${c0} → ${c1}; doanh thu +${rev1 - rev0}`,
  };
});

await run('TC-AU-04', 'Cấp tài khoản Học viên và bắt đổi mật khẩu lần đầu', async () => {
  const noEnroll = await newStudent('AU04');
  const denied = await api(`/accounts/students/${noEnroll.id}/provision`, { method: 'POST', cookie: staff.cookie, body: {} });
  const r = await api(`/accounts/students/${S.enrolled.id}/provision`, { method: 'POST', cookie: staff.cookie, body: {} });
  const again = await api(`/accounts/students/${S.enrolled.id}/provision`, { method: 'POST', cookie: staff.cookie, body: {} });
  const email = r.json?.account?.email;
  const temp = r.json?.temporaryPassword;
  const l1 = await login(email, temp);
  const me = await api('/auth/me', { cookie: l1.cookie });
  const newPw = `QaNew-${Date.now()}!`;
  const cp = await api('/auth/change-password', { method: 'POST', cookie: l1.cookie, body: { currentPassword: temp, newPassword: newPw } });
  const oldLogin = await login(email, temp);
  const newLogin = await login(email, newPw);
  const me2 = await api('/auth/me', { cookie: newLogin.cookie });
  return {
    pass: denied.status === 400 && r.status === 201 && again.json?.alreadyExists === true && me.json?.user?.mustChangePassword === true && cp.status === 200 && !oldLogin.cookie && !!newLogin.cookie && me2.json?.user?.mustChangePassword === false,
    actual: `chưa ghi danh: ${msg(denied)}; cấp: ${r.status} ${email}; cấp lần 2: alreadyExists=${again.json?.alreadyExists}; lần đầu mustChangePassword=${me.json?.user?.mustChangePassword}; đổi mật khẩu ${cp.status}; mật khẩu tạm sau đổi: ${oldLogin.status}; mật khẩu mới: ${newLogin.status}, mustChangePassword=${me2.json?.user?.mustChangePassword}`,
  };
});

await run('TC-EN-06', 'Gửi lặp cùng khóa chống trùng chỉ sinh một phiếu thu', async () => {
  gtEligible = await eligibleStudentsFor(gt.id);
  const s = gtEligible[0];
  const k = key();
  S.bankRef = `QA-VCB-${Date.now()}`;
  const body = { studentId: s.id, classId: gt.id, payerName: 'QA', receivedAmount: 2400000, paymentMethod: 'BANK_TRANSFER', bankReference: S.bankRef, idempotencyKey: k };
  const before = (await receipts()).length;
  const [a, b] = await Promise.all([
    api('/enrollments/confirm', { method: 'POST', cookie: staff.cookie, body }),
    api('/enrollments/confirm', { method: 'POST', cookie: staff.cookie, body }),
  ]);
  const c = await api('/enrollments/confirm', { method: 'POST', cookie: staff.cookie, body });
  const after = (await receipts()).length;
  const codes = [a, b, c].map((x) => x.json?.receipt?.receiptCode || msg(x));
  return {
    pass: after - before === 1 && new Set(codes).size === 1,
    actual: `${s.fullName}: 2 lần gửi đồng thời + 1 lần gửi lại → [${codes.join(', ')}]; số phiếu ${before} → ${after}`,
  };
});

await run('TC-EN-07', 'Mã giao dịch ngân hàng không dùng lại được', async () => {
  gtEligible = await eligibleStudentsFor(gt.id);
  const s = gtEligible[0];
  const before = (await receipts()).length;
  const r = await api('/enrollments/confirm', {
    method: 'POST',
    cookie: staff.cookie,
    body: { studentId: s.id, classId: gt.id, payerName: 'QA', receivedAmount: 2400000, paymentMethod: 'BANK_TRANSFER', bankReference: S.bankRef, idempotencyKey: key() },
  });
  const after = (await receipts()).length;
  return { pass: r.status === 409 && after === before, actual: `${msg(r)}; số phiếu ${before} → ${after}` };
});

await run('TC-EN-05', 'Hai quầy giành chỗ cuối của lớp', async () => {
  gtEligible = await eligibleStudentsFor(gt.id);
  let g = await classByCode('GT-CB1-K05');
  // Fill seats until exactly one remains.
  while (g.minRemainingSeats > 1 && gtEligible.length > 2) {
    const s = gtEligible.shift();
    await api('/enrollments/confirm', {
      method: 'POST',
      cookie: staff.cookie,
      body: { studentId: s.id, classId: gt.id, payerName: 'QA', receivedAmount: 2400000, paymentMethod: 'CASH', idempotencyKey: key() },
    });
    g = await classByCode('GT-CB1-K05');
  }
  if (g.minRemainingSeats !== 1 || gtEligible.length < 2) return { status: 'BLOCKED', actual: `không dựng được lớp còn đúng 1 chỗ (còn ${g.minRemainingSeats}, ${gtEligible.length} học viên đủ điều kiện)` };
  const [s1, s2] = gtEligible;
  const staff2 = await login('staff');
  const pf0 = (await api('/pending-funds', { cookie: staff.cookie })).json.pendingFunds.length;
  const [a, b] = await Promise.all([
    api('/enrollments/confirm', { method: 'POST', cookie: staff.cookie, body: { studentId: s1.id, classId: gt.id, payerName: 'QA quầy 1', receivedAmount: 2400000, paymentMethod: 'CASH', idempotencyKey: key() } }),
    api('/enrollments/confirm', { method: 'POST', cookie: staff2.cookie, body: { studentId: s2.id, classId: gt.id, payerName: 'QA quầy 2', receivedAmount: 2400000, paymentMethod: 'CASH', idempotencyKey: key() } }),
  ]);
  const pf = (await api('/pending-funds', { cookie: staff.cookie })).json.pendingFunds;
  const g2 = await classByCode('GT-CB1-K05');
  const enrolled = [a, b].filter((x) => x.json?.enrollment).length;
  const toPending = [a, b].filter((x) => x.json?.pendingFund).length;
  S.lostFund = [a, b].find((x) => x.json?.pendingFund)?.json?.pendingFund;
  S.lostStudent = a.json?.pendingFund ? s1 : s2;
  return {
    pass: enrolled === 1 && toPending === 1 && pf.length === pf0 + 1 && g2.minRemainingSeats === 0,
    actual: `quầy 1 (${s1.fullName}): ${a.status} ${a.json?.outcomeType || msg(a)}; quầy 2 (${s2.fullName}): ${b.status} ${b.json?.outcomeType || msg(b)}; tiền chờ ${pf0} → ${pf.length}; chỗ còn ${g2.minRemainingSeats}`,
  };
});

await run('TC-EN-08', 'Phân bổ tiền chờ sang lớp khác', async () => {
  if (!S.lostFund) return { status: 'BLOCKED', actual: 'không có khoản tiền chờ từ TC-EN-05' };
  const targets = (await classes()).filter((c) => c.status === 'ENROLLING' && c.minRemainingSeats > 0 && c.id !== gt.id);
  let target = null;
  for (const c of targets) if ((await preview(S.lostStudent.id, c.id)).canEnrollCleanly) target = c;
  if (!target) {
    // Create a fresh class so the allocation has a valid destination.
    const r = await api('/classes', { method: 'POST', cookie: staff.cookie, body: classBody({ firstSessionStart: at(24, '08:00'), sessionsToGenerate: 2 }) });
    target = (await classes()).find((c) => c.id === r.json?.courseClass?.id);
  }
  const rev0 = await revenue();
  const rc0 = (await receipts()).length;
  const r = await api(`/pending-funds/${S.lostFund.id}/allocate`, { method: 'POST', cookie: staff.cookie, body: { classId: target.id } });
  const rev1 = await revenue();
  const rc1 = (await receipts()).length;
  const pf = (await api('/pending-funds', { cookie: staff.cookie })).json.pendingFunds.find((x) => x.id === S.lostFund.id);
  return {
    pass: r.status === 201 && pf?.status === 'ALLOCATED' && pf?.remainingBalance === 0 && rc1 === rc0,
    actual: `${S.lostStudent.fullName} → ${target.classCode}: ${msg(r)}; tiền chờ ${pf?.status}, dư ${pf?.remainingBalance}; phiếu thu ${rc0} → ${rc1}; doanh thu đã ghi danh +${rev1 - rev0}`,
  };
});

// ---------------------------------------------------------------- AT
await run('TC-AT-01', 'Giảng viên chỉ thấy buổi mình dạy', async () => {
  const mine = (await api('/schedule/week?from=2026-11-01&to=2027-03-31', { cookie: nam.cookie })).json.sessions;
  const others = mine.filter((x) => x.teacherId !== 'demo-staff-teacher');
  const modes = [...new Set(mine.map((x) => x.deliveryMode))].join('+');
  const foreign = await api('/schedule/week?teacherId=demo-staff-mai', { cookie: nam.cookie });
  const leak = (foreign.json?.sessions || []).some((x) => x.teacherId === 'demo-staff-mai');
  return { pass: mine.length > 0 && others.length === 0 && !leak, actual: `${mine.length} buổi, ${others.length} buổi của người khác, hình thức ${modes}; lọc theo GV khác lộ dữ liệu: ${leak}` };
});

const k12s3 = (await sessionsAll()).find((x) => x.classCode === 'PN-CB1-K12' && x.sessionNumber === 3);

await run('TC-AT-02', 'Vắng thì không nhận đánh giá (gọi thẳng API)', async () => {
  const rs = await roster(k12s3.id, nam.cookie);
  const skill = rs.skills[0].id;
  const entries = rs.roster.map((r, i) => ({
    studentId: r.studentId,
    enrollmentId: r.enrollmentId,
    makeupBookingId: r.makeupBookingId,
    status: i === 0 ? 'ABSENT' : 'PRESENT',
    assessments: i === 0 ? [{ skillReferenceId: skill, level: 'ACHIEVED', comment: 'QA' }] : [],
  }));
  const r = await api(`/sessions/${k12s3.id}/lock-attendance`, { method: 'POST', cookie: nam.cookie, body: { entries } });
  const st = (await roster(k12s3.id, nam.cookie)).session.status;
  return { pass: r.status === 400 && st === 'SCHEDULED', actual: `${msg(r)}; buổi vẫn ${st}` };
});

await run('TC-AT-06', 'Đã báo nghỉ nhưng đến học: không cấp quyền bù', async () => {
  const rs = await roster(k12s3.id, nam.cookie);
  const target = rs.roster.find((r) => r.studentCode !== 'HV-01' && r.entryType === 'REGULAR');
  S.at6 = target;
  const lr = await api('/leave-requests', {
    method: 'POST',
    cookie: staff.cookie,
    body: { enrollmentId: target.enrollmentId, originalSessionId: k12s3.id, reportedAt: new Date(new Date(k12s3.startTime).getTime() - 48 * 3600_000).toISOString(), reason: 'QA: báo nghỉ nhưng vẫn đến' },
  });
  const flagged = (await roster(k12s3.id, nam.cookie)).roster.find((r) => r.studentId === target.studentId)?.hasValidLeaveNotice;
  return { pass: lr.status === 201 && flagged === true, actual: `${target.studentName}: báo nghỉ ${msg(lr)}; danh sách điểm danh có nhãn Đã báo nghỉ: ${flagged} (kết quả cấp quyền kiểm ở TC-AT-03)` };
});

await run('TC-AT-03', 'Chốt buổi lưu điểm danh và đánh giá 3 mức; không chốt lại', async () => {
  const rs = await roster(k12s3.id, nam.cookie);
  const [sk1, sk2] = rs.skills;
  const entries = rs.roster.map((r) => ({
    studentId: r.studentId,
    enrollmentId: r.enrollmentId,
    makeupBookingId: r.makeupBookingId,
    status: 'PRESENT',
    note: 'QA',
    assessments: [
      { skillReferenceId: sk1.id, level: 'ACHIEVED', practiceSegment: 'QA đoạn 1', comment: 'QA đạt' },
      { skillReferenceId: sk2.id, level: 'PRACTICING', practiceSegment: 'QA đoạn 2', comment: 'QA đang luyện' },
    ],
  }));
  const r = await api(`/sessions/${k12s3.id}/lock-attendance`, { method: 'POST', cookie: nam.cookie, body: { entries } });
  const again = await api(`/sessions/${k12s3.id}/lock-attendance`, { method: 'POST', cookie: nam.cookie, body: { entries } });
  const anEnr = rs.roster.find((x) => x.studentCode === 'HV-01');
  const prog = (await api(`/enrollments/${anEnr.enrollmentId}/progress`, { cookie: nam.cookie })).json;
  const hist = JSON.stringify(prog).includes('QA đạt');
  const noRight = !(await rights()).some((x) => x.originalSessionId === k12s3.id && x.studentId === S.at6.studentId);
  const staffLock = await api(`/sessions/${k12s3.id}/lock-attendance`, { method: 'POST', cookie: staff.cookie, body: { entries } });
  return {
    pass: r.status === 201 && again.status === 400 && hist && noRight && staffLock.status === 403,
    actual: `chốt: ${msg(r)}; chốt lại: ${msg(again)}; hồ sơ tiến bộ có đánh giá mới: ${hist}; người báo nghỉ nhưng có mặt không có quyền bù: ${noRight}; Giáo vụ gọi chốt: ${staffLock.status}`,
  };
});

await run('TC-AT-04', 'Đánh giá ở buổi bù ghi về hồ sơ khóa gốc', async () => {
  const nhi = (await rights()).find((x) => x.studentCode === 'HV-08' && x.status === 'SCHEDULED');
  const target = nhi.confirmedBooking.targetSessionId;
  const rs = await roster(target, mai.cookie);
  const mk = rs.roster.find((r) => r.makeupBookingId);
  const skill = rs.skills[0].id;
  const entries = rs.roster.map((r) => ({
    studentId: r.studentId,
    enrollmentId: r.enrollmentId,
    makeupBookingId: r.makeupBookingId,
    status: 'PRESENT',
    assessments: r.makeupBookingId ? [{ skillReferenceId: skill, level: 'PRACTICING', comment: 'QA buổi bù' }] : [],
  }));
  const r = await api(`/sessions/${target}/lock-attendance`, { method: 'POST', cookie: mai.cookie, body: { entries } });
  const st = (await rights()).find((x) => x.id === nhi.id)?.status;
  const prog = (await api(`/enrollments/${mk.enrollmentId}/progress`, { cookie: mai.cookie })).json;
  const onOriginal = JSON.stringify(prog).includes('QA buổi bù');
  return {
    pass: r.status === 201 && st === 'USED' && mk.enrollmentId !== undefined && onOriginal,
    actual: `${mk.studentName} học bù tại ${rs.session.classCode}: chốt ${msg(r)}; ghi danh dùng để lưu: ${mk.enrollmentId === nhi.enrollmentId ? 'gốc' : mk.enrollmentId}; quyền ${st}; hồ sơ khóa gốc có đánh giá: ${onOriginal}`,
  };
});

await run('TC-AT-07', 'Đề nghị sửa sau chốt giữ nguyên dữ liệu gốc', async () => {
  const anRow = (await roster(k12s3.id, nam.cookie)).roster.find((x) => x.studentCode === 'HV-01');
  const r = await api(`/sessions/${k12s3.id}/request-post-lock-edit`, {
    method: 'POST',
    cookie: nam.cookie,
    body: { editKind: 'ATTENDANCE', studentId: anRow.studentId, proposedStatus: 'ABSENT', reason: 'QA: ghi nhầm Có mặt' },
  });
  const still = (await roster(k12s3.id, nam.cookie)).roster.find((x) => x.studentCode === 'HV-01').attendanceStatus;
  const listed = (await approvals()).some((a) => a.id === r.json?.approval?.id && a.status === 'PENDING');
  S.at7 = r.json?.approval?.id;
  const other = await api(`/sessions/${k12s3.id}/request-post-lock-edit`, {
    method: 'POST',
    cookie: mai.cookie,
    body: { editKind: 'ATTENDANCE', studentId: anRow.studentId, proposedStatus: 'ABSENT', reason: 'QA' },
  });
  return {
    pass: r.status === 201 && still === 'PRESENT' && listed && other.status === 403,
    actual: `${msg(r)}; điểm danh hiện tại ${still}; hiện ở Phê duyệt: ${listed}; GV không phụ trách gửi: ${other.status}`,
  };
});

// ---------------------------------------------------------------- AP
await run('TC-AP-01', 'Đề nghị có khung Trước/Sau, lý do, người gửi', async () => {
  const list = (await approvals()).filter((a) => a.status === 'PENDING');
  const ok = list.every((a) => a.beforeSnapshot && a.proposedSnapshot && a.reason && a.requestedByName && a.createdAt);
  return { pass: list.length > 0 && ok, actual: `${list.length} đề nghị chờ duyệt: ${list.map((a) => a.approvalType).join(', ')}` };
});

await run('TC-AP-02', 'Duyệt Vắng → Có mặt thu hồi quyền bù chưa dùng', async () => {
  const k12s2 = (await sessionsAll()).find((x) => x.classCode === 'PN-CB1-K12' && x.sessionNumber === 2);
  const anRight = (await rights()).find((x) => x.originalSessionId === k12s2.id && x.studentCode === 'HV-01');
  const before = anRight?.status;
  const req = await api(`/sessions/${k12s2.id}/request-post-lock-edit`, {
    method: 'POST',
    cookie: nam.cookie,
    body: { editKind: 'ATTENDANCE', studentId: anRight.studentId, proposedStatus: 'PRESENT', reason: 'QA: An thực tế có đến lớp' },
  });
  const id = req.json?.approval?.id;
  const dec = await api(`/approvals/${id}/decision`, { method: 'POST', cookie: mgr.cookie, body: { decision: 'APPROVED', reviewerNote: 'QA' } });
  const again = await api(`/approvals/${id}/decision`, { method: 'POST', cookie: mgr.cookie, body: { decision: 'APPROVED' } });
  const after = (await rights()).find((x) => x.id === anRight.id)?.status;
  const att = (await roster(k12s2.id, nam.cookie)).roster.find((x) => x.studentCode === 'HV-01')?.attendanceStatus;
  return {
    pass: dec.status === 201 && after === 'REVOKED' && att === 'PRESENT' && again.status === 400,
    actual: `quyền trước ${before}; duyệt: ${dec.status} "${dec.json?.effectSummary}"; quyền sau ${after}; điểm danh ${att}; duyệt lần 2: ${msg(again)}`,
  };
});

await run('TC-AP-03', 'Duyệt hoàn trả tiền chờ', async () => {
  const ap = (await approvals()).find((a) => a.approvalType === 'PENDING_FUND_REFUND' && a.status === 'PENDING');
  const rev0 = await revenue();
  const dec = await api(`/approvals/${ap.id}/decision`, { method: 'POST', cookie: mgr.cookie, body: { decision: 'APPROVED', reviewerNote: 'QA' } });
  const rev1 = await revenue();
  const pf = (await api('/pending-funds', { cookie: staff.cookie })).json.pendingFunds.find((x) => x.id === ap.referenceId);
  return {
    pass: dec.status === 201 && pf?.status === 'REFUNDED' && pf?.remainingBalance === 0 && rev0 === rev1,
    actual: `duyệt: ${dec.status} "${dec.json?.effectSummary}"; tiền chờ ${pf?.status}, dư ${pf?.remainingBalance}; doanh thu ${rev0} → ${rev1}`,
  };
});

await run('K2-check', '(Bằng chứng K2) Duyệt Có mặt → Vắng sau chốt', async () => {
  if (!S.at7) return { status: 'BLOCKED', actual: 'không có đề nghị từ TC-AT-07' };
  const anRow0 = (await roster(k12s3.id, nam.cookie)).roster.find((x) => x.studentCode === 'HV-01');
  const effective0 = anRow0.assessments.filter((a) => a.level !== 'NOT_ASSESSED').length;
  const dec = await api(`/approvals/${S.at7}/decision`, { method: 'POST', cookie: mgr.cookie, body: { decision: 'APPROVED', reviewerNote: 'QA K2' } });
  const anRow = (await roster(k12s3.id, nam.cookie)).roster.find((x) => x.studentCode === 'HV-01');
  const effective = anRow.assessments.filter((a) => a.level !== 'NOT_ASSESSED').length;
  return {
    status: 'INFO',
    actual: `duyệt ${dec.status} "${dec.json?.effectSummary || ''}"; điểm danh ${anRow.attendanceStatus}; đánh giá còn hiệu lực ${effective0} → ${effective}`,
  };
});

await run('K3-check', '(BUG-03) Không duyệt đề nghị trùng hoặc dữ liệu đã cũ', async () => {
  const row = async () => (await roster(k12s3.id, nam.cookie)).roster.find((x) => x.studentCode === 'HV-01');
  const r0 = await row();
  const ask = (to, why) =>
    api(`/sessions/${k12s3.id}/request-post-lock-edit`, {
      method: 'POST',
      cookie: nam.cookie,
      body: { editKind: 'ATTENDANCE', studentId: r0.studentId, proposedStatus: to, reason: why },
    });
  const decide = (id) => (id ? api(`/approvals/${id}/decision`, { method: 'POST', cookie: mgr.cookie, body: { decision: 'APPROVED', reviewerNote: 'QA K3' } }) : null);
  const flip = r0.attendanceStatus === 'ABSENT' ? 'PRESENT' : 'ABSENT';
  const back = flip === 'PRESENT' ? 'ABSENT' : 'PRESENT';
  // A and B propose the same change while A is still pending.
  const a = await ask(flip, 'QA K3: đề nghị A');
  const b = await ask(flip, 'QA K3: đề nghị B trùng A');
  const da = await decide(a.json?.approval?.id);
  // C is created on the new state, then D changes the same cell before C is decided.
  const c = await ask(back, 'QA K3: đề nghị C');
  const d = await ask(back, 'QA K3: đề nghị D trùng C');
  const dd = await decide(d.json?.approval?.id);
  const dc = await decide(c.json?.approval?.id);
  const db = await decide(b.json?.approval?.id);
  const dupBlocked = b.status >= 400 || (db && db.status >= 400);
  const staleBlocked = !c.json?.approval || !dd || dd.status >= 400 || (dc && dc.status >= 400);
  const show = (x) => (x ? msg(x) : 'không có');
  return {
    pass: da?.status < 300 && dupBlocked && staleBlocked,
    actual: `ban đầu ${r0.attendanceStatus}; A: ${show(a)} → duyệt ${show(da)}; B (trùng A): ${show(b)}; C: ${show(c)}; D (trùng C): ${show(d)} → duyệt ${show(dd)}; duyệt C sau D: ${show(dc)}; duyệt B cuối: ${show(db)}; cuối cùng ${(await row()).attendanceStatus}`,
  };
});

// ---------------------------------------------------------------- ST
await run('TC-ST-01', 'Học viên xem lịch, giáo trình, tiến bộ, học bù, biên nhận', async () => {
  const out = {};
  for (const p of ['/me/schedule', '/me/progress', '/me/makeup-rights', '/me/receipts']) {
    const r = await api(p, { cookie: an.cookie });
    out[p] = r.status;
  }
  const sched = (await api('/me/schedule', { cookie: an.cookie })).json.sessions;
  const withTopic = sched.every((x) => x.topicCode && x.topicTitle);
  return { pass: Object.values(out).every((s) => s === 200) && withTopic, actual: `${JSON.stringify(out)}; ${sched.length} buổi, đều có chủ đề giáo trình: ${withTopic}` };
});

await run('TC-ST-02', 'Học viên lớp online lấy được link, lịch không chứa link', async () => {
  const sched = await api('/me/schedule', { cookie: binh.cookie });
  const leaks = /meet\.google|zoom\.us/.test(JSON.stringify(sched.json));
  const online = sched.json.sessions.find((x) => x.mode === 'ONLINE');
  S.binhOnline = online.id;
  const link = await api(`/me/sessions/${online.id}/meeting-link`, { cookie: binh.cookie });
  return { pass: !leaks && link.status === 200 && /^https:\/\//.test(link.json?.onlineMeetingUrl), actual: `lịch chứa link: ${leaks}; lấy link: ${link.status} ${link.json?.onlineMeetingUrl}` };
});

await run('TC-ST-03', 'Người không thuộc lớp không lấy được link', async () => {
  const r = await api(`/me/sessions/${S.binhOnline}/meeting-link`, { cookie: an.cookie });
  return { pass: r.status === 403 && !JSON.stringify(r.json).includes('http'), actual: msg(r) };
});

// ---------------------------------------------------------------- PA
await run('TC-PA-01', 'Sửa tham số và khôi phục', async () => {
  const list = (await api('/parameters', { cookie: mgr.cookie })).json.parameters;
  const p5 = list.find((p) => p.paramOrder === 5);
  const original = p5.expectedValue;
  const r = await api(`/parameters/${p5.id}`, { method: 'PATCH', cookie: mgr.cookie, body: { expectedValue: '15 phút' } });
  const byStaff = await api(`/parameters/${p5.id}`, { method: 'PATCH', cookie: staff.cookie, body: { expectedValue: '20 phút' } });
  const back = await api(`/parameters/${p5.id}`, { method: 'PATCH', cookie: mgr.cookie, body: { expectedValue: original } });
  const audit = (await api('/audit-logs', { cookie: mgr.cookie })).json;
  const n = JSON.stringify(audit).split('ROOM_BUFFER').length - 1 || JSON.stringify(audit).split('Khoảng đệm').length - 1;
  return {
    pass: r.status === 200 && r.json.parameter.expectedValue === '15 phút' && byStaff.status === 403 && back.status === 200,
    actual: `Quản lý sửa: ${r.status} → ${r.json?.parameter?.expectedValue}; Giáo vụ sửa: ${byStaff.status}; khôi phục ${back.status} → ${back.json?.parameter?.expectedValue}; dòng nhật ký liên quan: ${n}`,
  };
});

const out = process.argv[2];
const summary = results.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});
console.log('\nSUMMARY', JSON.stringify(summary));
if (out) writeFileSync(out, JSON.stringify({ ranAt: new Date().toISOString(), base: String(new URL('/', process.env.QA_URL || 'http://127.0.0.1:3000')), summary, results }, null, 2));
