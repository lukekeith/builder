// How the hour and the day are written, for a view that lets it be chosen (views/29-token-heatmap/draw.js).
//   hourAs(how, t) 'ampm' 1 PM · 'short' 01p · 'military' 1300, from 000 · 'two' 13, from 01 to 24, which is midnight ·
//                    'colon' 13:00. Past the hour the minutes are said too
//   dayAs(how, t)    'month' Dec 7 · 'day' 7 Dec · 'slash' 12/07 · 'slash-day' 07/12 · 'week' Mon 7
export const HOURS = { ampm: '1 PM', short: '01p', military: '1300', two: '13', colon: '13:00' }
export const DAYS = { month: 'Dec 7', day: '7 Dec', slash: '12/07', 'slash-day': '07/12', week: 'Mon 7' }
const two = (n) => String(n).padStart(2, '0')
export function hourAs(how, t) {
  const d = new Date(t),
    h = d.getHours(),
    m = d.getMinutes(),
    twelve = h % 12 || 12,
    past = m ? `:${two(m)}` : ''
  if (how === 'short') return `${two(twelve)}${past}${h < 12 ? 'a' : 'p'}`
  if (how === 'military') return String(h * 100 + m).padStart(3, '0')
  if (how === 'two') return past ? `${two(h)}${past}` : two(h || 24)
  if (how === 'colon') return `${two(h)}:${two(m)}`
  return `${twelve}${past} ${h < 12 ? 'AM' : 'PM'}`
}
export function dayAs(how, t) {
  const d = new Date(t),
    say = (o) => d.toLocaleDateString('en-US', o),
    month = say({ month: 'short' }),
    day = d.getDate(),
    mm = two(d.getMonth() + 1)
  return how === 'day'
    ? `${day} ${month}`
    : how === 'slash'
      ? `${mm}/${two(day)}`
      : how === 'slash-day'
        ? `${two(day)}/${mm}`
        : how === 'week'
          ? `${say({ weekday: 'short' })} ${day}`
          : `${month} ${day}`
}
