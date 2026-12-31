// Every view there is, in the order the catalog lists them. Only what says what a view is (view.js) is loaded with
// this: the
// monitor reads it too, and has no page to draw on.
import v02 from './02-river/view.js'
import v06 from './06-ridges/view.js'
import v10 from './10-radar/view.js'
import v11 from './11-equalizer/view.js'
import v16 from './16-run/view.js'
import v17 from './17-tunnel/view.js'
import v18 from './18-timeline/view.js'
import v19 from './19-agent-timeline/view.js'
import v20 from './20-trends/view.js'
import v21 from './21-worklist/view.js'
import v22 from './22-session/view.js'
import v23 from './23-run/view.js'
import v24 from './24-detail/view.js'
import v25 from './25-kpis/view.js'
import v26 from './26-focus/view.js'
import v27 from './27-chart/view.js'
import v28 from './28-tokens/view.js'
import v29 from './29-token-heatmap/view.js'

export const VIEWS = Object.fromEntries(
  [v02, v06, v10, v11, v16, v17, v18, v19, v20, v21, v22, v23, v24, v25, v26, v27, v28, v29].map((v) => [v.id, v]),
)
