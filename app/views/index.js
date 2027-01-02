// Every view there is, by its name, in the order the catalog lists them. Only what says what a view is (view.js) is
// loaded with this: the monitor reads it too, and has no page to draw on.
import river from './river/view.js'
import ridges from './ridges/view.js'
import radar from './radar/view.js'
import constellation from './agent-constellation/view.js'
import equalizer from './equalizer/view.js'
import fleetRun from './fleet-run/view.js'
import tunnel from './tunnel/view.js'
import timeline from './timeline/view.js'
import agentTimeline from './agent-timeline/view.js'
import trends from './trends/view.js'
import worklist from './worklist/view.js'
import session from './session/view.js'
import run from './run/view.js'
import detail from './detail/view.js'
import kpis from './kpis/view.js'
import focus from './focus/view.js'
import chart from './chart/view.js'
import tokens from './tokens/view.js'
import tokenHeatmap from './token-heatmap/view.js'
import testRuns from './test-runs/view.js'
import runDensity from './run-density/view.js'
import rankFlow from './rank-flow/view.js'
import bars from './bars/view.js'
import dayClock from './day-clock/view.js'
import spread from './spread/view.js'
import runningNow from './running-now/view.js'

export const VIEWS = Object.fromEntries(
  [
    river,
    ridges,
    radar,
    constellation,
    equalizer,
    fleetRun,
    tunnel,
    timeline,
    agentTimeline,
    trends,
    worklist,
    session,
    run,
    detail,
    kpis,
    focus,
    chart,
    tokens,
    tokenHeatmap,
    testRuns,
    runDensity,
    rankFlow,
    bars,
    dayClock,
    spread,
    runningNow,
  ].map((v) => [v.name, v]),
)
