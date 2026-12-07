// Viewing slots: the next 14 days from tomorrow, weekdays and Saturday mornings, no Sundays.
// Pure functions so the rules are easy to test.

export const WEEKDAY_TIMES = ['10:00', '12:00', '14:00', '17:30', '18:30'];
export const SATURDAY_TIMES = ['10:00', '11:30', '13:00'];
export const MODES = ['in-person', 'video'];
export const DAYS_AHEAD = 14;

const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** All bookable slots, ignoring who has taken them. */
export function allSlots(now = new Date()) {
  const out = [];
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (let i = 1; i <= DAYS_AHEAD; i++) {
    const d = new Date(day); d.setDate(day.getDate() + i);
    const dow = d.getDay();
    const times = dow === 0 ? [] : dow === 6 ? SATURDAY_TIMES : WEEKDAY_TIMES;
    if (times.length) out.push({ date: isoDate(d), times });
  }
  return out;
}

/** Slots with `taken` marked, taken = Set of "YYYY-MM-DD HH:MM". */
export function slotsFor(taken, now = new Date()) {
  return allSlots(now).map((d) => ({ date: d.date, times: d.times.map((t) => ({ time: t, free: !taken.has(`${d.date} ${t}`) })) }));
}

export function validSlot(date, time, now = new Date()) {
  return allSlots(now).some((d) => d.date === date && d.times.includes(time));
}
