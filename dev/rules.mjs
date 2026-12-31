// The rules this code is held to (docs/specs/_archive/2026-12-30-monitor-structure/SPEC.md, Rules). Each looks at the
// text of the files, and has an example of the mistake it is there for: rules.test.mjs has it find that one first.
//
//   RULES   [{ name, why, check(files) → what breaks it, broken: files that do }]
//     files   { path from app/: its text }
import { posix } from 'node:path'

const bare = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}(,])\/\/.*$/gm, '$1')
const picked = (files, which) => Object.entries(files).filter(([f]) => which.test(f) && !/^vendor\/|\.test\./.test(f))
/** every place in the files a pattern is found, with comments left out */
const found = (files, which, what) =>
  picked(files, which).flatMap(([f, text]) => [...bare(text).matchAll(what)].map((m) => `${f}: ${m[0].trim()}`))
const imports = (files, which) =>
  picked(files, which).flatMap(([f, text]) =>
    [...bare(text).matchAll(/(?:^\s*(?:import|export)\b[^'"]*?|\bimport\()\s*['"`](\.[^'"`$]+)['"`$]/gm)].map((m) => [
      f,
      posix.join(posix.dirname(f), m[1]),
    ]),
  )
const viewOf = (f) => /^views\/([^/]+)\//.exec(f)?.[1]
const RUN = 'run' // the one view that shows others: a fleet run or a session, whichever is picked

export const RULES = [
  {
    name: 'what is under does not import what is over',
    why: 'a component, a rule or a definition can then be used, and tested, with nothing else there',
    broken: { 'ui/chart/axis.js': "import { domain } from '../../stores/domain/index.js'" },
    check(files) {
      const under = {
        'ui/': /^(stores|views|pages)\//,
        'schema/': /^(stores|ui|views|pages)\//,
        'stores/': /^(ui|views|pages)\//,
      }
      return Object.entries(under).flatMap(([at, over]) =>
        imports(files, new RegExp(`^${at}.*\\.js$`))
          .filter(([, to]) => over.test(to))
          .map(([f, to]) => `${f} imports ${to}`),
      )
    },
  },
  {
    name: 'a view imports nothing of another view',
    why: 'a view can be changed or taken out without looking at the rest',
    broken: { 'views/tokens/draw.js': "import { tip } from '../fleet-run/tip.js'" },
    check: (files) =>
      imports(files, /^views\/[^/]+\/.*\.js$/)
        .filter(([f, to]) => viewOf(to) && viewOf(to) !== viewOf(f) && viewOf(f) !== RUN)
        .map(([f, to]) => `${f} imports ${to}`),
  },
  {
    name: 'only the domain stores speak to the monitor',
    why: 'one place asks, keeps the answer and says when it changed',
    broken: { 'views/trends/draw.js': "const all = await fetch('/api/work')" },
    check: (files) =>
      found(files, /\.(js|html)$/, /(?<![.\w])(?:fetch\(|new (?:WebSocket|EventSource)\b)|\bsendBeacon\b/g).filter(
        (x) => !/^(stores\/domain\/|lib\/hot\.js)/.test(x),
      ),
  },
  {
    name: 'only a page and its stores read the address',
    why: 'a view has no address of its own: ten of them share one',
    broken: { 'lib/kpi.js': 'const q = new URLSearchParams(location.search)' },
    check: (files) =>
      found(
        files,
        /\.js$/,
        /(?<![.\w'"-])location(?=\.|\b *=)[.\w]*|\b(?:window|document|win|doc)\.location\b/g,
      ).filter((x) => !/^(pages\/|stores\/ui\/|lib\/hot\.js)/.test(x)),
  },
  {
    name: 'a view keeps nothing between panels, and waits for nothing to be loaded',
    why: 'two panels show one view at once, and one is drawn again on a fresh element',
    broken: { 'views/river/draw.js': 'let zoom = 1\nconst data = await load()\n' },
    check: (files) =>
      found(
        files,
        /^views\/[^/]+\/.*\.js$/,
        /^(?:export )?(?:let|var) \w+|^(?:const [^=]+= |export const [^=]+= )?await\b.*/gm,
      ),
  },
  {
    name: 'a view listens to the page only through its panel',
    why: 'what a panel added is then undone when it goes',
    broken: { 'views/radar/draw.js': "window.addEventListener('keydown', go)" },
    check: (files) =>
      found(
        files,
        /^views\/[^/]+\/.*\.js$/,
        /\b(?:window|document|globalThis|win|doc)\.(?:addEventListener|on[a-z]+ *=)|(?<![.\w])(?:addEventListener|setInterval|requestAnimationFrame)\(/g,
      ),
  },
  {
    name: 'colors are written in ui/tokens.css and lib/palette.js',
    why: 'a stylesheet and a canvas have the same ones, by the same names',
    broken: { 'views/ridges/view.css': ':where(.v06) { color: #fff; }' },
    check: (files) =>
      found(
        files,
        /\.(js|css|html)$/,
        /(?<![&\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgb|hsl)a?\( *[\d.]+/gi,
      ).filter((x) => !/^(ui\/tokens\.css|lib\/palette\.js)/.test(x)),
  },
  {
    name: 'an id in a view is this panel’s own',
    why: 'two of a view may be on one page',
    broken: { 'views/session/draw.js': 's += `<clipPath id="plot">`' },
    check: (files) =>
      found(
        files,
        /^views\/[^/]+\/.*\.js$/,
        /\sid=(?:"(?!\$\{)[^"]*"|[a-z][\w-]*)|\bgetElementById\(['"`](?!\$\{)[^)]*\)/g,
      ),
  },
  {
    name: 'no file is over 800 lines',
    why: 'one that is has more than one thing in it',
    broken: { 'lib/kit.css': 'a { }\n'.repeat(801) },
    check: (files) =>
      picked(files, /\.(js|css|html)$/)
        .filter(([, text]) => text.split('\n').length > 801)
        .map(([f, text]) => `${f}: ${text.split('\n').length - 1} lines`),
  },
]
