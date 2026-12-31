// Where things are on the page, on the side being changed. It starts as the pin's and is edited as the page is.
import { adapter as pin } from './pin.mjs'

export const adapter = {
  ...pin,
  panels: (page) => page.locator('.panelframe:not(.stage *, .list *)'), // the dashboard's own: a grid shown in the catalog is a view there
  lines: (page) => page.locator('.split-line'),
  menu: (page) => page.locator('.menu'),
  tool: (page, act) => page.locator(`.dz .floatbar [data-do=${{ done: 'layout', go: 'done' }[act] ?? act}]`), // two of them leave it, the changes kept: the first
  grip: (page) => page.locator('.dz .floatbar-grip'),
  another: (page) => page.locator('.strip button[data-do=new]'),
  choice: (page, name) => adapter.menu(page).getByRole('menuitem', { name }),
  view: async (page, n) => adapter.panels(page).nth(n).locator('.panel'),
  stage: (page, n = 0) => page.locator('.stage-view').nth(n),
  stages: (page) => page.locator('.stage-view, .stage .preview').count(), // and the pictures of presets beside it
  bar: (page, n) => adapter.panels(page).nth(n).locator('.titlebar'),
  files: { view: (id) => `mockups/scenes/${id}/draw.js`, shared: 'mockups/lib/flat.js' },
  gear: (page, n) => adapter.panels(page).nth(n).getByRole('button', { name: /^settings for/ }),
  looks: (page) => page.evaluate(() => { const { selection: { context }, timelines } = window.BUILDER.session; return { scope: context.scope, runs: context.runs.length, windows: timelines.list.map((t) => t.span) } }),
}
