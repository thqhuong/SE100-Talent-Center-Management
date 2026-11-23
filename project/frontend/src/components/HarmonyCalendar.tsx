import { useMemo, useState } from 'react';
import { Modal } from 'antd';
import { ArrowLeftIcon, ArrowRightIcon } from './Icons';
import { formatClock, formatDateVi, StatusPill, subjectColorVar, type Tone } from './UiPrimitives';

export interface HarmonyCalEvent {
  id: string;
  title: string;
  subtitle?: string;
  startTime: string;
  endTime: string;
  allDay?: boolean;
  tone?: Tone;
  accentColor?: string;
  badgeText?: string;
  raw?: unknown;
}

const WEEKDAY_LABELS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

export function toDayKey(dateLike: Date | string): string {
  const d = new Date(dateLike);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function getCalendarRange(view: 'week' | 'month', anchorDate: Date) {
  const anchor = startOfDay(anchorDate);
  if (view === 'week') {
    const dayIdx = (anchor.getDay() + 6) % 7; // Mon=0..Sun=6
    const weekStart = addDays(anchor, -dayIdx);
    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    const weekEnd = endOfDay(weekDays[6]);
    const label = `Tuần ${formatDateVi(weekStart)} – ${formatDateVi(weekDays[6])}`;
    return {
      from: weekStart,
      to: weekEnd,
      days: weekDays,
      label,
    };
  }

  const monthFirst = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const monthLast = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  const startPad = (monthFirst.getDay() + 6) % 7;
  const endPad = 6 - ((monthLast.getDay() + 6) % 7);
  const gridStart = addDays(monthFirst, -startPad);
  const gridEnd = endOfDay(addDays(monthLast, endPad));
  const totalDays = Math.round((gridEnd.getTime() - gridStart.getTime()) / (24 * 3600_000)) + 1;
  const days = Array.from({ length: totalDays }, (_, i) => addDays(gridStart, i));
  const label = `Tháng ${anchor.getMonth() + 1} / ${anchor.getFullYear()}`;
  return {
    from: gridStart,
    to: gridEnd,
    days,
    label,
  };
}

export default function HarmonyCalendar({
  events,
  view,
  anchorDate,
  onAnchorDateChange,
  onEventClick,
  emptyText = 'Không có lịch học hoặc sự kiện nào trong khung thời gian này.',
}: {
  events: HarmonyCalEvent[];
  view: 'week' | 'month';
  anchorDate: Date;
  onAnchorDateChange: (d: Date) => void;
  onEventClick?: (ev: HarmonyCalEvent) => void;
  emptyText?: string;
}) {
  const [moreDayModal, setMoreDayModal] = useState<{ date: Date; items: HarmonyCalEvent[] } | null>(null);
  const todayKey = toDayKey(new Date());

  const range = useMemo(() => getCalendarRange(view, anchorDate), [view, anchorDate]);

  const { allDayEvents, timedByDay, allByDay } = useMemo(() => {
    const allDay: HarmonyCalEvent[] = [];
    const timedMap = new Map<string, HarmonyCalEvent[]>();
    const allMap = new Map<string, HarmonyCalEvent[]>();

    const sorted = [...events].sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
    );

    for (const ev of sorted) {
      const key = toDayKey(ev.startTime);
      const listAll = allMap.get(key) ?? [];
      listAll.push(ev);
      allMap.set(key, listAll);

      if (ev.allDay) {
        allDay.push(ev);
      } else {
        const list = timedMap.get(key) ?? [];
        list.push(ev);
        timedMap.set(key, list);
      }
    }
    return { allDayEvents: allDay, timedByDay: timedMap, allByDay: allMap };
  }, [events]);

  function stepRange(direction: -1 | 1) {
    if (view === 'week') {
      onAnchorDateChange(addDays(anchorDate, direction * 7));
    } else {
      onAnchorDateChange(new Date(anchorDate.getFullYear(), anchorDate.getMonth() + direction, 1));
    }
  }

  const rangeHasAnyEvent = useMemo(
    () => range.days.some((d) => (allByDay.get(toDayKey(d)) ?? []).length > 0),
    [range.days, allByDay],
  );

  return (
    <div className="hm-cal-wrap">
      <div className="hm-cal-toolbar">
        <div className="hm-cal-nav">
          <button type="button" className="hm-btn hm-btn-secondary hm-btn-sm" onClick={() => stepRange(-1)}>
            <ArrowLeftIcon size={14} />
            {view === 'week' ? 'Tuần trước' : 'Tháng trước'}
          </button>
          <button type="button" className="hm-btn hm-btn-ghost hm-btn-sm" onClick={() => onAnchorDateChange(new Date())}>
            Hôm nay
          </button>
          <button type="button" className="hm-btn hm-btn-secondary hm-btn-sm" onClick={() => stepRange(1)}>
            {view === 'week' ? 'Tuần sau' : 'Tháng sau'}
            <ArrowRightIcon size={14} />
          </button>
        </div>
        <strong className="hm-cal-title">{range.label}</strong>
      </div>

      {view === 'week' ? (
        <div className="hm-cal-week-shell">
          {allDayEvents.length > 0 && (
            <div className="hm-cal-allday-strip">
              <span className="hm-cal-allday-label">Cả ngày / CSVC:</span>
              <div className="hm-cal-allday-list">
                {allDayEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    className={`hm-cal-chip tone-${ev.tone ?? 'peach'}`}
                    onClick={() => onEventClick?.(ev)}
                  >
                    <strong>{ev.title}</strong>
                    {ev.subtitle && <span>· {ev.subtitle}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="hm-cal-week-grid">
            {range.days.map((day, idx) => {
              const key = toDayKey(day);
              const isToday = key === todayKey;
              const dayEvents = timedByDay.get(key) ?? [];
              return (
                <section key={key} className={`hm-cal-day-col ${isToday ? 'is-today' : ''}`}>
                  <header className="hm-cal-day-head">
                    <span>{WEEKDAY_LABELS[idx]}</span>
                    <strong>{day.getDate()}/{day.getMonth() + 1}</strong>
                  </header>
                  <div className="hm-cal-day-events">
                    {dayEvents.length === 0 ? (
                      <div className="hm-cal-day-empty">—</div>
                    ) : (
                      dayEvents.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          className={`hm-cal-event-card tone-${ev.tone ?? 'brand'}`}
                          style={{
                            borderLeftColor: ev.accentColor || subjectColorVar(undefined),
                          }}
                          onClick={() => onEventClick?.(ev)}
                        >
                          <div className="hm-cal-event-time tabular">
                            {formatClock(ev.startTime)} – {formatClock(ev.endTime)}
                          </div>
                          <strong className="hm-cal-event-title">{ev.title}</strong>
                          {ev.subtitle && <span className="hm-cal-event-sub">{ev.subtitle}</span>}
                          {ev.badgeText && (
                            <div style={{ marginTop: 4 }}>
                              <StatusPill tone={ev.tone ?? 'neutral'}>{ev.badgeText}</StatusPill>
                            </div>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          {!rangeHasAnyEvent && <p className="hm-cal-empty-note">{emptyText}</p>}
        </div>
      ) : (
        <div className="hm-cal-month-shell">
          <div className="hm-cal-month-weekdays">
            {WEEKDAY_LABELS.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
          <div className="hm-cal-month-grid">
            {range.days.map((day) => {
              const key = toDayKey(day);
              const inMonth = day.getMonth() === anchorDate.getMonth();
              const isToday = key === todayKey;
              const dayItems = allByDay.get(key) ?? [];
              const visible = dayItems.slice(0, 3);
              const overflowCount = dayItems.length - visible.length;

              return (
                <div
                  key={key}
                  className={`hm-cal-month-cell ${inMonth ? '' : 'is-outside'} ${isToday ? 'is-today' : ''}`}
                >
                  <div className="hm-cal-month-date">
                    <span>{day.getDate()}</span>
                    {dayItems.length > 0 && <small className="tabular">{dayItems.length}</small>}
                  </div>
                  <div className="hm-cal-month-pills">
                    {visible.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        className={`hm-cal-month-pill tone-${ev.tone ?? 'brand'}`}
                        onClick={() => onEventClick?.(ev)}
                        title={`${ev.allDay ? 'Cả ngày' : formatClock(ev.startTime)} · ${ev.title}`}
                      >
                        <span className="tabular">{ev.allDay ? 'Cả ngày' : formatClock(ev.startTime)}</span>
                        <strong>{ev.title}</strong>
                      </button>
                    ))}
                    {overflowCount > 0 && (
                      <button
                        type="button"
                        className="hm-cal-month-more"
                        onClick={() => setMoreDayModal({ date: day, items: dayItems })}
                      >
                        +{overflowCount} lịch khác
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {!rangeHasAnyEvent && <p className="hm-cal-empty-note">{emptyText}</p>}
        </div>
      )}

      <Modal
        open={Boolean(moreDayModal)}
        onCancel={() => setMoreDayModal(null)}
        footer={null}
        title={moreDayModal ? `Lịch ngày ${formatDateVi(moreDayModal.date)}` : ''}
      >
        {moreDayModal && (
          <div style={{ display: 'grid', gap: 10, paddingTop: 6 }}>
            {moreDayModal.items.map((ev) => (
              <button
                key={ev.id}
                type="button"
                className="hm-cal-event-card"
                style={{ borderLeftColor: ev.accentColor || 'var(--brand)', width: '100%' }}
                onClick={() => {
                  setMoreDayModal(null);
                  onEventClick?.(ev);
                }}
              >
                <div className="hm-cal-event-time tabular">
                  {ev.allDay ? 'Cả ngày' : `${formatClock(ev.startTime)} – ${formatClock(ev.endTime)}`}
                </div>
                <strong className="hm-cal-event-title">{ev.title}</strong>
                {ev.subtitle && <span className="hm-cal-event-sub">{ev.subtitle}</span>}
              </button>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
