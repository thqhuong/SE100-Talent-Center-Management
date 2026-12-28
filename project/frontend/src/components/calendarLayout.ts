// Harmony schedules and formats lessons in Vietnam time, regardless of the device zone.
const MINUTE = 60_000;
const DAY = 1440 * MINUTE;
const CENTER_OFFSET = 7 * 60 * MINUTE;

export function centerDate(date: Date) {
  const local = new Date(date.getTime() + CENTER_OFFSET);
  return {
    year: local.getUTCFullYear(),
    month: local.getUTCMonth(),
    date: local.getUTCDate(),
    weekday: (local.getUTCDay() + 6) % 7,
  };
}

export function toDayKey(value: Date | string): string {
  return new Date(new Date(value).getTime() + CENTER_OFFSET).toISOString().slice(0, 10);
}

function midnight(year: number, month: number, date: number) {
  return new Date(Date.UTC(year, month, date) - CENTER_OFFSET);
}

export function shiftPeriod(view: 'week' | 'month', anchor: Date, direction: -1 | 1) {
  const { year, month, date } = centerDate(anchor);
  return view === 'week' ? midnight(year, month, date + direction * 7) : midnight(year, month + direction, 1);
}

export function calendarDates(view: 'week' | 'month', anchor: Date) {
  const { year, month, date } = centerDate(anchor);
  const first = midnight(year, month, view === 'week' ? date : 1);
  const from = new Date(first.getTime() - centerDate(first).weekday * DAY);
  const weeks = view === 'week' ? 1 : Math.ceil((midnight(year, month + 1, 1).getTime() - from.getTime()) / (7 * DAY));
  const count = weeks * 7;
  const days = Array.from({ length: count }, (_, i) => new Date(from.getTime() + i * DAY));
  return { from, to: new Date(from.getTime() + count * DAY - 1), days };
}

interface TimedEvent {
  startTime: string;
  endTime: string;
  allDay?: boolean;
}

interface Placement<T> {
  event: T;
  start: number;
  end: number;
  lane: number;
  laneCount: number;
}

// Input is sorted by start time. Only events in the same overlap group share width.
function layoutDay<T extends TimedEvent>(day: Date, events: T[]) {
  const items: Placement<T>[] = [];
  const laneEnds: number[] = [];
  let groupStart = 0;
  let groupEnd = 0;
  let maxLanes = 1;

  function finishGroup() {
    for (let i = groupStart; i < items.length; i++) items[i].laneCount = laneEnds.length;
    maxLanes = Math.max(maxLanes, laneEnds.length);
    groupStart = items.length;
    laneEnds.length = 0;
  }

  for (const event of events) {
    if (event.allDay) continue;
    const start = Math.max(0, (Date.parse(event.startTime) - day.getTime()) / MINUTE);
    const end = Math.min(1440, (Date.parse(event.endTime) - day.getTime()) / MINUTE);
    if (!(end > start)) continue;
    if (laneEnds.length && start >= groupEnd) finishGroup();
    const freeLane = laneEnds.findIndex((until) => until <= start);
    const lane = freeLane === -1 ? laneEnds.length : freeLane;
    laneEnds[lane] = end;
    groupEnd = Math.max(groupEnd, end);
    items.push({ event, start, end, lane, laneCount: 1 });
  }
  finishGroup();
  return { day, items, maxLanes };
}

export function layoutWeek<T extends TimedEvent>(days: Date[], byDay: Map<string, T[]>) {
  // Keep the center's normal hours even on an empty week. Include earlier/later tasks too.
  let start = 8 * 60;
  let end = 21 * 60;
  let continuing: T[] = [];
  const columns = days.map((day) => {
    // A late reminder may continue past midnight. Keep both segments clickable.
    const events = continuing.concat(byDay.get(toDayKey(day)) ?? []);
    const column = layoutDay(day, events);
    continuing = events.filter(ev => !ev.allDay && Date.parse(ev.endTime) > day.getTime() + DAY);
    for (const item of column.items) {
      start = Math.min(start, Math.floor(item.start / 60) * 60);
      end = Math.max(end, Math.ceil(item.end / 60) * 60);
    }
    return column;
  });
  const slots = Array.from({ length: (end - start) / 30 }, (_, i) => start + i * 30);
  return { start, end, columns, slots };
}
