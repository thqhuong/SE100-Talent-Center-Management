import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  api,
  ApiError,
  type CopilotCard,
  type CopilotChatResponse,
  type CopilotTone,
  type User,
} from '../api';
import { ArrowRightIcon, CheckIcon, SparklesIcon, TrashIcon, VideoIcon, XIcon } from './Icons';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  response?: CopilotChatResponse;
  isError?: boolean;
}

type CopilotViewMode = 'floating' | 'drawer';

interface FabPosition {
  left: number;
  top: number;
}

const FAB_SIZE = 56;
const FAB_MARGIN = 12;
const DRAG_THRESHOLD_PX = 6;
const FAB_POS_KEY = 'harmony.copilot.fabPos';

function clampFabPosition(left: number, top: number): FabPosition {
  const maxLeft = Math.max(FAB_MARGIN, window.innerWidth - FAB_SIZE - FAB_MARGIN);
  const maxTop = Math.max(FAB_MARGIN, window.innerHeight - FAB_SIZE - FAB_MARGIN);
  return {
    left: Math.min(Math.max(FAB_MARGIN, left), maxLeft),
    top: Math.min(Math.max(FAB_MARGIN, top), maxTop),
  };
}

function loadSavedFabPosition(): FabPosition | null {
  try {
    const raw = sessionStorage.getItem(FAB_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FabPosition>;
    if (typeof parsed.left === 'number' && typeof parsed.top === 'number' && Number.isFinite(parsed.left) && Number.isFinite(parsed.top)) {
      return clampFabPosition(parsed.left, parsed.top);
    }
    return null;
  } catch {
    return null;
  }
}

function CopilotEmblem({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12.2 4.5v10.2a3.1 3.1 0 1 1-1.8-2.8V7.1l6.4-1.7v7.5a3.1 3.1 0 1 1-1.8-2.8V7.6l-2.8.7V4.5Z"
        fill="currentColor"
      />
      <path
        d="M5.4 3.2l.65 1.75L7.8 5.6l-1.75.65L5.4 8l-.65-1.75L3 5.6l1.75-.65L5.4 3.2Z"
        fill="currentColor"
        opacity="0.95"
      />
      <circle cx="19.6" cy="4.4" r="1.3" fill="currentColor" opacity="0.88" />
    </svg>
  );
}

function DockRightIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="2.5" y="3.5" width="15" height="13" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 3.5v13" stroke="currentColor" strokeWidth="1.6" />
      <rect x="12.6" y="4.1" width="4.3" height="11.8" rx="1.6" fill="currentColor" opacity="0.22" />
    </svg>
  );
}

function CenterFloatIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="2.5" y="3.5" width="15" height="13" rx="2.5" stroke="currentColor" strokeWidth="1.6" opacity="0.55" />
      <rect x="5.5" y="6" width="9" height="8" rx="1.8" fill="currentColor" opacity="0.22" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function renderBoldInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={idx} className="hm-copilot-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderSafeMessage(text: string): ReactNode {
  const lines = text.split('\n').filter((l) => l.trim().length > 0);
  return (
    <div className="hm-copilot-prose">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('- ') || trimmed.startsWith('• ') || trimmed.startsWith('* ')) {
          return (
            <div key={i} className="hm-copilot-bullet">
              <span className="hm-copilot-bullet-dot" aria-hidden="true" />
              <span>{renderBoldInline(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={i}>{renderBoldInline(trimmed)}</p>;
      })}
    </div>
  );
}

function toneClass(tone: CopilotTone): string {
  return `hm-copilot-pill hm-copilot-pill-${tone}`;
}

