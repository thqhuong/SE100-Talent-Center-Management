import { useState } from 'react';
import { Button, Input, InputNumber, Modal, Select } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, ApiError, type User } from '../api';
import { EditIcon, PlusIcon, RoomPianoIcon, TrashIcon } from '../components/Icons';
import { useToast } from '../components/ToastContext';
import {
  CardGridSkeleton,
  modeLabel,
  NoticeBanner,
  PageHeader,
  StatusPill,
  subjectTone,
  useConfirmAction,
} from '../components/UiPrimitives';

export function ProgramsPage({ user }: { user: User }) {
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const toast = useToast();
  const isManager = user.role === 'MANAGER';
  const catalogQuery = useQuery({ queryKey: ['catalog-overview'], queryFn: () => api.catalogOverview() });

  const [selectedId, setSelectedId] = useState<string>('');
  const [topicModal, setTopicModal] = useState(false);
  const [topicTitle, setTopicTitle] = useState('');
  const [topicObj, setTopicObj] = useState('');
  const [topicMaterials, setTopicMaterials] = useState('');
  const [skillModal, setSkillModal] = useState(false);
  const [skillName, setSkillName] = useState('');
  const [skillPiece, setSkillPiece] = useState('');
  const [editingSkill, setEditingSkill] = useState<{
    id: string;
    programId: string;
    skillName: string;
    referencePiece: string;
  } | null>(null);
  const [editSkillName, setEditSkillName] = useState('');
  const [editSkillPiece, setEditSkillPiece] = useState('');
  const [editSkillError, setEditSkillError] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'mint' | 'coral'; text: string } | null>(null);

  const programs = (catalogQuery.data?.programs ?? []) as Array<Record<string, unknown>>;
  const activeProg = programs.find((p) => p.id === selectedId) ?? programs[0] ?? null;

  const addTopicMut = useMutation({
    onMutate: () => ({ programId: String(activeProg!.id) }),
    mutationFn: () =>
      api.addProgramTopic(String(activeProg!.id), {
        title: topicTitle,
        objective: topicObj,
        practiceMaterials: topicMaterials,
      }),
    onSuccess: (res, _vars, ctx) => {
      setTopicModal(false);
      setTopicTitle('');
      setTopicObj('');
      setTopicMaterials('');
      setFeedback({ tone: 'mint', text: 'Đã bổ sung chủ đề buổi học vào giáo trình.' });
      void qc.invalidateQueries({ queryKey: ['catalog-overview'] });
      const createdId = res?.topic?.id ? String(res.topic.id) : '';
      toast({
        message: 'Thêm chủ đề buổi học thành công.',
        undoSuccessMessage: 'Đã xóa chủ đề vừa thêm.',
        onUndo:
          createdId && ctx?.programId
            ? async () => {
                await api.deleteProgramTopic(ctx.programId, createdId);
                void qc.invalidateQueries({ queryKey: ['catalog-overview'] });
              }
            : undefined,
      });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể bổ sung chủ đề buổi học.',
      }),
  });

  const addSkillMut = useMutation({
    onMutate: () => ({ programId: String(activeProg!.id) }),
    mutationFn: () => api.addProgramSkill(String(activeProg!.id), { skillName, referencePiece: skillPiece }),
    onSuccess: (res, _vars, ctx) => {
      setSkillModal(false);
      setSkillName('');
      setSkillPiece('');
      setFeedback({ tone: 'mint', text: 'Đã bổ sung kỹ năng tham chiếu cho Hồ sơ tiến bộ.' });
      void qc.invalidateQueries({ queryKey: ['catalog-overview'] });
      const createdId = res?.skill?.id ? String(res.skill.id) : '';
      toast({
        message: 'Thêm kỹ năng tham chiếu thành công.',
        undoSuccessMessage: 'Đã xóa kỹ năng vừa thêm.',
        onUndo:
          createdId && ctx?.programId
            ? async () => {
                await api.deleteProgramSkill(ctx.programId, createdId);
                void qc.invalidateQueries({ queryKey: ['catalog-overview'] });
              }
            : undefined,
      });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể bổ sung kỹ năng tham chiếu.',
      }),
  });

  const updateSkillMut = useMutation({
    mutationFn: (vars: { programId: string; skillId: string; skillName: string; referencePiece: string }) =>
      api.updateProgramSkill(vars.programId, vars.skillId, {
        skillName: vars.skillName,
        referencePiece: vars.referencePiece,
      }),
    onSuccess: (res, vars) => {
      setEditingSkill(null);
      setEditSkillError('');
      setFeedback({ tone: 'mint', text: 'Đã cập nhật kỹ năng tham chiếu.' });
      void qc.invalidateQueries({ queryKey: ['catalog-overview'] });
      toast({
        message: 'Cập nhật kỹ năng thành công.',
        undoSuccessMessage: 'Đã hoàn tác chỉnh sửa kỹ năng.',
        onUndo: async () => {
          await api.updateProgramSkill(vars.programId, vars.skillId, res.previousSnapshot);
          void qc.invalidateQueries({ queryKey: ['catalog-overview'] });
        },
      });
    },
    onError: (err) =>
      setEditSkillError(err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể cập nhật kỹ năng tham chiếu.'),
  });

  const deleteSkillMut = useMutation({
    mutationFn: (vars: { programId: string; skillId: string }) => api.deleteProgramSkill(vars.programId, vars.skillId),
    onSuccess: (res, vars) => {
      setFeedback({ tone: 'mint', text: 'Đã xóa kỹ năng khỏi giáo trình.' });
      void qc.invalidateQueries({ queryKey: ['catalog-overview'] });
      toast({
        message: 'Xóa kỹ năng thành công.',
        undoSuccessMessage: 'Đã khôi phục kỹ năng.',
        onUndo:
          res.mode === 'SOFT_DELETED'
            ? async () => {
                await api.updateProgramSkill(vars.programId, vars.skillId, { isActive: true });
                void qc.invalidateQueries({ queryKey: ['catalog-overview'] });
              }
            : res.restorePayload
              ? async () => {
                  await api.addProgramSkill(vars.programId, res.restorePayload!);
                  void qc.invalidateQueries({ queryKey: ['catalog-overview'] });
                }
              : undefined,
      });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể xóa kỹ năng tham chiếu.',
      }),
  });

  function openEditSkillModal(sk: Record<string, unknown>) {
    if (!activeProg) return;
    const name = String(sk.skillName ?? '');
    const piece = String(sk.referencePiece ?? '');
    setEditSkillError('');
    setEditingSkill({
      id: String(sk.id),
      programId: String(activeProg.id),
      skillName: name,
      referencePiece: piece,
    });
    setEditSkillName(name);
    setEditSkillPiece(piece);
  }

  function handleDeleteSkill(sk: Record<string, unknown>) {
    if (!activeProg) return;
    const progId = String(activeProg.id);
    const progName = String(activeProg.name);
    const skillId = String(sk.id);
    const name = String(sk.skillName ?? '');
    confirmAction({
      title: `Xóa kỹ năng "${name}"?`,
      description: `Xóa kỹ năng này khỏi chương trình ${progName}? Nếu kỹ năng đã từng được đánh giá cho học viên, lịch sử cũ vẫn được giữ nguyên.`,
      confirmText: 'Xóa kỹ năng',
      danger: true,
      onConfirm: () => deleteSkillMut.mutate({ programId: progId, skillId }),
    });
  }

  return (
    <>
      <PageHeader
        title="Chương trình đào tạo & Giáo trình từng buổi"
        subtitle="Đồng bộ chương trình, chủ đề từng buổi học và kỹ năng tham chiếu cho điểm danh & Trợ lý học bù."
      />

      {feedback && <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>}

      {catalogQuery.isPending ? (
        <CardGridSkeleton count={4} />
      ) : catalogQuery.isError ? (
        <NoticeBanner tone="coral" onRetry={() => void catalogQuery.refetch()}>
          Chưa tải được danh mục chương trình.
        </NoticeBanner>
      ) : (
        <div className="hm-split-master-detail">
          <section className="hm-card" style={{ padding: 16 }}>
            <h2 style={{ fontSize: 16, marginBottom: 12 }}>Danh mục chương trình ({programs.length})</h2>
            <div style={{ display: 'grid', gap: 8 }}>
              {programs.map((p) => {
                const isSel = activeProg?.id === p.id;
                return (
                  <button
                    key={String(p.id)}
                    type="button"
                    onClick={() => setSelectedId(String(p.id))}
                    style={{
                      textAlign: 'left',
                      padding: '12px 14px',
                      borderRadius: 12,
                      border: '1px solid var(--border-frame)',
                      background: isSel ? 'var(--bg-active-row)' : 'var(--bg-surface)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <StatusPill tone={subjectTone(String(p.subjectCode))}>{String(p.subjectName)}</StatusPill>
                      <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(p.levelName)}</span>
                    </div>
                    <strong style={{ display: 'block', marginTop: 6, color: isSel ? 'var(--brand-soft-fg)' : 'var(--ink-1)' }}>
                      {String(p.name)}
                    </strong>
                    <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                      {(p.deliveryModes as string[]).map(modeLabel).join(' · ')}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {activeProg && (
            <section className="hm-card" style={{ display: 'grid', gap: 20 }}>
              <div className="hm-card-head" style={{ marginBottom: 0 }}>
                <div>
                  <h2>
                    {String(activeProg.name)} · {String(activeProg.code)}
                  </h2>
                  <p>{String(activeProg.objective ?? '')}</p>
                </div>
                {isManager && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="hm-btn hm-btn-secondary hm-btn-sm" onClick={() => setTopicModal(true)}>
                      <PlusIcon size={14} /> Thêm chủ đề
                    </button>
                    <button type="button" className="hm-btn hm-btn-primary hm-btn-sm" onClick={() => setSkillModal(true)}>
                      <PlusIcon size={14} /> Thêm kỹ năng
                    </button>
                  </div>
                )}
              </div>

              <div>
                <strong style={{ display: 'block', marginBottom: 8 }}>Kỹ năng tham chiếu (Hồ sơ tiến bộ âm nhạc)</strong>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
                  {((activeProg.skills as Array<Record<string, unknown>>) ?? []).map((sk) => (
                    <div key={String(sk.id)} className="hm-flat-item">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <strong style={{ fontSize: 13.5 }}>{String(sk.skillName)}</strong>
                        {isManager && (
                          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                            <button
                              type="button"
                              className="hm-btn hm-btn-ghost hm-btn-sm"
                              style={{ minHeight: 28, padding: '0 8px', fontSize: 12 }}
                              aria-label={`Chỉnh sửa kỹ năng ${String(sk.skillName)}`}
                              onClick={() => openEditSkillModal(sk)}
                            >
                              <EditIcon size={13} />
                              Sửa
                            </button>
                            <button
                              type="button"
                              className="hm-btn hm-btn-danger hm-btn-sm"
                              style={{ minHeight: 28, padding: '0 8px', fontSize: 12 }}
                              disabled={deleteSkillMut.isPending}
                              aria-label={`Xóa kỹ năng ${String(sk.skillName)}`}
                              onClick={() => handleDeleteSkill(sk)}
                            >
                              <TrashIcon size={13} />
                              Xóa
                            </button>
                          </div>
                        )}
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(sk.referencePiece ?? '')}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <strong style={{ display: 'block', marginBottom: 8 }}>Giáo trình chi tiết theo buổi</strong>
                <div className="hm-table-wrap">
                  <table className="hm-table hm-table-responsive">
                    <thead>
                      <tr>
                        <th>Buổi</th>
                        <th>Mã & Chủ đề</th>
                        <th>Mục tiêu & Bài luyện</th>
                      </tr>
                    </thead>
                    <tbody>
                      {((activeProg.topics as Array<Record<string, unknown>>) ?? []).map((t) => (
                        <tr key={String(t.id)}>
                          <td className="tabular" data-label="Buổi">
                            <strong>Buổi {Number(t.sessionOrder)}</strong>
                          </td>
                          <td data-label="Mã & Chủ đề">
                            <strong>{String(t.title)}</strong>
                            <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{String(t.topicCode)}</div>
                          </td>
                          <td data-label="Mục tiêu & Bài luyện">
                            <div style={{ fontSize: 13 }}>{String(t.objective ?? '')}</div>
                            {Boolean(t.practiceMaterials) && (
                              <span style={{ fontSize: 12, color: 'var(--brand-soft-fg)' }}>
                                Bài luyện: {String(t.practiceMaterials)}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      <Modal open={topicModal} onCancel={() => setTopicModal(false)} footer={null} title="Thêm chủ đề buổi học">
        <div style={{ display: 'grid', gap: 12 }}>
          <label htmlFor="p-topic-title" style={{ fontSize: 13, fontWeight: 600 }}>Tên chủ đề buổi học *</label>
          <Input id="p-topic-title" placeholder="Tên chủ đề buổi học" value={topicTitle} onChange={(e) => setTopicTitle(e.target.value)} />
          <label htmlFor="p-topic-obj" style={{ fontSize: 13, fontWeight: 600 }}>Mục tiêu cần đạt</label>
          <Input.TextArea id="p-topic-obj" rows={2} placeholder="Mục tiêu cần đạt" value={topicObj} onChange={(e) => setTopicObj(e.target.value)} />
          <label htmlFor="p-topic-mat" style={{ fontSize: 13, fontWeight: 600 }}>Bài luyện tham chiếu</label>
          <Input id="p-topic-mat" placeholder="Bài luyện tham chiếu" value={topicMaterials} onChange={(e) => setTopicMaterials(e.target.value)} />
          <Button type="primary" loading={addTopicMut.isPending} onClick={() => addTopicMut.mutate()}>
            Lưu chủ đề
          </Button>
        </div>
      </Modal>

      <Modal open={skillModal} onCancel={() => setSkillModal(false)} footer={null} title="Thêm kỹ năng tham chiếu">
        <div style={{ display: 'grid', gap: 12 }}>
          <label htmlFor="p-skill-name" style={{ fontSize: 13, fontWeight: 600 }}>Tên kỹ năng *</label>
          <Input id="p-skill-name" placeholder="Tên kỹ năng (VD: Đọc thị tấu)" value={skillName} onChange={(e) => setSkillName(e.target.value)} />
          <label htmlFor="p-skill-piece" style={{ fontSize: 13, fontWeight: 600 }}>Tác phẩm / bài mẫu tham chiếu</label>
          <Input id="p-skill-piece" placeholder="Tác phẩm / bài mẫu tham chiếu" value={skillPiece} onChange={(e) => setSkillPiece(e.target.value)} />
          <Button type="primary" loading={addSkillMut.isPending} onClick={() => addSkillMut.mutate()}>
            Lưu kỹ năng
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(editingSkill)}
        onCancel={() => {
          setEditingSkill(null);
          setEditSkillError('');
        }}
        footer={null}
        title="Chỉnh sửa kỹ năng tham chiếu"
      >
        <div style={{ display: 'grid', gap: 12 }}>
          {editSkillError && <NoticeBanner tone="coral">{editSkillError}</NoticeBanner>}
          <label htmlFor="p-edit-skill-name" style={{ fontSize: 13, fontWeight: 600 }}>Tên kỹ năng *</label>
          <Input
            id="p-edit-skill-name"
            placeholder="Tên kỹ năng"
            value={editSkillName}
            onChange={(e) => setEditSkillName(e.target.value)}
          />
          <label htmlFor="p-edit-skill-piece" style={{ fontSize: 13, fontWeight: 600 }}>Tác phẩm / bài mẫu tham chiếu</label>
          <Input
            id="p-edit-skill-piece"
            placeholder="Tác phẩm / bài mẫu tham chiếu"
            value={editSkillPiece}
            onChange={(e) => setEditSkillPiece(e.target.value)}
          />
          <Button
            type="primary"
            loading={updateSkillMut.isPending}
            onClick={() => {
              if (!editingSkill) return;
              updateSkillMut.mutate({
                programId: editingSkill.programId,
                skillId: editingSkill.id,
                skillName: editSkillName,
                referencePiece: editSkillPiece,
              });
            }}
          >
            Lưu thay đổi
          </Button>
        </div>
      </Modal>
    </>
  );
}

export function RoomsPage({ user }: { user: User }) {
  const qc = useQueryClient();
  const confirmAction = useConfirmAction();
  const toast = useToast();
  const isManager = user.role === 'MANAGER';
  const roomsQuery = useQuery({ queryKey: ['rooms'], queryFn: () => api.rooms() });
  const catalogQuery = useQuery({ queryKey: ['catalog-overview'], queryFn: () => api.catalogOverview() });

  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [editEq, setEditEq] = useState<{ roomId: string; eq: Record<string, unknown> } | null>(null);
  const [goodQty, setGoodQty] = useState(0);
  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [newRoomCode, setNewRoomCode] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCap, setNewRoomCap] = useState(5);
  const [newRoomBuf, setNewRoomBuf] = useState(10);
  const [newRoomSubjId, setNewRoomSubjId] = useState('');
  const [newRoomEqName, setNewRoomEqName] = useState('');
  const [newRoomEqQty, setNewRoomEqQty] = useState(5);
  const [addEqRoom, setAddEqRoom] = useState<Record<string, unknown> | null>(null);
  const [addEqSubjId, setAddEqSubjId] = useState('');
  const [addEqName, setAddEqName] = useState('');
  const [addEqTotal, setAddEqTotal] = useState(5);
  const [addEqIndividual, setAddEqIndividual] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'mint' | 'peach' | 'coral'; text: string } | null>(null);

  const toggleStatusMut = useMutation({
    onMutate: ({ id }) => {
      const prevRoom = (roomsQuery.data ?? []).find((r) => String(r.id) === id);
      return {
        id,
        prevStatus: String(prevRoom?.maintenanceStatus ?? 'READY'),
        prevNote: String(prevRoom?.maintenanceNote ?? ''),
      };
    },
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: 'READY' | 'MAINTENANCE' }) =>
      api.updateRoom(id, {
        maintenanceStatus: nextStatus,
        maintenanceNote: nextStatus === 'MAINTENANCE' ? 'Chuyển kiểm tra kỹ thuật nhạc cụ' : '',
      }),
    onSuccess: (res: unknown, _vars, ctx) => {
      const r = res as { affectedFutureSessions?: number };
      setFeedback({
        tone: r.affectedFutureSessions ? 'peach' : 'mint',
        text: r.affectedFutureSessions
          ? `Đã cập nhật trạng thái phòng. Phát hiện ${r.affectedFutureSessions} buổi tương lai cần chuyển phòng (đã tạo nhắc việc).`
          : 'Đã cập nhật trạng thái phòng đàn thành công.',
      });
      void qc.invalidateQueries({ queryKey: ['rooms'] });
      void qc.invalidateQueries({ queryKey: ['master-calendar'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast({
        message: 'Cập nhật trạng thái phòng đàn thành công.',
        undoSuccessMessage: 'Đã hoàn tác trạng thái phòng đàn.',
        onUndo: ctx
          ? async () => {
              await api.updateRoom(ctx.id, {
                maintenanceStatus: ctx.prevStatus,
                maintenanceNote: ctx.prevNote,
              });
              void qc.invalidateQueries({ queryKey: ['rooms'] });
              void qc.invalidateQueries({ queryKey: ['master-calendar'] });
              void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
            }
          : undefined,
      });
    },
    onError: (err) =>
      setFeedback({
        tone: 'coral',
        text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể cập nhật trạng thái phòng đàn.',
      }),
  });

  const updateEqMut = useMutation({
    onMutate: () => ({
      roomId: editEq!.roomId,
      eqId: String(editEq!.eq.id),
      prevGoodQty: Number(editEq!.eq.goodQuantity ?? 0),
    }),
    mutationFn: () => api.updateEquipment(editEq!.roomId, String(editEq!.eq.id), { goodQuantity: goodQty }),
    onSuccess: (res: unknown, _vars, ctx) => {
      const r = res as { affectedSessionsCount?: number };
      setEditEq(null);
      setFeedback({
        tone: r.affectedSessionsCount ? 'peach' : 'mint',
        text: r.affectedSessionsCount
          ? `Đã cập nhật số thiết bị tốt. Lưu ý: có ${r.affectedSessionsCount} buổi tương lai vượt quá số nhạc cụ tốt hiện tại.`
          : 'Đã cập nhật số nhạc cụ sử dụng tốt.',
      });
      void qc.invalidateQueries({ queryKey: ['rooms'] });
      void qc.invalidateQueries({ queryKey: ['classes'] });
      toast({
        message: 'Cập nhật số lượng nhạc cụ thành công.',
        undoSuccessMessage: 'Đã hoàn tác số lượng nhạc cụ.',
        onUndo: ctx
          ? async () => {
              await api.updateEquipment(ctx.roomId, ctx.eqId, { goodQuantity: ctx.prevGoodQty });
              void qc.invalidateQueries({ queryKey: ['rooms'] });
              void qc.invalidateQueries({ queryKey: ['classes'] });
            }
          : undefined,
      });
    },
    onError: (err) => setFeedback({ tone: 'peach', text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể cập nhật thiết bị.' }),
  });

  const subjects = catalogQuery.data?.subjects ?? [];

  const createRoomMut = useMutation({
    mutationFn: () => {
      const subj = subjects.find((s) => s.id === newRoomSubjId);
      return api.createRoom({
        roomCode: newRoomCode,
        name: newRoomName,
        maxHumanCapacity: newRoomCap,
        bufferMinutes: newRoomBuf,
        subjectId: newRoomSubjId || undefined,
        equipmentName: newRoomEqName || undefined,
        totalQuantity: newRoomEqQty,
        goodQuantity: newRoomEqQty,
        isIndividualUnit: subj ? subj.requiresIndividualInstrument : true,
      });
    },
    onSuccess: (res) => {
      setCreateRoomOpen(false);
      setNewRoomCode('');
      setNewRoomName('');
      setNewRoomEqName('');
      setFeedback({ tone: 'mint', text: res.message });
      void qc.invalidateQueries({ queryKey: ['rooms'] });
      toast({ message: 'Tạo phòng đàn mới thành công.', description: res.message });
    },
    onError: (err) =>
      setFeedback({ tone: 'coral', text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể tạo phòng mới.' }),
  });

  const addEqMut = useMutation({
    mutationFn: () =>
      api.addRoomEquipment(String(addEqRoom!.id), {
        subjectId: addEqSubjId,
        equipmentName: addEqName,
        totalQuantity: addEqTotal,
        goodQuantity: addEqTotal,
        isIndividualUnit: addEqIndividual,
      }),
    onSuccess: (res) => {
      setAddEqRoom(null);
      setAddEqName('');
      setFeedback({ tone: 'mint', text: res.message });
      void qc.invalidateQueries({ queryKey: ['rooms'] });
      toast({ message: 'Thêm thiết bị thành công.', description: res.message });
    },
    onError: (err) =>
      setFeedback({ tone: 'coral', text: err instanceof ApiError && err.serverMessage ? err.serverMessage : 'Không thể thêm thiết bị.' }),
  });

  const rooms = (roomsQuery.data ?? []) as Array<Record<string, unknown>>;
  const activeRoom = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0] ?? null;

  return (
    <>
      <PageHeader
        title="Phòng đàn, Sức chứa & Thiết bị"
        subtitle="Sức chứa nhạc cụ cá nhân = min(Trần lớp, Phòng, Đàn tốt). Thanh nhạc tính theo người & hệ thống âm thanh."
        actions={
          isManager && (
            <button
              type="button"
              className="hm-btn hm-btn-primary"
              onClick={() => {
                if (!newRoomSubjId && subjects[0]) setNewRoomSubjId(subjects[0].id);
                setCreateRoomOpen(true);
              }}
            >
              <PlusIcon />
              Thêm phòng đàn
            </button>
          )
        }
      />

      {feedback && <NoticeBanner tone={feedback.tone}>{feedback.text}</NoticeBanner>}

      {roomsQuery.isPending ? (
        <CardGridSkeleton count={4} />
      ) : roomsQuery.isError ? (
        <NoticeBanner tone="coral" onRetry={() => void roomsQuery.refetch()}>
          Chưa tải được danh sách phòng đàn.
        </NoticeBanner>
      ) : (
      <>
      <div className="hm-card">
        <div className="hm-rooms-strip">
          {rooms.map((r) => {
            const isMaint = r.maintenanceStatus !== 'READY';
            const stateClass = isMaint ? 'MAINTENANCE' : r.currentSession ? 'TEACHING' : 'READY';
            return (
              <button
                key={String(r.id)}
                type="button"
                className={`hm-room-tile state-${stateClass}${activeRoom?.id === r.id ? ' selected' : ''}`}
                onClick={() => setSelectedRoomId(String(r.id))}
              >
                <div>
                  <strong>{String(r.roomCode)}</strong>
                  <span>
                    {isMaint ? 'Đang bảo trì' : `Tối đa ${Number(r.maxHumanCapacity)} người`}
                  </span>
                </div>
                <RoomPianoIcon size={18} />
              </button>
            );
          })}
        </div>
      </div>

      {activeRoom && (
        <div className="hm-card" style={{ display: 'grid', gap: 18 }}>
          <div className="hm-card-head" style={{ marginBottom: 0 }}>
            <div>
              <h2>
                {String(activeRoom.roomCode)} · {String(activeRoom.name)}
              </h2>
              <p>
                Sức chứa người: {Number(activeRoom.maxHumanCapacity)} · Khoảng đệm giữa 2 ca: {Number(activeRoom.bufferMinutes)} phút
                {activeRoom.maintenanceNote ? ` · Ghi chú: ${String(activeRoom.maintenanceNote)}` : ''}
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Link to={`/app/rooms/${String(activeRoom.id)}`} className="hm-btn hm-btn-secondary hm-btn-sm">
                Xem chi tiết phòng →
              </Link>
              {isManager && (
                <button
                  type="button"
                  className="hm-btn hm-btn-secondary hm-btn-sm"
                  onClick={() => {
                    setAddEqRoom(activeRoom);
                    if (!addEqSubjId && subjects[0]) {
                      setAddEqSubjId(subjects[0].id);
                      setAddEqIndividual(subjects[0].requiresIndividualInstrument);
                    }
                  }}
                >
                  <PlusIcon size={14} /> Thêm thiết bị
                </button>
              )}
              {isManager && (
                <Select
                  aria-label="Trạng thái phòng đàn"
                  style={{ width: 190 }}
                  value={String(activeRoom.maintenanceStatus)}
                  onChange={(val) => {
                    const nextStatus = val as 'READY' | 'MAINTENANCE';
                    if (nextStatus === activeRoom.maintenanceStatus) return;
                    confirmAction({
                      title:
                        nextStatus === 'MAINTENANCE'
                          ? `Chuyển phòng ${String(activeRoom.roomCode)} sang bảo trì?`
                          : `Mở lại phòng ${String(activeRoom.roomCode)}?`,
                      description:
                        nextStatus === 'MAINTENANCE'
                          ? 'Phòng đang bảo trì sẽ cảnh báo các buổi tương lai và không thể xếp lớp mới tại đây cho tới khi mở lại.'
                          : 'Phòng sẽ trở lại trạng thái Sẵn sàng đón lớp.',
                      confirmText: nextStatus === 'MAINTENANCE' ? 'Chuyển bảo trì' : 'Sẵn sàng đón lớp',
                      danger: nextStatus === 'MAINTENANCE',
                      onConfirm: () => toggleStatusMut.mutateAsync({ id: String(activeRoom.id), nextStatus }),
                    });
                  }}
                  options={[
                    { value: 'READY', label: 'Sẵn sàng đón lớp' },
                    { value: 'MAINTENANCE', label: 'Đang bảo trì đàn' },
                  ]}
                />
              )}
            </div>
          </div>

          <div className="hm-table-wrap">
            <table className="hm-table hm-table-responsive">
              <thead>
                <tr>
                  <th>Thiết bị / Nhạc cụ</th>
                  <th>Bộ môn</th>
                  <th>Cách tính sức chứa</th>
                  <th>Số lượng tốt / Tổng</th>
                  {isManager && <th>Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {((activeRoom.equipments as Array<Record<string, unknown>>) ?? []).map((eq) => (
                  <tr key={String(eq.id)}>
                    <td data-label="Thiết bị / Nhạc cụ">
                      <strong>{String(eq.equipmentName)}</strong>
                    </td>
                    <td data-label="Bộ môn">{String(eq.subjectName)}</td>
                    <td data-label="Cách tính sức chứa">
                      <StatusPill tone={eq.isIndividualUnit ? 'brand' : 'mint'}>
                        {eq.isIndividualUnit ? '1 học viên / 1 nhạc cụ' : 'Âm thanh chung (không đếm micro)'}
                      </StatusPill>
                    </td>
                    <td className="tabular" data-label="Số lượng tốt / Tổng">
                      <strong>
                        {Number(eq.goodQuantity)}/{Number(eq.totalQuantity)} tốt
                      </strong>
                    </td>
                    {isManager && (
                      <td data-label="Thao tác">
                        <button
                          type="button"
                          className="hm-btn hm-btn-secondary hm-btn-sm"
                          onClick={() => {
                            setEditEq({ roomId: String(activeRoom.id), eq });
                            setGoodQty(Number(eq.goodQuantity));
                          }}
                        >
                          Cập nhật đàn tốt
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </>
      )}

      <Modal open={Boolean(editEq)} onCancel={() => setEditEq(null)} footer={null} title="Cập nhật số thiết bị sử dụng tốt">
        {editEq && (
          <div style={{ display: 'grid', gap: 14, paddingTop: 6 }}>
            <p>
              Thiết bị: <strong>{String(editEq.eq.equipmentName)}</strong> (tổng {Number(editEq.eq.totalQuantity)})
            </p>
            <label htmlFor="r-eq-good" style={{ fontSize: 13, fontWeight: 600 }}>Số lượng sử dụng tốt</label>
            <InputNumber
              id="r-eq-good"
              min={0}
              max={Number(editEq.eq.totalQuantity)}
              value={goodQty}
              onChange={(v) => setGoodQty(Number(v ?? 0))}
              style={{ width: '100%' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setEditEq(null)}>Hủy</Button>
              <Button type="primary" loading={updateEqMut.isPending} onClick={() => updateEqMut.mutate()}>
                Lưu cập nhật
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={createRoomOpen} onCancel={() => setCreateRoomOpen(false)} footer={null} title="Thêm phòng học mới">
        <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
          <div className="hm-grid-2">
            <div>
              <label htmlFor="nr-code" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Mã phòng *</label>
              <Input id="nr-code" placeholder="VD: P-204" value={newRoomCode} onChange={(e) => setNewRoomCode(e.target.value)} />
            </div>
            <div>
              <label htmlFor="nr-name" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Tên phòng *</label>
              <Input id="nr-name" placeholder="VD: Phòng Piano 204" value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} />
            </div>
          </div>
          <div className="hm-grid-2">
            <div>
              <label htmlFor="nr-cap" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Sức chứa người</label>
              <InputNumber id="nr-cap" min={1} max={30} value={newRoomCap} onChange={(v) => setNewRoomCap(Number(v ?? 5))} style={{ width: '100%' }} />
            </div>
            <div>
              <label htmlFor="nr-buf" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Khoảng đệm (phút)</label>
              <InputNumber id="nr-buf" min={0} max={60} value={newRoomBuf} onChange={(v) => setNewRoomBuf(Number(v ?? 10))} style={{ width: '100%' }} />
            </div>
          </div>
          <div>
            <label htmlFor="nr-subj" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Bộ môn thiết bị chính (tùy chọn)</label>
            <Select
              id="nr-subj"
              style={{ width: '100%' }}
              value={newRoomSubjId || undefined}
              onChange={setNewRoomSubjId}
              options={subjects.map((s) => ({ value: s.id, label: `${s.name} (${s.code})` }))}
            />
          </div>
          <div className="hm-grid-2">
            <div>
              <label htmlFor="nr-eqname" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Tên thiết bị ban đầu</label>
              <Input id="nr-eqname" placeholder="VD: Đàn Piano điện Roland" value={newRoomEqName} onChange={(e) => setNewRoomEqName(e.target.value)} />
            </div>
            <div>
              <label htmlFor="nr-eqqty" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Số lượng thiết bị</label>
              <InputNumber id="nr-eqqty" min={1} max={30} value={newRoomEqQty} onChange={(v) => setNewRoomEqQty(Number(v ?? 5))} style={{ width: '100%' }} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button onClick={() => setCreateRoomOpen(false)}>Đóng</Button>
            <Button type="primary" loading={createRoomMut.isPending} onClick={() => createRoomMut.mutate()}>
              Tạo phòng đàn
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(addEqRoom)} onCancel={() => setAddEqRoom(null)} footer={null} title="Thêm thiết bị / nhạc cụ vào phòng">
        {addEqRoom && (
          <div style={{ display: 'grid', gap: 12, paddingTop: 6 }}>
            <div>Phòng: <strong>{String(addEqRoom.roomCode)} · {String(addEqRoom.name)}</strong></div>
            <div>
              <label htmlFor="ae-subj" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Bộ môn *</label>
              <Select
                id="ae-subj"
                style={{ width: '100%' }}
                value={addEqSubjId || undefined}
                onChange={(val) => {
                  setAddEqSubjId(val);
                  const found = subjects.find((s) => s.id === val);
                  if (found) setAddEqIndividual(found.requiresIndividualInstrument);
                }}
                options={subjects.map((s) => ({ value: s.id, label: `${s.name} (${s.code})` }))}
              />
            </div>
            <div>
              <label htmlFor="ae-name" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Tên thiết bị / nhạc cụ *</label>
              <Input id="ae-name" placeholder="VD: Đàn Piano Yamaha U1" value={addEqName} onChange={(e) => setAddEqName(e.target.value)} />
            </div>
            <div>
              <label htmlFor="ae-qty" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Số lượng ban đầu</label>
              <InputNumber id="ae-qty" min={1} max={30} value={addEqTotal} onChange={(v) => setAddEqTotal(Number(v ?? 1))} style={{ width: '100%' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button onClick={() => setAddEqRoom(null)}>Đóng</Button>
              <Button type="primary" loading={addEqMut.isPending} onClick={() => addEqMut.mutate()}>
                Lưu thiết bị
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
