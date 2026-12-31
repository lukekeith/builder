// The ready-made dashboards — how the visualizations sit together. They ship with Builder: the first is the dashboard a
// new install starts with, and each is offered when a dashboard is added ("New dashboard"), beside the bare layouts.
// The catalog shows them too.
// A layout is a tree of splits: `row` lays its parts side by side, `col` stacks them; `sizes` are their shares.
// A leaf is one cell: `m` is the view (its folder under views/), `params` its options as they go in the URL,
// and `tags` the few words in its title bar that say what state the view is in. The title bar has a strip of its own at
// the top;
// `moment: 'mid-run'` opens every cell at the same moment, picked at random from the middle of the latest fleet run,
// and runs them all from there at the clock's own pace — so the grid looks as a live one would, part-way through.
// `fixed` gives a cell that many pixels and no more (dragging a line beside it resizes the cells either side of it),
// and `bar` says where its
// title bar is: 'top' unless it says 'bottom' or 'none' — a fixed cell with none is a thin strip such as the master
// timeline.
export const GRIDS = [
  {
    id: 'fleet-watch',
    title: 'Fleet watch',
    moment: 'mid-run',
    about:
      'A list of all the work down the side; one fleet run large, time and activity beside it, the pipeline underneath.',
    layout: {
      split: 'row',
      sizes: [0, 100],
      parts: [
        {
          m: '21-worklist',
          params: { limit: '30d' },
          title: 'Work',
          tags: ['every project', 'last 30 days'],
          memory: { kinds: [], projects: [], when: [-1, 1] },
          fixed: 320,
        }, // every fleet run and agent run, as a list to search: a click takes every view there
        {
          split: 'col',
          sizes: [76.355, 0, 0, 23.645],
          parts: [
            {
              split: 'row',
              sizes: [66, 34],
              parts: [
                // a fleet run or a session, whichever is picked in the list
                { m: '23-run', params: { rows: 'auto' }, tags: ['what is picked', 'real time'] },
                {
                  split: 'col',
                  sizes: [50, 0, 50],
                  parts: [
                    // 3 h: as far in as the wheel goes
                    { m: '17-tunnel', params: { p: '3h', mode: 'fill' }, tags: ['last 3 h', 'fill', 'real time'] },
                    {
                      m: '11-equalizer',
                      params: { v: 'fleet', look: 'equalizer', size: 'sm' },
                      title: 'Fleet equalizer',
                      fixed: 82,
                    }, // the six meters: the whole fleet, by kind of work
                    // the cells alone, so they start under the title bar
                    { m: '11-equalizer', params: { v: 'grid', look: 'heatmap' } },
                  ],
                },
              ],
            },
            // the scrubber every cell follows, in a row of its own, under its title bar
            { m: '18-timeline', params: {}, fixed: 120 },
            // the 30 days around it, with a window on the stretch the scrubber shows
            { m: '18-timeline', params: { span: '30d', controls: 'none', head: 'show' }, fixed: 106, bar: 'none' },
            { m: '02-river', params: { rows: 4 }, tags: ['up to 4 features', 'real time'] },
          ],
        },
      ],
    },
  },
]
