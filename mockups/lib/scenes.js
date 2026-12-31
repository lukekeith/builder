// Every view there is (scenes/<id>/view.js), each with whether it can be given to a panel: `approved`. One a panel already
// has stays there, and keeps its settings.
import { VIEWS } from '../scenes/index.js'
import { approved } from '../scenes/approved.js'

export const SCENES = Object.values(VIEWS).map((v) => ({ ...v, approved: approved.includes(v.id) }))
