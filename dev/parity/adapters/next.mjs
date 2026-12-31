// Where things are on the page, on the side being changed. It starts as the pin's and is edited as the page is.
import { adapter as pin } from './pin.mjs'

export const adapter = {
  ...pin,
  panels: (page) => page.locator('.panelframe'),
  lines: (page) => page.locator('.split-line'),
  menu: (page) => page.locator('.menu'),
  tool: (page, act) => page.locator(`.dz .floatbar [data-do=${{ done: 'layout', go: 'done' }[act] ?? act}]`), // two of them leave it, the changes kept: the first
  grip: (page) => page.locator('.dz .floatbar-grip'),
  another: (page) => page.locator('.strip button[data-do=new]'),
  choice: (page, name) => adapter.menu(page).getByRole('menuitem', { name }),
  /** a panel's view is drawn in the page, or still in a frame of its own */
  async view(page, n) { const p = adapter.panels(page).nth(n), framed = p.locator('iframe'); return (await framed.count()) ? framed.contentFrame().locator('body') : p.locator('.panel') },
  bar: (page, n) => adapter.panels(page).nth(n).locator('.titlebar'),
  files: { view: (id) => `mockups/scenes/${id}/draw.js`, shared: 'mockups/lib/flat.js' },
  gear: (page, n) => adapter.panels(page).nth(n).getByRole('button', { name: /^settings for/ }),
  looks: (page) => page.evaluate(() => { const { selection: { context }, timelines } = window.BUILDER.session; return { scope: context.scope, runs: context.runs.length, windows: timelines.list.map((t) => t.span) } }),
}
