#!/usr/bin/env node
// The picture each view has of itself, for choosing one: views/<name>/thumb.jpg, drawn from the invented records. Run
// density and the treemap have one for each metric they can show as well: thumb-<metric>.jpg.
//   node dev/thumbs.mjs [<name>…]     all of them, or those named: again after a view's looks have changed
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { apart, eachOf, pictureOf } from '../app/schema/metrics.js'
import { VIEWS } from '../app/views/index.js'
import { freePort } from './parity/serve.mjs'

const root = join(import.meta.dirname, '..'),
  names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(VIEWS),
  config = mkdtempSync(join(tmpdir(), 'thumbs-')),
  port = await freePort(),
  at = `http://localhost:${port}`,
  // a monitor of its own: no records and no dashboards but its own empty ones
  side = spawn(process.execPath, [join(root, 'monitor/serve.mjs'), String(port)], {
    env: { ...process.env, CLAUDE_CONFIG_DIR: config },
    stdio: 'ignore',
  })
const up = async () => {
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(`${at}/catalog`).then(
        (r) => r.ok,
        () => false,
      )
    )
      return
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('the monitor did not start')
}
let failed = 0,
  made = 0
try {
  await up()
  const b = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default'] }),
    todo = names.flatMap((name) => [
      { name, to: '', file: 'thumb' },
      ...(apart(name) ? eachOf(name) : []).map(({ shown: { config, look } }) => ({
        name,
        to: `?${Object.entries({ ...config, ...look })
          .filter(([, v]) => v)
          .map(([k, v]) => `o.${k}=${v}`)
          .join('&')}`,
        file: pictureOf(name, config),
      })),
    ])
  made = todo.length
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      const whole = await b.newPage({ viewport: { width: 1060, height: 450 }, reducedMotion: 'reduce' }),
        // a view with one for each metric has them at half the size: a card shows them 240 px wide
        small = await b.newPage({
          viewport: { width: 1060, height: 450 },
          deviceScaleFactor: 0.5,
          reducedMotion: 'reduce',
        })
      for (let next = todo.shift(); next; next = todo.shift()) {
        const { name, to, file } = next,
          // one with its main settings on the bar has several rows of them over it
          rows = VIEWS[name].options?.some((o) => o.top),
          page = to || rows ? small : whole
        try {
          await page.setViewportSize({ width: 1060, height: rows ? 760 : 450 })
          await page.goto('about:blank')
          await page.goto(`${at}/catalog#${name}${to}`)
          const el = page.locator(`.v-${name}`).last()
          await el.waitFor({ timeout: 10000 })
          await page.waitForTimeout(2500)
          await el.screenshot({ path: join(root, 'app/views', name, `${file}.jpg`), type: 'jpeg', quality: 80 })
        } catch (e) {
          failed++
          console.error(`${name}: ${e.message.split('\n')[0]}`)
        }
      }
    }),
  )
  await b.close()
} finally {
  side.kill()
  rmSync(config, { recursive: true, force: true })
}
console.log(`${made - failed} pictures${failed ? `, ${failed} failed` : ''}`)
process.exit(failed ? 1 : 0)
