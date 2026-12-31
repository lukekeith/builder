// The units everything is counted in, for the pages and the monitor alike.
export const SECOND = 1000,
  MINUTE = 60 * SECOND,
  HOUR = 60 * MINUTE,
  DAY = 24 * HOUR // in ms

/** the lengths of time a figure is given for: days, and what each is called */
/** @type {[number, ...string[]][]} */
export const PERIODS = [
  [1, '24 hours'],
  [7, '7 days'],
  [30, '30 days'],
  [90, '90 days'],
]
