// The KPIs of tasks (index.mjs says what a definition is).
import { ones, ratio } from './math.mjs'

export const TASKS = [
  // plan tasks built, each counted once, when it was last worked on
  {
    id: 'tasks-done',
    reads: ['tasks'],
    make: ({ tasks }) => ({ sum: true, at: tasks.all, since: tasks.since }),
  },
  // of those, the share no fix was sent out for
  {
    id: 'first-pass',
    reads: ['tasks'],
    make: ({ tasks }) => ({ at: ratio(tasks.clean, tasks.all, 100), since: tasks.since }),
  },
  // fix-rounds: fixes sent out for a task, for each task built
  {
    id: 'fix-rounds',
    reads: ['fixes', 'tasks'],
    make: ({ fixes, tasks }) => ({ at: ratio(ones(fixes), tasks.all), since: tasks.since }),
  },
  // tasks built, for each active hour
  {
    id: 'tasks-per-hour',
    reads: ['tasks', 'work'],
    make: ({ tasks, work }) => ({ at: ratio(tasks.all, work.busy), since: work.seen }),
  },
  // of the tasks the fleet built, the share with no stop for a person on the way to them
  {
    id: 'autonomy',
    reads: ['made', 'from'],
    make: ({ made, from }) => ({
      at: ratio(ones(made.filter((m) => !m.held)), ones(made), 100),
      since: from(made[0]?.t ?? null),
    }),
  },
]
