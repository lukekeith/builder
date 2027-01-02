// The pages under app/: which file an address asks for, and what it is sent as.
//
//   sendFile(req, res, at, path, dev)   at: the address · path: its path, made safe · dev: started for development, so
//                                       a page is told to listen for changes (reload.mjs)
import { readFile } from 'node:fs/promises'
import { join, extname } from 'node:path'

export const PAGES = join(import.meta.dirname, '..', '..', 'app')

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
}

export async function sendFile(req, res, at, path, dev) {
  const file = join(
    PAGES,
    path === '/' || /^\/d\/[\w-]+\/?$/.test(path) ? 'index.html' : /^\/catalog\/?$/.test(path) ? 'catalog.html' : path,
  )
  if (!file.startsWith(PAGES) || /[/\\]data[/\\]/.test(file.slice(PAGES.length))) return res.writeHead(403).end()
  let body
  try {
    body = await readFile(file)
  } catch {
    return res.writeHead(404).end('not found')
  } // read first: a missing file must not answer twice
  // a view that was saved is asked for again by another name (?at=, lib/hot.js), and so must be the files it is made
  // of, or the page would keep the ones it has
  const again = dev && /^\d+$/.test(at.searchParams.get('at') ?? '') && /^\/views\/.+\.js$/.test(path)
  if (again)
    body = String(body).replace(/((?:from |import\()')(\.\/[^'?]+\.js)'/g, `$1$2?at=${at.searchParams.get('at')}'`)
  if (dev && extname(file) === '.html')
    // the page listens for changes
    body = Buffer.concat([body, Buffer.from('\n<script type="module" src="/lib/hot.js"></script>\n')])
  res
    .writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
    .end(body)
}
