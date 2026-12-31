// The colors views are drawn in, by the job each does: cat tells things apart (always in this order), st is a state
// (kept for that), seq is how much of something (one hue, darker to lighter).
export const C = {
  bg: '#06080c',
  text: '#e8ecf2',
  dim: '#8d97a8',
  faint: '#263043',
  line: '#3a4760',
  cat: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
  st: {
    running: '#5cc8ff',
    queued: '#566176',
    waiting: '#fbb315',
    parked: '#f18a59',
    failed: '#dc3c3d',
    done: '#0aac23',
  },
  seq: ['#12305a', '#1757ac', '#257de0', '#6aabf1', '#cce3fd'],
}
