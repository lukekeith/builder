// Where things are on the page, on the pinned side: a panel's view is a document of its own, in an iframe. The other
// side's adapter (next.mjs) answers the same questions; a scenario asks only these, and is the same for both.
export const adapter = {
  /** what the page's views are told to look at, and how long each timeline shows */
  looks: (page) =>
    page.evaluate(() => {
      const S = window.BUILDER_STORE
      return {
        scope: S.context.scope,
        project: S.context.project,
        runs: S.context.runs.length,
        windows: S.timelines.map((t) => t.span),
      }
    }),
  /** the panels of the dashboard, in reading order, and the lines between them */
  panels: (page) => page.locator('.cell'),
  lines: (page) => page.locator('.gv .line'),
  /** the root of its view: what a scenario looks for a control in, and reads text from */
  view: async (page, n) => adapter.panels(page).nth(n).frameLocator('iframe').locator('body'),
  /** a view shown alone: /view.html, or the catalog's stage */
  alone: (page) => page.locator('body'),
  stage: (page, n = 0) => page.locator('.stage iframe').nth(n).contentFrame().locator('body'),
  stages: (page) => page.locator('.stage iframe').count(),
  /** a panel's title bar, and the settings button in it */
  bar: (page, n) => page.locator('.cell').nth(n).locator('.tbar'),
  gear: (page, n) =>
    page
      .locator('.cell')
      .nth(n)
      .getByRole('button', { name: /^settings for/ }),
  /** the timeline strip in a view: where the pointer works it, and the cursor it shows */
  strip: (view) => view.locator('.tl .track').first(),
  /** the catalog: its bar, and the part beside its list */
  modes: (page) => page.locator('header.top'),
  stageBox: (page) => page.locator('.stage'),
  /** row n of a work list, tile n of the KPIs */
  row: (view, n) => view.locator('.wl-row').nth(n),
  tile: (view, n) => view.locator('.kt').nth(n),
  /** a file of the site that one view alone is made of, and one that every view uses */
  files: { view: (id) => `mockups/scenes/${id}.js`, shared: 'mockups/lib/flat.js' },
  dialog: (page) => page.getByRole('dialog', { name: 'panel settings' }),
  menu: (page) => page.locator('.dmenu'),
  // of the layout editor's
  tool: (page, act) => page.locator(act === 'go' ? '.dz .fbar .go' : `.dz .fbar [data-do=${act}]`).first(),
  // leaving it: with the changes, and without them (n: how many there are to take back); taking back the last one
  keep: (page) => adapter.tool(page, 'done').click(),
  drop: (page) => adapter.tool(page, 'cancel').click(),
  undo: (page) => adapter.tool(page, 'undo').click(),
  editing: (page) => adapter.tool(page, 'done'),
  // what says a mode is on: not the same on the two sides, on purpose, and left out of the pictures of both
  unlike: '.dz .fbar, .dz .hint, #grid > .fbar:has([title^="configure mode"])',
  another: (page) => page.locator('.tabs button[data-do=new]'), // the + after the last tab
  choice: (page, name) => adapter.menu(page).getByRole('button', { name }), // one of the menu's
  tabs: (page) => page.getByRole('tab'),
}
