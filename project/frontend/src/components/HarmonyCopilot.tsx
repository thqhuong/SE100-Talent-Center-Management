import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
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
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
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
    document.body.classList.toggle('hm-copilot-open', open);
    return () => {
      document.body.classList.remove('hm-copilot-open');
    };
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setOpen((prev) => !prev);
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
  }, [open, messages.length, sending]);

  const suggestionsQuery = useQuery({
    queryKey: ['copilot-suggestions', user?.id ?? 'guest', location.pathname],
    queryFn: () => api.copilotSuggestions(location.pathname),
    enabled: open,
    staleTime: 20_000,
  });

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
    if (window.innerWidth <= 900) {
      setOpen(false);
    }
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

  return createPortal(
    <>
      {!open && (
        <button
          type="button"
          className="hm-copilot-fab"
          onClick={() => setOpen(true)}
          title="Hỏi Harmony Copilot (Ctrl+J)"
          aria-keyshortcuts="Control+J Meta+J"
        >
          <CopilotEmblem size={20} />
          Hỏi Harmony Copilot
        </button>
      )}

      {open && (
        <aside className="hm-copilot-panel" role="complementary" aria-label="Harmony Copilot">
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
                placeholder="Hỏi về lớp, học bù, phòng đàn…"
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
      )}
    </>,
    document.body,
  );
}
