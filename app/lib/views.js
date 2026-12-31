// Every view there is (views/<name>/view.js), each with whether it can be given to a panel: `approved`. One a panel
// already has stays there, and keeps its settings.
import { VIEWS } from '../views/index.js'
import { approved } from '../views/approved.js'

export const LISTED = Object.values(VIEWS).map((v) => ({ ...v, approved: approved.includes(v.name) }))
