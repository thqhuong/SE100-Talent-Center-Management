import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Modal } from 'antd';
import { ArrowLeftIcon, ArrowRightIcon } from './Icons';
import { formatClock, formatDateVi, type Tone } from './UiPrimitives';
import { calendarDates, centerDate, layoutWeek, shiftPeriod, toDayKey } from './calendarLayout';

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

export function getCalendarRange(view: 'week' | 'month', anchorDate: Date) {
  const range = calendarDates(view, anchorDate);
  const { year, month } = centerDate(anchorDate);
  const label = view === 'week'
    ? `Tuần ${formatDateVi(range.from)} – ${formatDateVi(range.to)}`
    : `Tháng ${month + 1} / ${year}`;
  return { ...range, label };
}

function slotLabel(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${minutes % 60 === 0 ? '00' : '30'}`;
}

function WeekGrid({ days, byDay, todayKey, onEventClick }: {
  days: Date[];
  byDay: Map<string, HarmonyCalEvent[]>;
  todayKey: string;
  onEventClick?: (ev: HarmonyCalEvent) => void;
}) {
  const { start, end, slots, columns } = useMemo(() => layoutWeek(days, byDay), [days, byDay]);
  const widths = columns.map(({ maxLanes }) => `minmax(${Math.max(136, maxLanes * 80)}px, 1fr)`);
  const gridRef = useRef<HTMLDivElement>(null);
  const axisRef = useRef<HTMLDivElement>(null);
  // Reveal the first lesson on sparse or evening-only weeks without scrolling the page.
  useLayoutEffect(() => {
    const grid = gridRef.current;
    const axis = axisRef.current;
    if (!grid || !axis) return;
    grid.scrollTo(0, 0);
    const blocks = Array.from(grid.querySelectorAll<HTMLElement>('.hm-cal-block'));
    const firstDay = blocks[0]?.parentElement;
    if (!firstDay) return;
    if (firstDay.offsetLeft + firstDay.offsetWidth > grid.clientWidth) {
      grid.scrollLeft = firstDay.offsetLeft - axis.offsetWidth;
    }
    const earliest = blocks.reduce((best, block) => {
      const day = block.parentElement;
      const visible = day && day.offsetLeft + day.offsetWidth <= grid.scrollLeft + grid.clientWidth;
      return visible && block.offsetTop < best.offsetTop ? block : best;
    });
    if (firstDay.offsetTop + earliest.offsetTop + earliest.offsetHeight > grid.clientHeight) {
      grid.scrollTop = earliest.offsetTop - grid.clientHeight / 3;
    }
  }, [days]);
  return (
    <div ref={gridRef} className="hm-cal-week-grid" role="region" aria-label="Thời khóa biểu theo tuần" tabIndex={0}>
      <div className="hm-cal-timetable" style={{ gridTemplateColumns: `var(--axis-width) ${widths.join(' ')}` }}>
        <div className="hm-cal-day-head hm-cal-corner">Giờ</div>
        {columns.map(({ day }, idx) => {
          const key = toDayKey(day);
          const { date, month } = centerDate(day);
          return (
            <div key={key} className="hm-cal-day-head" aria-current={key === todayKey ? 'date' : undefined}>
              <span>{WEEKDAY_LABELS[idx]}</span>
              <strong className="tabular">{date}/{month + 1}</strong>
            </div>
          );
        })}
        <div className="hm-cal-axis tabular" ref={axisRef} aria-hidden="true">
          {slots.map((minute) => <div className="hm-cal-tick" key={minute}><span>{slotLabel(minute)}</span></div>)}
          <div className="hm-cal-tick"><span>{slotLabel(end)}</span></div>
        </div>
        {columns.map(({ day, items }, idx) => {
          const key = toDayKey(day);
          const label = `${WEEKDAY_LABELS[idx]}, ${formatDateVi(day)}`;
          return (
            <section key={key} className={`hm-cal-day-col${key === todayKey ? ' is-today' : ''}`} aria-label={label}>
              {slots.map((minute) => <div className="hm-cal-slot" key={minute} aria-hidden="true" />)}
              {items.map(({ event: ev, start: from, end: to, lane, laneCount }) => {
                const time = `${formatClock(ev.startTime)}–${formatClock(ev.endTime)}`;
                const detail = [time, ev.title, ev.subtitle, ev.badgeText].filter(Boolean).join(' · ');
                return (
                  <button
                    key={ev.id}
                    type="button"
                    className="hm-cal-event-card hm-cal-block"
                    style={{
                      '--event-accent': ev.accentColor ?? 'var(--brand)',
                      top: `${100 * (from - start) / (end - start)}%`,
                      height: `${100 * (to - from) / (end - start)}%`,
                      left: `${100 * lane / laneCount}%`,
                      width: `${100 / laneCount}%`,
                    } as React.CSSProperties}
                    title={detail}
                    aria-label={`${label} · ${detail}`}
                    onClick={() => onEventClick?.(ev)}
                  >
                    <span className="hm-cal-block-content">
                      <span className="hm-cal-event-time tabular">{time}</span>
                      <strong className="hm-cal-event-title">{ev.title}</strong>
                      {ev.badgeText && <span className="hm-cal-badge">{ev.badgeText}</span>}
                      {ev.subtitle && <span className="hm-cal-event-sub">{ev.subtitle}</span>}
                    </span>
                  </button>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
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

  const { allDayEvents, allByDay } = useMemo(() => {
    const allDay: HarmonyCalEvent[] = [];
    const allMap = new Map<string, HarmonyCalEvent[]>();

    const sorted = [...events].sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
    );

    for (const ev of sorted) {
      const key = toDayKey(ev.startTime);
      const listAll = allMap.get(key) ?? [];
      listAll.push(ev);
      allMap.set(key, listAll);

      if (ev.allDay) allDay.push(ev);
    }
    return { allDayEvents: allDay, allByDay: allMap };
  }, [events]);

  function stepRange(direction: -1 | 1) {
    onAnchorDateChange(shiftPeriod(view, anchorDate, direction));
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

          {!rangeHasAnyEvent && <p className="hm-cal-empty-note">{emptyText}</p>}
          <WeekGrid days={range.days} byDay={allByDay} todayKey={todayKey} onEventClick={onEventClick} />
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
              const { date, month } = centerDate(day);
              const inMonth = month === centerDate(anchorDate).month;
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
                    <span>{date}</span>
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
