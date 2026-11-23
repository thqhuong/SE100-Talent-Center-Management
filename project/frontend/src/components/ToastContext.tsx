import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckIcon, XIcon } from './Icons';

export interface ShowToastOptions {
  message: string;
  description?: string;
  durationMs?: number;
  onUndo?: () => Promise<void> | void;
  undoSuccessMessage?: string;
}

interface ToastRecord extends ShowToastOptions {
  id: string;
  durationMs: number;
}

type ShowToastFn = (options: ShowToastOptions) => string;

const ToastContext = createContext<ShowToastFn | null>(null);

export function useToast(): ShowToastFn {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return () => '';
  }
  return ctx;
}

function ToastCard({
  item,
  onRemove,
  onShowNext,
}: {
  item: ToastRecord;
  onRemove: (id: string) => void;
  onShowNext: ShowToastFn;
}) {
  const [phase, setPhase] = useState<'entering' | 'visible' | 'exiting'>('entering');
  const [undoBusy, setUndoBusy] = useState(false);
  const [undoError, setUndoError] = useState('');

  const barRef = useRef<HTMLDivElement | null>(null);
  const remainingRef = useRef<number>(item.durationMs);
  const lastTickRef = useRef<number | null>(null);
  const pausedRef = useRef<boolean>(false);
  const exitingRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const triggerExit = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setPhase('exiting');
    exitTimerRef.current = window.setTimeout(() => {
      onRemove(item.id);
    }, 320);
  }, [item.id, onRemove]);

  useEffect(() => {
    const enterRaf = requestAnimationFrame(() => {
      setPhase((prev) => (prev === 'entering' ? 'visible' : prev));
    });

    const step = (now: number) => {
      if (exitingRef.current) return;
      if (lastTickRef.current === null) {
        lastTickRef.current = now;
      }
      const dt = Math.min(Math.max(0, now - lastTickRef.current), 100);
      lastTickRef.current = now;

      if (!pausedRef.current) {
        remainingRef.current = Math.max(0, remainingRef.current - dt);
        if (barRef.current) {
          const ratio = item.durationMs > 0 ? remainingRef.current / item.durationMs : 0;
          barRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
        }
        if (remainingRef.current <= 0) {
          triggerExit();
          return;
        }
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(enterRaf);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    };
  }, [item.durationMs, triggerExit]);

  function pauseCountdown() {
    pausedRef.current = true;
  }

  function resumeCountdown() {
    if (undoBusy || exitingRef.current) return;
    lastTickRef.current = performance.now();
    pausedRef.current = false;
  }

  async function handleUndo() {
    if (!item.onUndo || undoBusy || exitingRef.current) return;
    pauseCountdown();
    setUndoBusy(true);
    setUndoError('');
    try {
      await item.onUndo();
      triggerExit();
      onShowNext({
        message: item.undoSuccessMessage || 'Đã hoàn tác thao tác vừa rồi.',
        durationMs: 3200,
      });
    } catch (err) {
      setUndoBusy(false);
      setUndoError(err instanceof Error && err.message ? err.message : 'Không thể hoàn tác thao tác này.');
      resumeCountdown();
    }
  }

  return (
    <div
      className={`hm-toast is-${phase}`}
      role="status"
      aria-live="polite"
      onMouseEnter={pauseCountdown}
      onMouseLeave={resumeCountdown}
      onFocus={pauseCountdown}
      onBlur={resumeCountdown}
    >
      <span className="hm-toast-icon" aria-hidden="true">
        <CheckIcon size={17} />
      </span>
      <div className="hm-toast-body">
        <strong className="hm-toast-message">{item.message}</strong>
        {item.description && <span className="hm-toast-desc">{item.description}</span>}
        {undoError && <span className="hm-toast-error">{undoError}</span>}
      </div>
      <div className="hm-toast-actions">
        {item.onUndo && (
          <button
            type="button"
            className="hm-toast-undo"
            disabled={undoBusy}
            onClick={() => void handleUndo()}
          >
            {undoBusy ? 'Đang hoàn tác…' : 'Hoàn tác'}
          </button>
        )}
        <button
          type="button"
          className="hm-toast-close"
          aria-label="Đóng thông báo"
          onClick={triggerExit}
        >
          <XIcon size={14} />
        </button>
      </div>
      <div className="hm-toast-progress" aria-hidden="true">
        <div ref={barRef} className="hm-toast-progress-bar" />
      </div>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const seqRef = useRef(0);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback<ShowToastFn>((options) => {
    seqRef.current += 1;
    const id = `hm-toast-${Date.now()}-${seqRef.current}`;
    const record: ToastRecord = {
      ...options,
      id,
      durationMs: Math.max(1500, options.durationMs ?? 5500),
    };
    setToasts((prev) => [...prev.slice(-3), record]);
    return id;
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div className="hm-toast-stack" aria-label="Thông báo thao tác">
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onRemove={removeToast} onShowNext={showToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
