import { defineView } from '../../schema/view.js'
import { settingsOf, spanOf } from '../../lib/timelines.js'

export default defineView({
  n: '18', id: '18-timeline', title: 'Master timeline',
  question: 'What moment is every view showing — and where in the run is that?',
  scope: 'fleet', live: true, fit: [5, 60], bare: true,
  options: [
    { key: 'span', section: 'Time', title: 'Time shown', type: 'choice', values: ['1h', '3h', '6h', '12h', '24h', '3d', '7d', '30d', '90d'], names: ['1 hour', '3 hours', '6 hours', '12 hours', '24 hours', '3 days', '7 days', '30 days', '90 days'], default: '12h', hint: 'How much time the strip shows. It ends at now until it is moved back.', also: (t) => (spanOf(t) ? t : undefined) },
    { key: 'zoom', section: 'Time', title: 'Zoom and pan', type: 'flag', values: ['on', 'off'], default: 'on', hint: 'Scroll over the strip to show more or less time around the pointer, and sideways (or with shift) to move it. Dragging the strip moves it too. The label at its right end puts it back.' },
    { key: 'head', section: 'Playhead', title: 'Playhead', type: 'choice', values: ['drag', 'show', 'hide'], names: ['movable', 'shown', 'hidden'], default: 'drag', hint: 'The line at the moment every panel is showing. Movable: click the strip, or drag the line, to go to another moment. Shown: only to look at.' },
    { key: 'follow', section: 'Playhead', title: 'Keep it in view', type: 'flag', values: ['on', 'off'], default: 'on', hint: 'When the playhead runs or is moved off this strip, the strip moves with it.' },
    { key: 'hide', section: 'Other timelines', title: 'Shows the windows of', type: 'timelines', of: 'span', default: '' },
    { key: 'grab', section: 'Other timelines', title: 'Move them from here', type: 'flag', values: ['on', 'off'], default: 'on', hint: 'Drag a window to move that timeline to another stretch of time, or drag its edge to zoom it. Click beside it to bring it there.' },
    { key: 'controls', section: 'Controls', title: 'Row of controls', type: 'choice', values: ['below', 'above', 'none'], default: 'below', hint: 'Play and pause, skips and speeds, and the moment on show. One timeline of a dashboard needs them.' },
    { key: 'skip', section: 'Controls', title: 'Minutes a skip moves', type: 'number', default: 30, when: { controls: ['below', 'above'] }, min: 1 },
    { key: 'steps', section: 'Controls', title: 'Task to task', type: 'flag', values: ['on', 'off'], default: 'on', when: { controls: ['below', 'above'] }, hint: 'The two buttons that go to the start of the task before, or the next one.' },
    { key: 'speeds', section: 'Controls', title: 'Replay speeds', type: 'flag', values: ['on', 'off'], default: 'on', when: { controls: ['below', 'above'] }, hint: 'Offered while the playhead is behind now.' },
    { key: 'draw', section: 'Drawing', title: 'Drawn as', type: 'choice', values: ['runs', 'busy'], names: ['agent runs', 'how many at once'], default: 'runs' },
    { key: 'merges', section: 'Drawing', title: 'Merges', type: 'flag', values: ['on', 'off'], default: 'on', hint: 'A green line where a feature merged.' },
  ],
  upgrade: settingsOf,
  load: () => import('./draw.js'),
})
