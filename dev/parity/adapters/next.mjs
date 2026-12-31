// Where things are on the page, on the side being changed. It starts as the pin's and is edited as the page is.
import { adapter as pin } from './pin.mjs'

import { named } from '../ids.mjs'

export const adapter = {
  ...pin,
  // the dashboard's own: a grid shown in the catalog is a view there
  panels: (page) => page.locator('.panelframe:not(.stage *, .list *)'),
  lines: (page) => page.locator('.split-line'),
  menu: (page) => page.locator('.menu'),
  keep: (page) => page.mouse.click(800, 10), // on the dark
  drop: async (page, n = 1) => {
    for (let i = 0; i < n; i++) await page.keyboard.press('Meta+z')
    await page.keyboard.press('Escape')
  },
  undo: async (page) => {
    await page.mouse.move(800, 10) // off the board, as the pointer is on a button
    await page.keyboard.press('Meta+z')
  },
  editing: (page) => page.locator('.outline-page.in'),
  unlike: '.outline-page, .outline-hung, .outline-page-off, .dz .hint, .dz .del',
  another: (page) => page.locator('.strip button[data-do=new]'),
  choice: (page, name) => adapter.menu(page).getByRole('menuitem', { name }),
  view: async (page, n) => adapter.panels(page).nth(n).locator('.panel'),
  stage: (page, n = 0) => page.locator('.stage-view').nth(n),
  stages: (page) => page.locator('.stage-view, .stage .preview').count(), // and the pictures of presets beside it
  bar: (page, n) => adapter.panels(page).nth(n).locator('.titlebar'),
  files: { view: (id) => `app/views/${named(id)}/draw.js`, shared: 'app/lib/flat.js' },
  gear: (page, n) =>
    adapter
      .panels(page)
      .nth(n)
      .getByRole('button', { name: /^settings for/ }),
  looks: (page) =>
    page.evaluate(() => {
      const {
        selection: { context },
        timelines,
      } = window.BUILDER.session
      return {
        scope: context.scope,
        project: context.project,
        runs: context.runs.length,
        windows: timelines.list.map((t) => t.span),
      }
    }),
}
