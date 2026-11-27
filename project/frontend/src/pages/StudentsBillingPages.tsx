import { useEffect, useMemo, useState } from 'react';
import { Button, Input, InputNumber, Modal, Select } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError, type User } from '../api';
import { CheckIcon, EditIcon, PlusIcon, UserShieldIcon, XIcon } from '../components/Icons';
import { useToast } from '../components/ToastContext';
import { printReceiptDocument } from '../utils/printDocument';
import {
  consultationStatusMeta,
  EmptyState,
  formatDateTimeVi,
  formatDateVi,
  formatVnd,
  InlineSkeleton,
  modeLabel,
  NoticeBanner,
  PageHeader,
  pendingFundStatusMeta,
  SegmentedFilter,
  StatusPill,
  TableCardSkeleton,
  useConfirmAction,
  waitlistStatusMeta,
} from '../components/UiPrimitives';

export function StudentsPage({ user }: { user: User }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const toast = useToast();

  const [tab, setTab] = useState<'STUDENTS' | 'WAITLIST'>('STUDENTS');
  const [q, setQ] = useState('');

  // Add Student Modal
  const [addOpen, setAddOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [relationship, setRelationship] = useState('Phụ huynh');
  const [addErr, setAddErr] = useState('');

  // One-Touch Enrollment + Tuition Modal
  const [enrollOpen, setEnrollOpen] = useState(searchParams.get('enroll') === '1');
  const [selStudentId, setSelStudentId] = useState('');
  const [selClassId, setSelClassId] = useState('');
  const [payerName, setPayerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER'>('CASH');
  const [bankReference, setBankReference] = useState('');
  const [receivedAmount, setReceivedAmount] = useState(2400000);
  const [idempotencyKey, setIdempotencyKey] = useState(() => `enr-${Date.now()}`);
  const [enrollErr, setEnrollErr] = useState('');
  const [enrollResult, setEnrollResult] = useState<Record<string, unknown> | null>(null);

  // Provision Student Account modal
  const [provisionResult, setProvisionResult] = useState<{
    email: string;
    password?: string;
    message: string;
  } | null>(null);
  const [provisionErr, setProvisionErr] = useState('');

  // Edit Student Modal
  const [editStudent, setEditStudent] = useState<Record<string, unknown> | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editContactName, setEditContactName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRel, setEditRel] = useState('Phụ huynh');
  const [editNotes, setEditNotes] = useState('');
  const [editErr, setEditErr] = useState('');

  const studentsQuery = useQuery({ queryKey: ['students', q], queryFn: () => api.students(q) });
  const classesQuery = useQuery({ queryKey: ['classes'], queryFn: () => api.classes() });
  const waitlistQuery = useQuery({ queryKey: ['waitlist'], queryFn: () => api.waitlistAndConsultations() });

  const previewQuery = useQuery({
    queryKey: ['enrollment-preview', selStudentId, selClassId],
    queryFn: () => api.previewEnrollment(selStudentId, selClassId),
    enabled: enrollOpen && Boolean(selStudentId) && Boolean(selClassId),
  });

  useEffect(() => {
    if (previewQuery.data) {
      const stu = previewQuery.data.student as Record<string, unknown>;
      const cls = previewQuery.data.courseClass as Record<string, unknown>;
      if (!payerName && stu?.payerSuggestion) setPayerName(String(stu.payerSuggestion));
      if (cls?.committedTuitionFee) setReceivedAmount(Number(cls.committedTuitionFee));
    }
  }, [previewQuery.data, payerName]);

  const addStudentMutation = useMutation({
    mutationFn: () => api.createStudent({ fullName, contactName, phoneNumber, relationship }),
    onSuccess: (res) => {
      setAddOpen(false);
      setFullName('');
      setContactName('');
      setPhoneNumber('');
      void qc.invalidateQueries({ queryKey: ['students'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      const createdId = res?.student?.id ? String(res.student.id) : '';
      toast({
        message: 'Thêm hồ sơ học viên thành công.',
        undoSuccessMessage: 'Đã xóa hồ sơ học viên vừa thêm.',
        onUndo: createdId
          ? async () => {
              await api.deleteStudent(createdId);
              void qc.invalidateQueries({ queryKey: ['students'] });
              void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
            }
          : undefined,
      });
    },
    onError: (err) => setAddErr(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể tạo hồ sơ.'),
  });

  const confirmEnrollMutation = useMutation({
    mutationFn: () =>
      api.confirmEnrollment({
        studentId: selStudentId,
        classId: selClassId,
        payerName,
        receivedAmount,
        paymentMethod,
        bankReference: paymentMethod === 'BANK_TRANSFER' ? bankReference : undefined,
        idempotencyKey,
      }),
    onSuccess: (res) => {
      setEnrollResult(res);
      void qc.invalidateQueries({ queryKey: ['students'] });
      void qc.invalidateQueries({ queryKey: ['classes'] });
      void qc.invalidateQueries({ queryKey: ['receipts'] });
      void qc.invalidateQueries({ queryKey: ['pending-funds'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({
        message: 'Xác nhận ghi danh & phát hành phiếu thu thành công.',
      });
    },
    onError: (err) => {
      setEnrollErr(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể xác nhận ghi danh.');
    },
  });

  const provisionMutation = useMutation({
    mutationFn: (studentId: string) => api.provisionStudentAccount(studentId),
    onSuccess: (res) => {
      setProvisionErr('');
      setProvisionResult({
        email: String(res.account.email),
        password: res.temporaryPassword,
        message: res.message,
      });
      void qc.invalidateQueries({ queryKey: ['students'] });
      void qc.invalidateQueries({ queryKey: ['accounts'] });
      const accountId = res.account?.id ? String(res.account.id) : '';
      toast({
        message: 'Cấp tài khoản học viên thành công.',
        description: res.message,
        undoSuccessMessage: 'Đã khóa tài khoản vừa cấp.',
        onUndo:
          !res.alreadyExists && accountId
            ? async () => {
                await api.toggleAccountStatus(accountId, false);
                void qc.invalidateQueries({ queryKey: ['accounts'] });
                void qc.invalidateQueries({ queryKey: ['students'] });
              }
            : undefined,
      });
    },
    onError: (err) => {
      setProvisionErr(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể cấp tài khoản học viên lúc này.');
    },
  });

  const updateStudentMutation = useMutation({
    mutationFn: () =>
      api.updateStudent(String(editStudent!.id), {
        fullName: editFullName,
        contactName: editContactName,
        phoneNumber: editPhone,
        relationship: editRel,
        learningNotes: editNotes,
      }),
    onSuccess: (res) => {
      setEditStudent(null);
      setEditErr('');
      void qc.invalidateQueries({ queryKey: ['students'] });
      toast({ message: 'Cập nhật hồ sơ học viên thành công.', description: res.message });
    },
    onError: (err) =>
      setEditErr(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể cập nhật hồ sơ học viên.'),
  });

  const students = studentsQuery.data ?? [];
  const enrollingClasses = (classesQuery.data ?? []).filter((c) => c.status === 'ENROLLING');
  const previewChecks = (previewQuery.data?.checks as Array<{ key: string; label: string; passed: boolean; detail: string }>) ?? [];

  useEffect(() => {
    if (!enrollOpen) return;
    if (!selStudentId && students.length > 0) setSelStudentId(String(students[0].id));
    if (!selClassId && enrollingClasses.length > 0) setSelClassId(String(enrollingClasses[0].id));
  }, [enrollOpen, selStudentId, selClassId, students, enrollingClasses]);

  function openEnrollModal(preStudentId = '') {
    setEnrollResult(null);
    setEnrollErr('');
    setPayerName('');
    setBankReference('');
    setIdempotencyKey(`enr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    if (preStudentId) setSelStudentId(preStudentId);
    else if (!selStudentId && students[0]) setSelStudentId(String(students[0].id));
    if (!selClassId && enrollingClasses[0]) setSelClassId(String(enrollingClasses[0].id));
    setEnrollOpen(true);
  }

  return (
    <>
      <PageHeader
        title="Học viên, Tư vấn & Ghi danh một chạm"
        subtitle="Tra cứu hồ sơ học viên, quản lý danh sách chờ, thu đủ học phí trọn khóa và cấp tài khoản cổng học viên."
        actions={
          <>
            <button type="button" className="hm-btn hm-btn-secondary" onClick={() => setAddOpen(true)}>
              <PlusIcon />
              Thêm học viên
            </button>
            <button type="button" className="hm-btn hm-btn-primary" onClick={() => openEnrollModal()}>
              <PlusIcon />
              Ghi danh & Thu học phí
            </button>
          </>
        }
      />

      {provisionErr && <NoticeBanner tone="coral">{provisionErr}</NoticeBanner>}

      <div className="hm-card">
        <div className="hm-toolbar">
          <SegmentedFilter
            ariaLabel="Chế độ danh sách học viên hoặc tư vấn"
            value={tab}
            options={[
              { value: 'STUDENTS', label: `Hồ sơ học viên (${students.length})` },
              {
                value: 'WAITLIST',
                label: `Tư vấn & Danh sách chờ (${(waitlistQuery.data?.consultations.length ?? 0) + (waitlistQuery.data?.waitlist.length ?? 0)})`,
              },
            ]}
            onChange={setTab}
          />
          {tab === 'STUDENTS' && (
            <input
              aria-label="Tìm học viên theo mã HV, họ tên hoặc số điện thoại"
              className="hm-input"
              style={{ width: 280, maxWidth: '100%' }}
              placeholder="Tìm mã HV, họ tên, số điện thoại…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          )}
        </div>

        {tab === 'STUDENTS' ? (
          studentsQuery.isPending ? (
            <TableCardSkeleton rows={5} />
          ) : studentsQuery.isError ? (
            <NoticeBanner tone="coral" onRetry={() => void studentsQuery.refetch()}>
              Chưa tải được danh sách học viên.
            </NoticeBanner>
          ) : (
            <div className="hm-table-wrap">
              <table className="hm-table hm-table-responsive">
                <thead>
                  <tr>
                    <th>Học viên</th>
                    <th>Người liên hệ chính</th>
                    <th>Lớp đang theo học</th>
                    <th>Tài khoản cổng HV</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((st) => {
                    const contact = st.primaryContact as Record<string, unknown> | null;
                    const activeEnrollments = (st.activeEnrollments as Array<Record<string, unknown>>) ?? [];
                    return (
                      <tr
                        key={String(st.id)}
                        className="hm-clickable-row"
                        onClick={() => navigate(`/app/students/${String(st.id)}`)}
                      >
                        <td data-label="Học viên">
                          <Link
                            to={`/app/students/${String(st.id)}`}
                            className="hm-entity-link"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <strong>{String(st.fullName)}</strong>
                          </Link>
                          <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(st.studentCode)}</div>
                        </td>
                        <td data-label="Người liên hệ chính">
                          <div>{contact ? String(contact.fullName) : '—'}</div>
                          <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                            {contact ? `${String(contact.phoneNumber)} · ${String(contact.relationship)}` : ''}
                          </span>
                        </td>
                        <td data-label="Lớp đang theo học" onClick={(e) => e.stopPropagation()}>
                          {activeEnrollments.length === 0 ? (
                            <span style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>Chưa có lớp hiệu lực</span>
                          ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {activeEnrollments.map((ae) => (
                                <Link key={String(ae.enrollmentId)} to={`/app/classes/${String(ae.classId)}`}>
                                  <StatusPill tone={ae.deliveryMode === 'ONLINE' ? 'brand' : 'mint'}>
                                    {String(ae.classCode)}
                                  </StatusPill>
                                </Link>
                              ))}
                            </div>
                          )}
                        </td>
                        <td data-label="Tài khoản cổng HV" onClick={(e) => e.stopPropagation()}>
                          {st.hasAccount ? (
                            <StatusPill tone="mint">{String(st.accountEmail)}</StatusPill>
                          ) : activeEnrollments.length > 0 ? (
                            <button
                              type="button"
                              className="hm-btn hm-btn-secondary hm-btn-sm"
                              onClick={() => provisionMutation.mutate(String(st.id))}
                            >
                              <UserShieldIcon size={14} />
                              Cấp tài khoản
                            </button>
                          ) : (
                            <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>Cần ghi danh trước</span>
                          )}
                        </td>
                        <td data-label="Thao tác" onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="hm-btn hm-btn-secondary hm-btn-sm"
                              onClick={() => {
                                setEditErr('');
                                setEditStudent(st);
                                setEditFullName(String(st.fullName ?? ''));
                                setEditContactName(contact ? String(contact.fullName ?? '') : String(st.fullName ?? ''));
                                setEditPhone(contact ? String(contact.phoneNumber ?? '') : '');
                                setEditRel(contact ? String(contact.relationship ?? 'Phụ huynh') : 'Phụ huynh');
                                setEditNotes(String(st.learningNotes ?? ''));
                              }}
                            >
                              <EditIcon size={13} />
                              Sửa
                            </button>
                            <button
                              type="button"
                              className="hm-btn hm-btn-primary hm-btn-sm"
                              onClick={() => openEnrollModal(String(st.id))}
                            >
                              Ghi danh lớp
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : waitlistQuery.isPending ? (
          <TableCardSkeleton rows={4} />
        ) : waitlistQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void waitlistQuery.refetch()}>
            Chưa tải được danh sách tư vấn & chờ lớp.
          </NoticeBanner>
        ) : (
          <div style={{ display: 'grid', gap: 24 }}>
            <div>
              <h3 style={{ fontSize: 16, marginBottom: 10 }}>Nhu cầu tư vấn mới</h3>
              {(waitlistQuery.data?.consultations ?? []).length === 0 ? (
                <EmptyState title="Chưa có nhu cầu tư vấn" />
              ) : (
                <div className="hm-table-wrap">
                  <table className="hm-table hm-table-responsive">
                    <thead>
                      <tr>
                        <th>Học viên</th>
                        <th>SĐT liên hệ</th>
                        <th>Bộ môn & Khung giờ</th>
                        <th>Ghi chú</th>
                        <th>Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(waitlistQuery.data?.consultations ?? []).map((c) => (
                        <tr key={String(c.id)}>
                          <td data-label="Học viên">
                            <strong>{String(c.studentName)}</strong>
                            <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(c.studentCode)}</div>
                          </td>
                          <td className="tabular" data-label="SĐT liên hệ">{String(c.phoneNumber)}</td>
                          <td data-label="Bộ môn & Khung giờ">
                            <strong>{String(c.subjectCode)}</strong> · {String(c.desiredLevel ?? 'Cơ bản')}
                            <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(c.preferredTimeSlot ?? '')}</div>
                          </td>
                          <td style={{ maxWidth: 260, fontSize: 13 }} data-label="Ghi chú">{String(c.notes ?? '')}</td>
                          <td data-label="Trạng thái">
                            {(() => {
                              const meta = consultationStatusMeta(String(c.status));
                              return <StatusPill tone={meta.tone}>{meta.label}</StatusPill>;
                            })()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h3 style={{ fontSize: 16, marginBottom: 10 }}>Danh sách chờ lớp (Waitlist)</h3>
              {(waitlistQuery.data?.waitlist ?? []).length === 0 ? (
                <EmptyState title="Danh sách chờ đang trống" />
              ) : (
                <div className="hm-table-wrap">
                  <table className="hm-table hm-table-responsive">
                    <thead>
                      <tr>
                        <th>Thứ tự</th>
                        <th>Học viên</th>
                        <th>Lớp mong muốn</th>
                        <th>Trạng thái</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(waitlistQuery.data?.waitlist ?? []).map((w) => (
                        <tr key={String(w.id)}>
                          <td className="tabular" data-label="Thứ tự">
                            <strong>#{Number(w.queueOrder)}</strong>
                          </td>
                          <td data-label="Học viên">
                            <strong>{String(w.studentName)}</strong>
                            <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(w.phoneNumber)}</div>
                          </td>
                          <td data-label="Lớp mong muốn">
                            <strong>{String(w.classCode)}</strong> · {String(w.className)}
                          </td>
                          <td data-label="Trạng thái">
                            {(() => {
                              const meta = waitlistStatusMeta(String(w.status));
                              return <StatusPill tone={meta.tone}>{meta.label}</StatusPill>;
                            })()}
                          </td>
                          <td data-label="Thao tác">
                            {w.status !== 'ENROLLED' && (
                              <button
                                type="button"
                                className="hm-btn hm-btn-secondary hm-btn-sm"
                                onClick={() => openEnrollModal(String(w.studentId))}
                              >
                                Chuyển ghi danh
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add Student Modal */}
      <Modal open={addOpen} onCancel={() => setAddOpen(false)} footer={null} title="Tạo hồ sơ học viên mới">
        <div style={{ display: 'grid', gap: 12, paddingTop: 8 }}>
          <div>
            <label htmlFor="s-fullname" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Họ tên học viên *</label>
            <Input id="s-fullname" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="VD: Trần Minh Tâm" />
          </div>
          <div>
            <label htmlFor="s-contact" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Người đại diện / Phụ huynh</label>
            <Input id="s-contact" value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Để trống nếu tự liên hệ" />
          </div>
          <div className="hm-grid-2">
            <div>
              <label htmlFor="s-phone" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Số điện thoại *</label>
              <Input id="s-phone" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="0909 …" />
            </div>
            <div>
              <label htmlFor="s-rel" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Quan hệ</label>
              <Input id="s-rel" value={relationship} onChange={(e) => setRelationship(e.target.value)} />
            </div>
          </div>
          {addErr && <NoticeBanner tone="coral">{addErr}</NoticeBanner>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button onClick={() => setAddOpen(false)}>Đóng</Button>
            <Button type="primary" loading={addStudentMutation.isPending} onClick={() => addStudentMutation.mutate()}>
              Lưu hồ sơ
            </Button>
          </div>
        </div>
      </Modal>

      {/* One-Touch Enrollment + Full Tuition Modal */}
      <Modal
        open={enrollOpen}
        onCancel={() => setEnrollOpen(false)}
        footer={null}
        width={840}
        title="Ghi danh & Thu học phí trọn khóa một chạm"
      >
        {enrollResult ? (
          <div style={{ display: 'grid', gap: 16, paddingTop: 10 }}>
            <NoticeBanner tone={enrollResult.outcomeType === 'MOVED_TO_PENDING_FUND' ? 'peach' : 'mint'}>
              <strong>{String(enrollResult.message)}</strong>
            </NoticeBanner>
            <div className="hm-context-panel">
              {Boolean(enrollResult.enrollment) && (
                <div>
                  Mã ghi danh: <strong>{String((enrollResult.enrollment as Record<string, unknown>).enrollmentCode)}</strong>
                </div>
              )}
              {Boolean(enrollResult.receipt) && (
                <div>
                  Số phiếu thu: <strong>{String((enrollResult.receipt as Record<string, unknown>).receiptCode)}</strong> ·{' '}
                  {formatVnd(Number((enrollResult.receipt as Record<string, unknown>).amount))}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              {enrollResult.outcomeType === 'MOVED_TO_PENDING_FUND' && (
                <Button onClick={() => { setEnrollOpen(false); navigate('/app/pending-funds'); }}>
                  Mở Tiền chờ xử lý
                </Button>
              )}
              <Button type="primary" onClick={() => setEnrollOpen(false)}>
                Hoàn tất
              </Button>
            </div>
          </div>
        ) : (
          <div className="hm-split-2col" style={{ paddingTop: 10 }}>
            <div style={{ display: 'grid', gap: 12 }}>
              <div>
                <label htmlFor="enr-student" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Học viên *</label>
                <Select
                  id="enr-student"
                  showSearch
                  optionFilterProp="label"
                  style={{ width: '100%' }}
                  value={selStudentId || undefined}
                  onChange={(v) => { setSelStudentId(v); setPayerName(''); }}
                  options={students.map((s) => ({
                    value: String(s.id),
                    label: `${String(s.fullName)} (${String(s.studentCode)})`,
                  }))}
                />
              </div>

              <div>
                <label htmlFor="enr-class" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Lớp đang tuyển sinh *</label>
                <Select
                  id="enr-class"
                  style={{ width: '100%' }}
                  value={selClassId || undefined}
                  onChange={setSelClassId}
                  options={enrollingClasses.map((c) => ({
                    value: String(c.id),
                    label: `${String(c.classCode)} · ${String(c.name)} (còn ${Number(c.minRemainingSeats)} chỗ)`,
                  }))}
                />
              </div>

              <div>
                <label htmlFor="enr-payer" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Người nộp tiền *</label>
                <Input id="enr-payer" value={payerName} onChange={(e) => setPayerName(e.target.value)} />
              </div>

              <div className="hm-grid-2">
                <div>
                  <label htmlFor="enr-method" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Hình thức thu</label>
                  <Select
                    id="enr-method"
                    style={{ width: '100%' }}
                    value={paymentMethod}
                    onChange={(v) => setPaymentMethod(v)}
                    options={[
                      { value: 'CASH', label: 'Tiền mặt tại quầy' },
                      { value: 'BANK_TRANSFER', label: 'Chuyển khoản ngân hàng' },
                    ]}
                  />
                </div>
                <div>
                  <label htmlFor="enr-amount" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Số tiền thực nhận (₫)</label>
                  <InputNumber
                    id="enr-amount"
                    style={{ width: '100%' }}
                    min={0}
                    step={100000}
                    value={receivedAmount}
                    onChange={(v) => setReceivedAmount(Number(v ?? 0))}
                  />
                </div>
              </div>

              {paymentMethod === 'BANK_TRANSFER' && (
                <div>
                  <label htmlFor="enr-bankref" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Mã giao dịch ngân hàng *</label>
                  <Input
                    id="enr-bankref"
                    placeholder="VD: VCB-20261121-123456"
                    value={bankReference}
                    onChange={(e) => setBankReference(e.target.value)}
                  />
                </div>
              )}

              {enrollErr && <NoticeBanner tone="coral">{enrollErr}</NoticeBanner>}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
                <Button onClick={() => setEnrollOpen(false)}>Đóng</Button>
                <Button
                  type="primary"
                  loading={confirmEnrollMutation.isPending}
                  onClick={() => {
                    setEnrollErr('');
                    confirmAction({
                      title: 'Xác nhận ghi danh & thu học phí trọn khóa?',
                      description: `Xác nhận ghi danh và lập phiếu thu ${formatVnd(receivedAmount)} (${paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'Tiền mặt'
                        }) cho học viên đã chọn.`,
                      confirmText: 'Xác nhận thu phí & ghi danh',
                      onConfirm: () => confirmEnrollMutation.mutateAsync(),
                    });
                  }}
                >
                  Xác nhận Ghi danh & Thu phí
                </Button>
              </div>
            </div>

            <aside className="hm-context-panel">
              <strong style={{ fontSize: 15 }}>Kiểm tra 5 điều kiện giữ chỗ</strong>
              {previewQuery.isPending ? (
                <InlineSkeleton height={64} />
              ) : (
                previewChecks.map((ck) => (
                  <div key={ck.key} className="hm-check-item">
                    <span className={`hm-check-dot ${ck.passed ? 'pass' : 'fail'}`}>
                      {ck.passed ? <CheckIcon size={12} /> : <XIcon size={12} />}
                    </span>
                    <div>
                      <strong style={{ display: 'block', fontSize: 13 }}>{ck.label}</strong>
                      <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>{ck.detail}</span>
                    </div>
                  </div>
                ))
              )}
              <div style={{ borderTop: '1px solid var(--border-frame)', paddingTop: 10, fontSize: 12, color: 'var(--ink-3)' }}>
                Khóa chống thu trùng (Idempotency): <code>{idempotencyKey}</code>
              </div>
              {user.role === 'MANAGER' || user.role === 'ACADEMIC_STAFF' ? null : null}
            </aside>
          </div>
        )}
      </Modal>

      {/* Provisioned Student Account Info Modal */}
      <Modal
        open={Boolean(provisionResult)}
        onCancel={() => setProvisionResult(null)}
        footer={null}
        title="Thông tin tài khoản học viên vừa cấp"
      >
        {provisionResult && (
          <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
            <NoticeBanner tone="mint">{provisionResult.message}</NoticeBanner>
            <div className="hm-context-panel">
              <div>
                Email đăng nhập: <strong>{provisionResult.email}</strong>
              </div>
              {provisionResult.password && (
                <div>
                  Mật khẩu tạm: <strong>{provisionResult.password}</strong>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Student Modal */}
      <Modal
        open={Boolean(editStudent)}
        onCancel={() => {
          setEditStudent(null);
          setEditErr('');
        }}
        footer={null}
        title="Chỉnh sửa hồ sơ học viên"
      >
        {editStudent && (
          <div style={{ display: 'grid', gap: 12, paddingTop: 8 }}>
            <div>
              <label htmlFor="es-fullname" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                Họ tên học viên *
              </label>
              <Input id="es-fullname" value={editFullName} onChange={(e) => setEditFullName(e.target.value)} />
            </div>
            <div>
              <label htmlFor="es-contact" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                Người đại diện / Phụ huynh
              </label>
              <Input id="es-contact" value={editContactName} onChange={(e) => setEditContactName(e.target.value)} />
            </div>
            <div className="hm-grid-2">
              <div>
                <label htmlFor="es-phone" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                  Số điện thoại *
                </label>
                <Input id="es-phone" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} />
              </div>
              <div>
                <label htmlFor="es-rel" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                  Quan hệ
                </label>
                <Input id="es-rel" value={editRel} onChange={(e) => setEditRel(e.target.value)} />
              </div>
            </div>
            <div>
              <label htmlFor="es-notes" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                Ghi chú học tập
              </label>
              <Input.TextArea id="es-notes" rows={2} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
            </div>
            {editErr && <NoticeBanner tone="coral">{editErr}</NoticeBanner>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setEditStudent(null)}>Đóng</Button>
              <Button type="primary" loading={updateStudentMutation.isPending} onClick={() => updateStudentMutation.mutate()}>
                Lưu thay đổi
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

export function BillingPage({ user }: { user: User }) {
  const receiptsQuery = useQuery({ queryKey: ['receipts'], queryFn: () => api.receipts() });
  const reconQuery = useQuery({ queryKey: ['reconciliation'], queryFn: () => api.reconciliationReport() });
  const [selectedReceipt, setSelectedReceipt] = useState<Record<string, unknown> | null>(null);
  const [receiptSearch, setReceiptSearch] = useState('');
  const [receiptFilter, setReceiptFilter] = useState<'ALL' | 'ENROLLED' | 'PENDING'>('ALL');

  const receipts = receiptsQuery.data ?? [];
  const filteredReceipts = useMemo(() => {
    const term = receiptSearch.trim().toLowerCase();
    return receipts.filter((r) => {
      const hasClass = Boolean(r.classCode);
      if (receiptFilter === 'ENROLLED' && !hasClass) return false;
      if (receiptFilter === 'PENDING' && hasClass) return false;
      if (!term) return true;
      return [r.receiptCode, r.payerName, r.studentName, r.studentCode, r.classCode, r.bankReference].some((v) =>
        String(v ?? '').toLowerCase().includes(term),
      );
    });
  }, [receipts, receiptSearch, receiptFilter]);
  const fin = reconQuery.data?.financialSummary as Record<string, unknown> | null | undefined;
  const acad = reconQuery.data?.academicSummary as Record<string, unknown> | undefined;

  return (
    <>
      <PageHeader
        title="Học phí, Phiếu thu & Đối soát"
        subtitle="Theo dõi chứng từ thu trọn khóa một lần và đối soát doanh thu theo phân quyền."
      />

      {user.role === 'MANAGER' && fin && (
        <div className="hm-kpi-grid-3">
          <div className="hm-card">
            <span style={{ fontSize: 13, color: 'var(--ink-3)' }}>Doanh thu đã ghi danh</span>
            <strong style={{ display: 'block', fontSize: 26, marginTop: 6 }} className="tabular">
              {formatVnd(Number(fin.enrolledRevenue ?? 0))}
            </strong>
          </div>
          <div className="hm-card">
            <span style={{ fontSize: 13, color: 'var(--ink-3)' }}>Số dư tiền chờ đối soát</span>
            <strong style={{ display: 'block', fontSize: 26, marginTop: 6, color: 'var(--peach-fg)' }} className="tabular">
              {formatVnd(Number(fin.pendingFundBalance ?? 0))}
            </strong>
          </div>
          <div className="hm-card">
            <span style={{ fontSize: 13, color: 'var(--ink-3)' }}>Tổng ghi danh hiệu lực</span>
            <strong style={{ display: 'block', fontSize: 26, marginTop: 6 }} className="tabular">
              {Number(acad?.totalActiveEnrollments ?? 0)} hồ sơ
            </strong>
          </div>
        </div>
      )}

      <div className="hm-card">
        <div className="hm-card-head">
          <div>
            <h2>Danh sách phiếu thu học phí</h2>
            <p>Mỗi mã giao dịch ngân hàng chỉ phát hành tối đa một chứng từ hợp lệ.</p>
          </div>
          <span className="hm-pill tone-brand tabular">{filteredReceipts.length} phiếu</span>
        </div>

        <div className="hm-toolbar">
          <SegmentedFilter
            ariaLabel="Lọc phiếu thu theo trạng thái"
            value={receiptFilter}
            options={[
              { value: 'ALL', label: `Tất cả (${receipts.length})` },
              {
                value: 'ENROLLED',
                label: `Đã gắn ghi danh (${receipts.filter((r) => Boolean(r.classCode)).length})`,
              },
              {
                value: 'PENDING',
                label: `Tiền chờ xử lý (${receipts.filter((r) => !r.classCode).length})`,
              },
            ]}
            onChange={setReceiptFilter}
          />
          <input
            aria-label="Tìm phiếu thu theo số phiếu, người nộp, học viên hoặc lớp"
            className="hm-input"
            style={{ width: 300, maxWidth: '100%' }}
            placeholder="Tìm số phiếu, người nộp, học viên…"
            value={receiptSearch}
            onChange={(e) => setReceiptSearch(e.target.value)}
          />
        </div>

        {receiptsQuery.isPending ? (
          <TableCardSkeleton rows={5} />
        ) : receiptsQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void receiptsQuery.refetch()}>
            Chưa tải được danh sách phiếu thu học phí.
          </NoticeBanner>
        ) : filteredReceipts.length === 0 ? (
          <EmptyState title="Không tìm thấy phiếu thu phù hợp" description="Hãy thử xóa từ khóa tìm kiếm hoặc chuyển bộ lọc trạng thái." />
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>Số phiếu thu</th>
                  <th>Người nộp & Học viên</th>
                  <th>Lớp / Trạng thái</th>
                  <th>Hình thức & Mã NH</th>
                  <th>Số tiền</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredReceipts.map((r) => (
                  <tr key={String(r.id)}>
                    <td data-label="Số phiếu thu">
                      <strong>{String(r.receiptCode)}</strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{formatDateVi(String(r.issuedAt))}</div>
                    </td>
                    <td data-label="Người nộp & Học viên">
                      <strong>{String(r.payerName)}</strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                        {r.studentName ? `${String(r.studentName)} (${String(r.studentCode)})` : 'Chờ gắn ghi danh'}
                      </div>
                    </td>
                    <td data-label="Lớp / Trạng thái">
                      {r.classCode ? (
                        <StatusPill tone="mint">
                          {String(r.classCode)} · {String(r.enrollmentCode)}
                        </StatusPill>
                      ) : (
                        <StatusPill tone="peach">Tiền chờ xử lý ({pendingFundStatusMeta(String(r.pendingFundStatus ?? 'PENDING')).label})</StatusPill>
                      )}
                    </td>
                    <td data-label="Hình thức & Mã NH">
                      <div>{r.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản' : 'Tiền mặt'}</div>
                      {Boolean(r.bankReference) && (
                        <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(r.bankReference)}</span>
                      )}
                    </td>
                    <td className="tabular" data-label="Số tiền">
                      <strong>{formatVnd(Number(r.amount))}</strong>
                    </td>
                    <td data-label="Thao tác">
                      <button type="button" className="hm-btn hm-btn-secondary hm-btn-sm" onClick={() => setSelectedReceipt(r)}>
                        Xem phiếu
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={Boolean(selectedReceipt)} onCancel={() => setSelectedReceipt(null)} footer={null} title="Phiếu thu học phí điện tử">
        {selectedReceipt && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div className="hm-context-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <strong>{String(selectedReceipt.receiptCode)}</strong>
                <StatusPill tone="mint">{formatVnd(Number(selectedReceipt.amount))}</StatusPill>
              </div>
              <div>Người nộp: <strong>{String(selectedReceipt.payerName)}</strong></div>
              <div>Học viên: <strong>{String(selectedReceipt.studentName ?? 'Chưa gắn lớp')}</strong></div>
              <div>Lớp học: <strong>{String(selectedReceipt.className ?? 'Khoản tiền chờ xử lý')}</strong></div>
              <div>Thời gian lập: {formatDateTimeVi(String(selectedReceipt.issuedAt))}</div>
              <div>Người lập phiếu: {String(selectedReceipt.staffName)}</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setSelectedReceipt(null)}>Đóng</Button>
              <Button type="primary" onClick={() => printReceiptDocument(selectedReceipt)}>
                In / Xuất PDF phiếu thu
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

export function PendingFundsPage() {
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const toast = useToast();
  const fundsQuery = useQuery({ queryKey: ['pending-funds'], queryFn: () => api.pendingFunds() });
  const classesQuery = useQuery({ queryKey: ['classes'], queryFn: () => api.classes() });

  const [allocTarget, setAllocTarget] = useState<Record<string, unknown> | null>(null);
  const [targetClassId, setTargetClassId] = useState('');
  const [refundTarget, setRefundTarget] = useState<Record<string, unknown> | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'mint' | 'coral'; text: string } | null>(null);

  const allocMutation = useMutation({
    mutationFn: () => api.allocatePendingFund(String(allocTarget!.id), targetClassId),
    onSuccess: (res) => {
      setFeedback({ tone: 'mint', text: res.message });
      setAllocTarget(null);
      void qc.invalidateQueries({ queryKey: ['pending-funds'] });
      void qc.invalidateQueries({ queryKey: ['classes'] });
      void qc.invalidateQueries({ queryKey: ['receipts'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({
        message: 'Phân bổ tiền chờ xử lý thành công.',
        description: res.message,
      });
    },
    onError: (err) => setFeedback({ tone: 'coral', text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể phân bổ.' }),
  });

  const refundMutation = useMutation({
    mutationFn: () => api.requestPendingFundRefund(String(refundTarget!.id), refundReason),
    onSuccess: (res) => {
      setFeedback({ tone: 'mint', text: res.message });
      setRefundTarget(null);
      setRefundReason('');
      void qc.invalidateQueries({ queryKey: ['approvals'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({
        message: 'Đã gửi yêu cầu hoàn trả tiền chờ.',
        description: res.message,
      });
    },
    onError: (err) => setFeedback({ tone: 'coral', text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể gửi trình duyệt.' }),
  });

  const funds = fundsQuery.data ?? [];
  const enrollingClasses = (classesQuery.data ?? []).filter((c) => c.status === 'ENROLLING' && Number(c.minRemainingSeats) > 0);

  return (
    <>
      <PageHeader
        title="Tiền chờ xử lý & Phân bổ / Hoàn trả"
        subtitle="Quản lý khoản tiền đã nhận khi lớp vừa hết chỗ cuối hoặc chuyển khoản lệch mức học phí, tránh tính trùng doanh thu."
      />

      {feedback && <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>}

      <div className="hm-card">
        {fundsQuery.isPending ? (
          <TableCardSkeleton rows={4} />
        ) : fundsQuery.isError ? (
          <NoticeBanner tone="coral" onRetry={() => void fundsQuery.refetch()}>
            Chưa tải được danh sách tiền chờ xử lý.
          </NoticeBanner>
        ) : funds.length === 0 ? (
          <EmptyState title="Không có khoản tiền chờ xử lý nào" />
        ) : (
          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>Phiếu thu & Học viên</th>
                  <th>Số tiền còn lại</th>
                  <th>Lý do ghi nhận tiền chờ</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {funds.map((f) => (
                  <tr key={String(f.id)}>
                    <td data-label="Phiếu thu & Học viên">
                      <strong>{String(f.receiptCode)}</strong> · {String(f.studentName)}
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(f.studentCode)}</div>
                    </td>
                    <td className="tabular" data-label="Số tiền còn lại">
                      <strong>{formatVnd(Number(f.remainingBalance))}</strong>
                      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>Gốc: {formatVnd(Number(f.originalAmount))}</div>
                    </td>
                    <td style={{ maxWidth: 320, fontSize: 13 }} data-label="Lý do ghi nhận">{String(f.reason)}</td>
                    <td data-label="Trạng thái">
                      <StatusPill tone={f.status === 'PENDING' ? 'peach' : f.status === 'ALLOCATED' ? 'mint' : 'neutral'}>
                        {f.status === 'PENDING' ? 'Chờ xử lý' : f.status === 'ALLOCATED' ? 'Đã phân bổ' : 'Đã hoàn trả'}
                      </StatusPill>
                    </td>
                    <td data-label="Thao tác">
                      {f.status === 'PENDING' && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="hm-btn hm-btn-primary hm-btn-sm"
                            onClick={() => {
                              setAllocTarget(f);
                              if (enrollingClasses[0]) setTargetClassId(String(enrollingClasses[0].id));
                            }}
                          >
                            Phân bổ sang lớp
                          </button>
                          <button
                            type="button"
                            className="hm-btn hm-btn-secondary hm-btn-sm"
                            onClick={() => setRefundTarget(f)}
                          >
                            Trình hoàn trả
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(allocTarget)}
        onCancel={() => setAllocTarget(null)}
        footer={null}
        title="Phân bổ tiền chờ sang lớp còn chỗ"
      >
        {allocTarget && (
          <div style={{ display: 'grid', gap: 14, paddingTop: 6 }}>
            <p>
              Học viên: <strong>{String(allocTarget.studentName)}</strong> · Số dư:{' '}
              <strong>{formatVnd(Number(allocTarget.remainingBalance))}</strong>
            </p>
            <label htmlFor="pf-target-class" style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>
              Chọn lớp còn chỗ để phân bổ
            </label>
            <Select
              id="pf-target-class"
              style={{ width: '100%' }}
              value={targetClassId || undefined}
              onChange={setTargetClassId}
              options={enrollingClasses.map((c) => ({
                value: String(c.id),
                label: `${String(c.classCode)} · ${String(c.name)} (${formatVnd(Number(c.committedTuitionFee))} · còn ${Number(c.minRemainingSeats)} chỗ)`,
              }))}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setAllocTarget(null)}>Hủy</Button>
              <Button
                type="primary"
                loading={allocMutation.isPending}
                onClick={() =>
                  confirmAction({
                    title: 'Xác nhận phân bổ tiền chờ sang lớp?',
                    description: `Chuyển khoản tiền chờ ${formatVnd(Number(allocTarget.remainingBalance))} của ${String(
                      allocTarget.studentName,
                    )} để hoàn tất ghi danh lớp đã chọn.`,
                    confirmText: 'Phân bổ & Ghi danh',
                    onConfirm: () => allocMutation.mutateAsync(),
                  })
                }
              >
                Xác nhận phân bổ
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(refundTarget)}
        onCancel={() => setRefundTarget(null)}
        footer={null}
        title="Trình Quản lý duyệt hoàn trả tiền chờ"
      >
        {refundTarget && (
          <div style={{ display: 'grid', gap: 14, paddingTop: 6 }}>
            <p>
              Phiếu thu <strong>{String(refundTarget.receiptCode)}</strong> · Số tiền:{' '}
              <strong>{formatVnd(Number(refundTarget.remainingBalance))}</strong>
            </p>
            <label htmlFor="pf-refund-reason" style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>
              Lý do hoàn trả
            </label>
            <Input.TextArea
              id="pf-refund-reason"
              rows={3}
              placeholder="Nhập lý do hoàn trả theo trao đổi với phụ huynh…"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setRefundTarget(null)}>Đóng</Button>
              <Button
                type="primary"
                loading={refundMutation.isPending}
                onClick={() =>
                  confirmAction({
                    title: 'Gửi đề nghị Quản lý duyệt hoàn trả?',
                    description: `Phiếu thu ${String(refundTarget.receiptCode)} (${formatVnd(
                      Number(refundTarget.remainingBalance),
                    )}) sẽ được trình lên Quản lý phê duyệt hoàn trả tiền.`,
                    confirmText: 'Gửi trình duyệt hoàn trả',
                    danger: true,
                    onConfirm: () => refundMutation.mutateAsync(),
                  })
                }
              >
                Gửi trình duyệt
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
