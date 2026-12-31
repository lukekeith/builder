// Where things are on the page, on the side being changed. It starts as the pin's and is edited as the page is.
import { adapter as pin } from './pin.mjs'

export const adapter = {
  ...pin,
  looks: (page) => page.evaluate(() => { const { selection: { context }, timelines } = window.BUILDER.session; return { scope: context.scope, runs: context.runs.length, windows: timelines.list.map((t) => t.span) } }),
}
