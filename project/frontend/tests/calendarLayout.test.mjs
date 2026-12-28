import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calendarDates, layoutWeek, shiftPeriod, toDayKey } from '../src/components/calendarLayout.ts';

const monday = '2026-12-28';
const week = calendarDates('week', new Date('2026-12-27T17:00:00Z'));
function event(start, end, day = monday) {
  return { startTime: `${day}T${start}:00+07:00`, endTime: `${day}T${end}:00+07:00` };
}

test('the week starts at midnight in Vietnam, including across a year boundary', () => {
  assert.equal(week.days.length, 7);
  assert.equal(week.from.toISOString(), '2026-12-27T17:00:00.000Z');
  assert.equal(week.to.toISOString(), '2027-01-03T16:59:59.999Z');
  assert.equal(toDayKey(week.from), monday);
  assert.equal(toDayKey(shiftPeriod('week', week.from, 1)), '2027-01-04');
  assert.equal(toDayKey(shiftPeriod('week', week.from, -1)), '2026-12-21');
});

test('month navigation uses complete Monday–Sunday rows and the same local dates', () => {
  const next = shiftPeriod('month', week.from, 1);
  assert.equal(toDayKey(next), '2027-01-01');
  const january = calendarDates('month', next);
  assert.equal(toDayKey(january.from), monday);
  assert.equal(toDayKey(january.to), '2027-01-31');
  assert.equal(january.days.length, 35);
  assert.equal(toDayKey(shiftPeriod('month', next, -1)), '2026-12-01');
});

test('empty weeks keep all seven days and every half-hour slot', () => {
  const grid = layoutWeek(week.days, new Map());
  assert.equal(grid.columns.length, 7);
  assert.equal(grid.slots.length, 26);
  assert.equal(grid.start, 480);
  assert.equal(grid.end, 1260);
  assert.equal(grid.slots[1], 510);
  assert.ok(grid.columns.every(column => column.items.length === 0));
});

test('same clock times align across days regardless of earlier events or all-day maintenance', () => {
  const friday = '2027-01-01';
  const grid = layoutWeek(week.days, new Map([
    [monday, [{ ...event('00:00', '23:59'), allDay: true }, event('08:30', '09:30'), event('15:15', '16:00')]],
    [friday, [event('15:15', '16:15', friday)]],
  ]));
  const mon = grid.columns[0].items;
  const fri = grid.columns[4].items;
  assert.equal(mon.length, 2);
  assert.equal(mon[1].start, fri[0].start);
  assert.equal(mon[1].start, 915);
  assert.equal(mon[1].end - mon[1].start, 45);
  assert.equal(fri[0].end - fri[0].start, 60);
  assert.deepEqual([grid.start, grid.end], [480, 1260]);
});

test('overlapping classes, makeup and reminders share lanes, adjacent ones reclaim full width', () => {
  const events = [event('14:00', '15:00'), event('14:00', '15:00'), event('14:30', '15:15'),
    event('15:00', '16:00'), event('16:00', '17:00')];
  const { items, maxLanes } = layoutWeek(week.days, new Map([[monday, events]])).columns[0];
  assert.equal(maxLanes, 3);
  assert.deepEqual(items.map(item => [item.lane, item.laneCount]), [[0, 3], [1, 3], [2, 3], [0, 3], [0, 1]]);
});

test('only visible days can extend the grid beyond normal opening hours', () => {
  const grid = layoutWeek(week.days, new Map([
    [monday, [event('07:15', '08:00'), event('20:45', '21:30')]],
    ['2027-01-04', [event('01:00', '23:45', '2027-01-04')]],
  ]));
  assert.deepEqual([grid.start, grid.end], [420, 1320]);
  assert.equal(grid.columns[0].items[0].start - grid.start, 15);
});

test('a reminder crossing midnight is split at the day boundary without losing its details', () => {
  const reminder = { ...event('23:45', '00:30'), endTime: '2026-12-29T00:30:00+07:00' };
  const grid = layoutWeek(week.days, new Map([[monday, [reminder]]]));
  const first = grid.columns[0].items[0];
  const second = grid.columns[1].items[0];
  assert.equal(first.end - first.start, 15);
  assert.equal(second.end - second.start, 30);
  assert.equal(first.event, second.event);
  assert.equal(grid.columns[2].items.length, 0);
});
