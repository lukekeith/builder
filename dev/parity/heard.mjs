// What the sockets of two sides said, compared topic by topic: the order within a topic counts, how topics are mixed
// does not, for each is worked out in its own time.
const byTopic = (messages) => Map.groupBy(messages, (m) => m.topic ?? 'hello')

/** the topics two lists of socket messages differ in: one missing, added, changed or out of order */
export function heardAlike(a, b) {
  const was = byTopic(a),
    is = byTopic(b)
  const topics = [...new Set([...was.keys(), ...is.keys()])]
  return topics.filter((t) => JSON.stringify(was.get(t)) !== JSON.stringify(is.get(t)))
}
