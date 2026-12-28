// Sample data shaped like what builder records: registry MANIFEST.md states, fleet.json statuses,
// dispatch roles and per-session cost. Seeded, so every mockup shows the same machine.
import { C, ST_LABEL, rng } from './kit.js'

const R = rng(42)
export const STAGES = ['spec', 'aligned', 'audited', 'planned', 'building', 'built', 'signed-off', 'verified', 'shipped']
export const SIZES = ['sm', 'md', 'lg', 'xl']
export const PROJECTS = ['d2m', 'truesheet', 'makeready', 'fai-erp', 'dfwrepro', 'builder'].map((id, i) => ({ id, c: C.cat[i] }))
export const ROLES = {
  orchestrator: { c: C.cat[0], model: 'opus-5-6' },
  planner: { c: C.cat[1], model: 'opus-5-6' },
  implementer: { c: C.cat[2], model: 'sonnet-5-6' },
  reviewer: { c: C.cat[4], model: 'opus-5-6' },
  verifier: { c: C.cat[6], model: 'sonnet-5-6' },
  walker: { c: C.cat[3], model: 'opus-5-6' },
}
const NAMES = ['share-links', 'bulk-tags', 'invoice-export', 'sso-login', 'audit-trail', 'csv-import', 'push-alerts', 'rate-limits', 'team-roles', 'search-v2', 'webhooks', 'pdf-reports', 'offline-sync', 'billing-portal', 'activity-feed', 'api-keys', 'saved-filters', 'email-digest', 'file-versions', 'comment-threads', 'usage-meter', 'onboarding', 'geo-fences', 'sheet-compare', 'batch-print', 'job-scheduler', 'price-rules', 'data-retention', 'mobile-nav', 'quick-add', 'role-audit', 'map-layers', 'export-queue', 'sync-status', 'crew-calendar', 'photo-notes']
const PARK = ['open product decision: who may revoke a link', 'merge tier went red: check::no-red', 'config change needed: verify.db.url', 'env-broken twice: dev DB will not start']
const WEIGHT = [2, 1, 2, 3, 9, 4, 3, 2, 7]
const pickStage = () => {
  let x = R() * WEIGHT.reduce((a, b) => a + b)
  return WEIGHT.findIndex((w) => (x -= w) < 0)
}
export const FEATURES = NAMES.map((name, i) => {
  const stage = pickStage(), r = R()
  const status = stage < 4 ? (r < 0.35 ? 'running' : 'queued')
    : stage === 4 ? (r < 0.58 ? 'running' : r < 0.78 ? 'parked' : r < 0.86 ? 'failed' : 'queued')
    : stage === 5 ? 'waiting' : stage === 6 ? (r < 0.5 ? 'running' : 'waiting') : stage === 7 ? 'waiting' : 'done'
  const size = Math.min(3, Math.floor(R() * R() * 5)), tasks = 3 + size * 3 + Math.floor(R() * 4)
  const done = stage > 4 ? tasks : stage < 4 ? 0 : Math.floor(tasks * (0.15 + R() * 0.75))
  const agents = status !== 'running' ? [] : stage < 4 ? ['planner'] : stage === 6 ? ['verifier'] : ['orchestrator', 'implementer', ...(R() < 0.7 ? ['reviewer'] : []), ...(R() < 0.3 ? ['implementer'] : [])]
  return {
    name, project: PROJECTS[i % PROJECTS.length].id, stage, status, size, tasks, done, agents,
    prog: R(), runs: 1 + Math.floor(R() * 5), cost: +(1.5 + size * 4 + R() * 6).toFixed(2), waitH: +(R() * R() * 120).toFixed(1),
    need: stage === 5 ? 'walk it' : stage >= 6 && status === 'waiting' ? 'ship it' : null,
    reason: status === 'parked' ? PARK[Math.floor(R() * PARK.length)] : status === 'failed' ? 'no progress in 3 runs' : null,
  }
})
export const statusLegend = Object.keys(C.st).map((k) => ({ c: C.st[k], label: ST_LABEL[k] }))
export const roleLegend = Object.entries(ROLES).map(([k, v]) => ({ c: v.c, label: `${k} · ${v.model}` }))
export const projectLegend = PROJECTS.map((p) => ({ c: p.c, label: p.id }))
export const count = (fn) => FEATURES.filter(fn).length
export const featureTip = (f) => `<b>${f.name}</b><span>${f.project} · ${SIZES[f.size]} · ${STAGES[f.stage]}</span><br>${ST_LABEL[f.status]}${f.need ? ' — ' + f.need : ''}${f.reason ? '<br><span>' + f.reason + '</span>' : ''}<br><span>${f.done}/${f.tasks} tasks · ${f.runs} runs · $${f.cost.toFixed(2)}</span>`
