// The ready-made dashboards — how the visualizations sit together. They ship with Builder: the first is the dashboard a
// new install starts with, and each is offered when a dashboard is added ("New dashboard"), beside the bare layouts.
// The catalog shows them too.
// A layout is a tree of splits: `row` lays its parts side by side, `col` stacks them; `sizes` are their shares.
// A leaf is one cell: `m` is the view, by its id, `params` its options as they go in the URL,
// and `tags` the few words in its title bar that say what state the view is in. The title bar has a strip of its own at
// the top;
// `moment: 'mid-run'` opens every cell at the same moment, picked at random from the middle of the latest fleet run,
// and runs them all from there at the clock's own pace — so the grid looks as a live one would, part-way through.
// `fixed` gives a cell that many pixels and no more (dragging a line beside it resizes the cells either side of it),
// and `bar` says where its title bar is: 'top' unless it says 'bottom' or 'none' — a fixed cell with none is a thin
// strip such as the master timeline. `ties` holds the line after each part to another line of the layout, named
// '<path of its split>:<part>', so the two move as one (lib/ties.js); null for a line of its own.
import { VIEWS } from '../views/index.js'

/** a view's id, by its name */
const id = (/** @type {string} */ name) => VIEWS[name].id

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
          m: id('worklist'),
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
                { m: id('run'), params: { rows: 'auto' }, tags: ['what is picked', 'real time'] },
                {
                  split: 'col',
                  sizes: [50, 0, 50],
                  parts: [
                    // 3 h: as far in as the wheel goes
                    { m: id('tunnel'), params: { p: '3h', mode: 'fill' }, tags: ['last 3 h', 'fill', 'real time'] },
                    {
                      m: id('equalizer'),
                      params: { v: 'fleet', look: 'equalizer', size: 'sm' },
                      title: 'Fleet equalizer',
                      fixed: 82,
                    }, // the six meters: the whole fleet, by kind of work
                    // the cells alone, so they start under the title bar
                    { m: id('equalizer'), params: { v: 'grid', look: 'heatmap' } },
                  ],
                },
              ],
            },
            // the scrubber every cell follows, in a row of its own, under its title bar
            { m: id('timeline'), params: {}, fixed: 120 },
            // the 30 days around it, with a window on the stretch the scrubber shows
            { m: id('timeline'), params: { span: '30d', controls: 'none', head: 'show' }, fixed: 106, bar: 'none' },
            { m: id('river'), params: { rows: 4 }, tags: ['up to 4 features', 'real time'] },
          ],
        },
      ],
    },
  },
  {
    id: 'overview',
    title: 'Overview',
    about:
      'The figures of the last 7 days, each against what is usual or its target; everything running now underneath.',
    layout: {
      split: 'col',
      sizes: [41, 59],
      parts: [
        {
          m: id('kpis'),
          params: { period: '7' },
          // the tiles, as the view remembers them (schema/tiles.js)
          memory: {
            kpis: [
              'tasks-done:b-t25:x-time:t-neutral',
              'leverage:hero:c-dots:det:b-avg:x-time',
              'active-time:hero:c-dots:det:b-avg:x-time',
              'features-landed:hero:c-bars:x-time:t-green',
              'spend:ns',
              'tokens-rate:hero:c-dots:b-avg:x-time',
              'first-pass:hero:c-dots:det:b-t88:x-time:t-split',
              'commits:c-dots:b-avg:x-time',
              'open-waits:c-bars',
              'lead-time',
              'lasting-code:c-dots:b-t90:x-time',
            ].join(),
          },
        },
        { m: id('running-now'), params: {} },
      ],
    },
  },
  {
    id: 'agent-monitor',
    title: 'Agent Monitor',
    about:
      'The work list over the steps of the run picked in it; that run large over the timelines and the pipeline; time, activity and tokens down the side.',
    layout: {
      split: 'row',
      sizes: [0, 65, 35],
      parts: [
        {
          split: 'col',
          sizes: [64, 36],
          fixed: 567,
          ties: ['2:4'], // level with the line over the tokens on the right, as the run's is
          parts: [
            {
              m: id('worklist'),
              params: { limit: '30d' },
              title: 'Work',
              tags: ['every project', 'last 30 days'],
              memory: { kinds: [], projects: [], when: [-1] }, // what is running
            },
            { m: id('detail'), params: {} },
          ],
        },
        {
          split: 'col',
          sizes: [64, 8.6, 7.4, 20],
          ties: ['2:4', null, null],
          parts: [
            { m: id('run'), params: { rows: 'auto' }, tags: ['what is picked', 'real time'] },
            { m: id('timeline'), params: {} },
            { m: id('timeline'), params: { span: '30d', controls: 'none', head: 'show' }, bar: 'none' },
            { m: id('river'), params: { rows: 4 }, tags: ['up to 4 features', 'real time'] },
          ],
        },
        {
          split: 'col',
          sizes: [20, 0, 18.6, 23.6, 37.8],
          parts: [
            {
              m: id('tunnel'),
              params: { p: '3h', mode: 'line', c: 'kind' },
              tags: ['last 3 h', 'line', 'real time'],
            },
            {
              m: id('equalizer'),
              params: { v: 'fleet', look: 'equalizer', size: 'sm' },
              title: 'Fleet equalizer',
              fixed: 72,
            },
            { m: id('equalizer'), params: { v: 'grid', look: 'heatmap' } },
            { m: id('tokens'), params: {} },
            {
              m: id('spread'),
              params: {
                measure: 'tokens',
                by: 'project',
                drawn: 'flow',
                sheet: 'slate-900',
                pace: '1',
                tails: 'off',
                period: '7',
                size: 'tokens',
                speed: '1',
                scale: 'off',
                zoom: '15',
              },
            },
          ],
        },
      ],
    },
  },
  {
    id: 'tokens',
    title: 'Tokens',
    about:
      'How many tokens runs take and how fast they are being written, side by side; everything running now underneath.',
    layout: {
      split: 'col',
      sizes: [50, 50],
      parts: [
        {
          split: 'row',
          sizes: [50, 50],
          parts: [
            { m: id('run-density'), params: { measure: 'tokens' } },
            { m: id('tokens'), params: {} },
          ],
        },
        { m: id('running-now'), params: {} },
      ],
    },
  },
]