function CopilotCardView({
  card,
  onNavigate,
}: {
  card: CopilotCard;
  onNavigate: (path: string) => void;
}) {
  if (card.type === 'rbac_notice') {
    return (
      <div className="hm-copilot-card hm-copilot-card-rbac">
        <div className="hm-copilot-card-head">
          <span className="hm-copilot-pill hm-copilot-pill-coral">RBAC · Từ chối truy cập</span>
          <span className="hm-copilot-card-meta">Yêu cầu: {card.allowedRoleHint}</span>
        </div>
        <strong className="hm-copilot-card-title">{card.title}</strong>
        <p className="hm-copilot-card-desc">{card.message}</p>
        {card.actionPath && card.actionLabel && (
          <button type="button" className="hm-copilot-card-action" onClick={() => onNavigate(card.actionPath!)}>
            {card.actionLabel}
          </button>
        )}
      </div>
    );
  }

  if (card.type === 'class_capacity') {
    const pct = card.maxCapacity > 0 ? Math.min(100, Math.round((card.occupiedSeats / card.maxCapacity) * 100)) : 100;
    return (
      <div className="hm-copilot-card">
        <div className="hm-copilot-card-head">
          <span className="hm-copilot-code">{card.code}</span>
          <span className={toneClass(card.tone)}>{card.statusLabel}</span>
        </div>
        <strong className="hm-copilot-card-title">{card.title}</strong>
        <p className="hm-copilot-card-sub">{card.subtitle}</p>
        <div className="hm-copilot-capacity-bar">
          <div className="hm-copilot-capacity-track">
            <div className={`hm-copilot-capacity-fill is-${card.tone}`} style={{ width: `${pct}%` }} />
          </div>
          <span className="tabular">
            {card.occupiedSeats}/{card.maxCapacity}
          </span>
        </div>
        <div className="hm-copilot-metrics">
          {card.metrics.map((m) => (
            <div key={m.label}>
              <span>{m.label}</span>
              <strong className="tabular">{m.value}</strong>
            </div>
          ))}
        </div>
        {card.explanation && <p className="hm-copilot-card-desc">{card.explanation}</p>}
        {card.actionPath && card.actionLabel && (
          <button type="button" className="hm-copilot-card-action" onClick={() => onNavigate(card.actionPath!)}>
            {card.actionLabel}
          </button>
        )}
      </div>
    );
  }

  if (card.type === 'makeup_option') {
    return (
      <div className="hm-copilot-card">
        <div className="hm-copilot-card-head">
          <span className={toneClass(card.tone)}>
            {card.criteriaPassed}/{card.criteriaTotal} tiêu chí
          </span>
          <span className="hm-copilot-card-meta">{card.studentName}</span>
        </div>
        <strong className="hm-copilot-card-title">{card.candidateLabel}</strong>
        <p className="hm-copilot-card-sub">Gốc: {card.originalLabel}</p>
        <div className="hm-copilot-metrics hm-copilot-metrics-2">
          <div>
            <span>Thời gian</span>
            <strong className="tabular">{card.scheduleText}</strong>
          </div>
          <div>
            <span>Phòng / Hình thức</span>
            <strong>{card.roomOrMode}</strong>
          </div>
        </div>
        <p className="hm-copilot-card-desc">{card.summary}</p>
        {card.failedReasons.length > 0 && (
          <ul className="hm-copilot-reasons">
            {card.failedReasons.slice(0, 3).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        )}
        {card.actionPath && card.actionLabel && (
          <button type="button" className="hm-copilot-card-action" onClick={() => onNavigate(card.actionPath!)}>
            {card.actionLabel}
          </button>
        )}
      </div>
    );
  }

  if (card.type === 'schedule_item') {
    return (
      <div className="hm-copilot-card">
        <div className="hm-copilot-card-head">
          <span className={toneClass(card.tone)}>{card.badgeLabel}</span>
          <span className="hm-copilot-card-meta tabular">{card.timeText}</span>
        </div>
        <strong className="hm-copilot-card-title">{card.title}</strong>
        <p className="hm-copilot-card-sub">{card.subtitle}</p>
        <div className="hm-copilot-metrics hm-copilot-metrics-2">
          <div>
            <span>Địa điểm</span>
            <strong>{card.location}</strong>
          </div>
          <div>
            <span>Giảng viên</span>
            <strong>{card.teacherName}</strong>
          </div>
        </div>
        <div className="hm-copilot-card-actions-row">
          {card.onlineLinkStatus === 'AVAILABLE' && card.onlineUrl && (
            <a href={card.onlineUrl} target="_blank" rel="noreferrer" className="hm-copilot-link-btn">
              <VideoIcon size={14} />
              Vào lớp online
            </a>
          )}
          {card.actionPath && card.actionLabel && (
            <button type="button" className="hm-copilot-card-action" onClick={() => onNavigate(card.actionPath!)}>
              {card.actionLabel}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (card.type === 'progress_snapshot') {
    return (
      <div className="hm-copilot-card">
        <div className="hm-copilot-card-head">
          <span className="hm-copilot-pill hm-copilot-pill-mint">Đạt: {card.achievedCount}</span>
          <span className="hm-copilot-card-meta">
            Đang luyện: {card.practicingCount} · Chưa đánh giá: {card.notAssessedCount}
          </span>
        </div>
        <strong className="hm-copilot-card-title">{card.studentName}</strong>
        <p className="hm-copilot-card-sub">{card.classLabel}</p>
        <div className="hm-copilot-skill-list">
          {card.skills.map((s) => (
            <div key={s.skillName} className="hm-copilot-skill-row">
              <span>{s.skillName}</span>
              <span
                className={
                  s.level === 'ACHIEVED'
                    ? 'hm-copilot-pill hm-copilot-pill-mint'
                    : s.level === 'PRACTICING'
                      ? 'hm-copilot-pill hm-copilot-pill-brand'
                      : 'hm-copilot-pill hm-copilot-pill-cream'
                }
              >
                {s.levelLabel}
              </span>
            </div>
          ))}
        </div>
        {card.actionPath && card.actionLabel && (
          <button type="button" className="hm-copilot-card-action" onClick={() => onNavigate(card.actionPath!)}>
            {card.actionLabel}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="hm-copilot-card hm-copilot-card-compact">
      <div className="hm-copilot-card-head">
        <span className={toneClass(card.tone)}>{card.title}</span>
        <strong className="hm-copilot-kpi tabular">{card.value}</strong>
      </div>
      <p className="hm-copilot-card-sub">{card.subtitle}</p>
      {card.actionPath && card.actionLabel && (
        <button type="button" className="hm-copilot-card-action" onClick={() => onNavigate(card.actionPath!)}>
          {card.actionLabel}
        </button>
      )}
    </div>
  );
}

export default function HarmonyCopilot({ user }: { user: User | null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const storageKey = `harmony.copilot.history.${user?.id ?? 'guest'}`;

  const [open, setOpen] = useState(false);
  const [viewMode, setViewMode] = useState<CopilotViewMode>('floating');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [fabPos, setFabPos] = useState<FabPosition | null>(() =>
    typeof window !== 'undefined' ? loadSavedFabPosition() : null,
  );
  const [isDragging, setIsDragging] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as ChatMessage[]) : [];
    } catch {
      return [];
    }
  });

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originLeft: number;
    originTop: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      setMessages(raw ? (JSON.parse(raw) as ChatMessage[]) : []);
    } catch {
      setMessages([]);
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-20)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, storageKey]);

  useEffect(() => {
    const onResize = () => {
      setFabPos((prev) => (prev ? clampFabPosition(prev.left, prev.top) : null));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!fabPos) return;
    try {
      sessionStorage.setItem(FAB_POS_KEY, JSON.stringify(fabPos));
    } catch {
      // Ignore storage errors
    }
  }, [fabPos]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setOpen((prev) => {
          if (!prev) setViewMode('floating');
          return !prev;
        });
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 80);
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length, sending, viewMode]);

  const suggestionsQuery = useQuery({
    queryKey: ['copilot-suggestions', user?.id ?? 'guest', location.pathname],
    queryFn: () => api.copilotSuggestions(location.pathname),
    enabled: open,
    staleTime: 20_000,
  });

  function handleFabPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originLeft: rect.left,
      originTop: rect.top,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handleFabPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      drag.moved = true;
      setIsDragging(true);
    }
    if (drag.moved) {
      setFabPos(clampFabPosition(drag.originLeft + dx, drag.originTop + dy));
    }
  }

  function handleFabPointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasDrag = drag.moved;
    dragRef.current = null;
    setIsDragging(false);
    if (!wasDrag) {
      setViewMode('floating');
      setOpen(true);
    }
  }

  function handleFabPointerCancel(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setIsDragging(false);
  }

  async function sendPrompt(rawPrompt: string) {
    const text = rawPrompt.trim();
    if (!text || sending) return;
    setInput('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);
    try {
      const res = await api.copilotChat({ message: text, currentRoute: location.pathname });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          text: res.reply,
          response: res,
        },
      ]);
    } catch (err) {
      const errText =
        err instanceof ApiError && err.serverMessage
          ? err.serverMessage
          : 'Không thể kết nối Harmony Copilot lúc này. Vui lòng thử lại.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          sender: 'assistant',
          text: errText,
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendPrompt(input);
  }

  function handleNavigate(path: string) {
    if (path !== location.pathname) {
      navigate(path);
    }
    setOpen(false);
  }

  function handleClear() {
    setMessages([]);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // Ignore
    }
  }

  const modeBadge = suggestionsQuery.data?.modeAvailable === 'gemini' ? 'Gemini Hybrid' : 'Dữ liệu trực tiếp';
  const roleLabel = suggestionsQuery.data?.roleLabel ?? (user ? user.role : 'Khách');
  const fabStyle = fabPos
    ? { left: `${fabPos.left}px`, top: `${fabPos.top}px`, right: 'auto', bottom: 'auto' }
    : undefined;

  return createPortal(
    <>
      {!open && (
        <button
          type="button"
          className={`hm-copilot-fab-circle ${isDragging ? 'is-dragging' : ''}`}
          style={fabStyle}
          onPointerDown={handleFabPointerDown}
          onPointerMove={handleFabPointerMove}
          onPointerUp={handleFabPointerUp}
          onPointerCancel={handleFabPointerCancel}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setViewMode('floating');
              setOpen(true);
            }
          }}
          title="Harmony Copilot — Kéo để di chuyển, bấm để mở (Ctrl+J)"
          aria-label="Mở trợ lý Harmony Copilot (Ctrl+J)"
        >
          <CopilotEmblem size={24} />
        </button>
      )}

      {open && (
        <div
          className={`hm-copilot-backdrop is-${viewMode}`}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <aside className={`hm-copilot-panel is-${viewMode}`} role="dialog" aria-modal="true" aria-label="Harmony Copilot">
            <header className="hm-copilot-header">
              <div className="hm-copilot-header-left">
                <span className="hm-copilot-avatar">
                  <SparklesIcon size={16} />
                </span>
                <div>
                  <div className="hm-copilot-title-row">
                    <strong>Harmony Copilot</strong>
                    <span className="hm-copilot-mode-badge">{modeBadge}</span>
                  </div>
                  <small>Quyền hiện tại: {roleLabel}</small>
                </div>
              </div>
              <div className="hm-copilot-header-actions">
                <button
                  type="button"
                  className="hm-copilot-mode-switch"
                  onClick={() => setViewMode((m) => (m === 'floating' ? 'drawer' : 'floating'))}
                  title={viewMode === 'floating' ? 'Hiển thị ở bên phải màn hình' : 'Hiển thị ô chat giữa màn hình'}
                  aria-label={viewMode === 'floating' ? 'Hiển thị ở bên phải màn hình' : 'Hiển thị ô chat giữa màn hình'}
                >
                  {viewMode === 'floating' ? (
                    <>
                      <DockRightIcon size={15} />
                      <span>Ghim phải</span>
                    </>
                  ) : (
                    <>
                      <CenterFloatIcon size={15} />
                      <span>Ra giữa</span>
                    </>
                  )}
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    className="hm-copilot-icon-btn"
                    onClick={handleClear}
                    title="Xóa hội thoại"
                    aria-label="Xóa hội thoại"
                  >
                    <TrashIcon size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="hm-copilot-icon-btn"
                  onClick={() => setOpen(false)}
                  aria-label="Đóng Harmony Copilot"
                >
                  <XIcon size={16} />
                </button>
              </div>
            </header>

            <div className="hm-copilot-body">
              {messages.length === 0 ? (
                <div className="hm-copilot-empty">
                  <div className="hm-copilot-empty-card">
                    <strong>{suggestionsQuery.data?.greeting ?? 'Xin chào!'}</strong>
                    <p>
                      {suggestionsQuery.data?.summaryLine ??
                        'Hỏi nhanh về lịch học, sức chứa phòng đàn, học bù 6 tiêu chí, tiến bộ kỹ năng hoặc lớp đang mở.'}
                    </p>
                  </div>

                  <div className="hm-copilot-suggestions">
                    <span className="hm-copilot-suggestions-label">Gợi ý nhanh theo vai trò</span>
                    {(suggestionsQuery.data?.suggestions ?? []).map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        className="hm-copilot-chip-card"
                        onClick={() => void sendPrompt(chip.prompt)}
                      >
                        <span>{chip.label}</span>
                        <ArrowRightIcon size={14} />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="hm-copilot-messages">
                  {messages.map((msg) => (
                    <div key={msg.id} className={`hm-copilot-msg is-${msg.sender}`}>
                      {msg.sender === 'user' ? (
                        <div className="hm-copilot-bubble-user">{msg.text}</div>
                      ) : (
                        <div className={`hm-copilot-assistant-block ${msg.isError ? 'is-error' : ''}`}>
                          {msg.response && msg.response.toolTrace.length > 0 && (
                            <div className="hm-copilot-trace-list">
                              {msg.response.toolTrace.map((step, i) => (
                                <span
                                  key={i}
                                  className={`hm-copilot-trace ${step.status === 'blocked' ? 'is-blocked' : ''}`}
                                  title={step.detail}
                                >
                                  {step.status === 'blocked' ? <XIcon size={12} /> : <CheckIcon size={12} />}
                                  <span>{step.label}</span>
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="hm-copilot-bubble-bot">{renderSafeMessage(msg.text)}</div>

                          {msg.response && msg.response.cards.length > 0 && (
                            <div className="hm-copilot-cards">
                              {msg.response.cards.map((card, i) => (
                                <CopilotCardView key={`${msg.id}-c-${i}`} card={card} onNavigate={handleNavigate} />
                              ))}
                            </div>
                          )}

                          {msg.response && (
                            <div className="hm-copilot-foot-meta">
                              <span>{msg.response.groundedNote}</span>
                              <span className="hm-copilot-engine-tag">
                                {msg.response.mode === 'gemini' ? 'Gemini AI' : 'Local Engine'}
                              </span>
                            </div>
                          )}

                          {msg.response && msg.response.followUps.length > 0 && (
                            <div className="hm-copilot-followups">
                              {msg.response.followUps.map((f) => (
                                <button
                                  key={f}
                                  type="button"
                                  className="hm-copilot-followup-chip"
                                  onClick={() => void sendPrompt(f)}
                                >
                                  {f}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}

                  {sending && (
                    <div className="hm-copilot-msg is-assistant">
                      <div className="hm-copilot-typing">
                        <span className="hm-copilot-dot" />
                        <span className="hm-copilot-dot" />
                        <span className="hm-copilot-dot" />
                        <span>Đang truy vấn dữ liệu Harmony…</span>
                      </div>
                    </div>
                  )}
                  <div ref={endRef} />
                </div>
              )}
            </div>

            <form className="hm-copilot-composer" onSubmit={handleSubmit}>
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendPrompt(input);
                  }
                }}
                placeholder="Hỏi về lớp mở, học bù, phòng đàn, lịch học…"
                disabled={sending}
                maxLength={600}
              />
              <button
                type="submit"
                className="hm-btn hm-btn-primary hm-btn-sm hm-copilot-send"
                disabled={sending || !input.trim()}
              >
                Gửi
              </button>
            </form>
          </aside>
        </div>
      )}
    </>,
    document.body,
  );
}
