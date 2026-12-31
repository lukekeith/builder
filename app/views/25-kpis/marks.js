// The marks the KPI editor and the catalog of KPIs both draw.
import { h } from '../../ui/el.js'
import { badge } from '../../ui/primitive/badge/badge.js'

/** an element from its HTML */
export const mark = (html) => h('i', { html }).firstChild
// the mark of a motion KPI — one made to be watched, moving by the second — wherever KPIs are chosen or named
const WAVE =
  '<svg viewBox="0 0 14 10" width="12" height="9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 5h2.500l1.500-4 3 8 1.500-4H13"/></svg>'
/** its wave alone, for a choice that has the word */
export const wave = () => h('i', { class: 'mo', html: WAVE })
export const motion = () =>
  badge(null, {
    look: 'live',
    text: 'motion',
    icon: WAVE,
    title: 'a motion KPI: of what is running this minute, so it moves by the second',
  }).el
/** by it, what floats can be dragged */
export const GRIP =
  '<svg viewBox="0 0 8 14" width="7" height="12" fill="currentColor" aria-hidden="true"><circle cx="2" cy="2" r="1.1"/><circle cx="6" cy="2" r="1.1"/><circle cx="2" cy="7" r="1.1"/><circle cx="6" cy="7" r="1.1"/><circle cx="2" cy="12" r="1.1"/><circle cx="6" cy="12" r="1.1"/></svg>'
