import test from 'node:test'
import assert from 'node:assert/strict'
import { readDetail } from './detail.mjs'

const T0 = Date.parse('2026-12-01T10:00:00.000Z')
const line = (s, o) =>
  JSON.stringify({ cwd: '/Users/x/www/shop', timestamp: new Date(T0 + s * 1000).toISOString(), ...o })
const says = (s, ...content) => line(s, { type: 'assistant', message: { content } })
const back = (s, id, result, extra = {}) =>
  line(s, {
    type: 'user',
    message: { content: [{ type: 'tool_result', tool_use_id: id, ...extra }] },
    toolUseResult: result,
  })
const use = (id, name, input) => ({ type: 'tool_use', id, name, input })

test('a transcript read as steps: what was done, never what was written', () => {
  const d = readDetail(
    [
      JSON.stringify({ type: 'ai-title', aiTitle: 'Cart totals' }),
      line(0, {
        type: 'user',
        message: { content: 'add a total to the cart <system-reminder>hidden</system-reminder>' },
      }),
      line(1, { type: 'user', isMeta: true, message: { content: 'not shown' } }),
      line(1, { type: 'user', isCompactSummary: true, message: { content: 'This session is being continued' } }),
      says(
        2,
        { type: 'text', text: 'Reading the cart first.\n```js\nconst secret = 1\n```\nThen the total.' },
        use('r1', 'Read', { file_path: '/Users/x/www/shop/src/cart.js' }),
        use('r2', 'Read', { file_path: '/Users/x/www/shop/src/total.js' }),
      ),
      back(3, 'r1', {}),
      back(3, 'r2', {}),
      says(4, use('e1', 'Edit', { file_path: '/Users/x/www/shop/src/cart.js', old_string: 'a', new_string: 'b\nc' })),
      back(6, 'e1', { structuredPatch: [{ lines: [' x', '-a', '+b', '+c', '+d'] }] }),
      says(
        7,
        use('b1', 'Bash', { command: 'npm test', description: 'Run the tests' }),
        use('b2', 'Bash', { command: "git commit -qm 'cart: a total' -m 'Co-Authored-By: x'" }),
        use('t1', 'ToolSearch', { query: 'x' }),
      ),
      back(9, 'b1', {}, { is_error: true }),
      back(9, 'b2', {
        bashEditDiff: {
          files: [{ filePath: '/Users/x/www/shop/a.txt', created: true, hunks: [{ lines: ['+1', '+2'] }] }],
        },
      }),
      says(
        9.5,
        use('b3', 'Bash', { command: "cd /x && git diff --stat | grep -n 'secret thing' ; SECRET=1 ./bin/run x" }),
      ),
      says(10, use('a1', 'Agent', { description: 'Review the total', subagent_type: 'reviewer', prompt: 'long' })),
      back(40, 'a1', { agentId: 'abc' }),
      says(41, use('b9', 'Bash', { command: 'sleep 9', description: 'Wait for the build' })),
    ].join('\n'),
  )
  assert.equal(d.title, 'Cart totals')
  assert.deepEqual(
    d.items.map((i) => i.kind),
    ['ask', 'say', 'read', 'edit', 'tests', 'commit', 'shell', 'agent', 'shell'],
  )
  assert.equal(d.items[0].text, 'add a total to the cart')
  assert.equal(d.items[1].text.includes('secret'), false) // code is left out of what it said
  // reads in a row are one step, paths from the project's root
  assert.deepEqual(d.items[2].files, ['src/cart.js', 'src/total.js'])
  // counted from the patch as recorded
  assert.deepEqual([d.items[3].file, d.items[3].added, d.items[3].removed, d.items[3].ms], ['src/cart.js', 3, 1, 2000])
  assert.deepEqual([d.items[4].text, d.items[4].failed], ['Run the tests', true])
  assert.deepEqual(
    [d.items[5].text, d.items[5].files],
    ['cart: a total', [{ file: 'a.txt', added: 2, removed: 0, created: true }]],
  )
  assert.deepEqual(
    [d.items[7].text, d.items[7].sub, d.agents.get('a1'), d.items[7].ms],
    ['Review the total', 'reviewer', 'abc', 30000],
  )
  assert.equal(d.items[6].text, 'git diff · grep · run') // undescribed: the programs it ran, not their arguments
  assert.deepEqual([d.items[8].running, d.items[7].running], [true, undefined]) // no result yet: still running
  assert.equal(JSON.stringify(d.items).includes('npm test'), false) // a shell step is its description, not its command
})

test('a request that is only a paste is named by the first line of it', () => {
  const asks = (content) => readDetail(line(0, { type: 'user', message: { content } })).items.map((i) => i.text)
  assert.deepEqual(asks('\n<pasted_content id="1">\n# Build a palette\n\nIt opens on K.\n</pasted_content id="1">'), [
    'Pasted: Build a palette',
  ])
  assert.deepEqual(asks('do this <pasted_content id="1">x</pasted_content>'), ['do this'])
})

test('a commit is named by its own message, not by a script that ran before it', () => {
  const name = (command) => readDetail(says(0, use('b', 'Bash', { command }))).items[0].text
  assert.equal(
    name('python3 - <<\'E\'\nimport json\nE\ngit add . && git commit -qm "cart: a total" -m "By: x"'),
    'cart: a total',
  )
  assert.equal(name('git commit -m "$(cat <<\'EOF\'\ncart: a total\n\nBy: x\nEOF\n)"'), 'cart: a total')
  assert.equal(name("git commit -F - <<'EOF'\ncart: a total\nEOF"), 'cart: a total')
  assert.equal(name('git commit --amend --no-edit'), 'a commit')
  assert.equal(name('cd app && git -C ../x -c user.name=me commit -m "cart: a total"'), 'cart: a total')
})

test('a command that only mentions a commit is not one', () => {
  const kind = (command) => readDetail(says(0, use('b', 'Bash', { command }))).items[0].kind
  assert.equal(kind("python3 - <<'E'\ntest(\"git add . && git commit -m 'x'\")\nE\nls"), 'shell')
  assert.equal(kind('grep -rn "git commit" src'), 'shell')
  assert.equal(kind('git log --oneline -3 && git show commit'), 'shell')
})
