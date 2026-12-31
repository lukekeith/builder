// The clock every panel of a page reads: what moment it is there. A view on its own keeps its own time; put several
// together
// and they have to agree, so whoever holds them sets this, and every view reads it instead of its own.
//
//   setTime(ms, pace)   start it at this moment (epoch ms), running at `pace` × the wall clock · shared: has it been?
//   now()               the moment it is on it
//   live() the live edge: "now" for the page. It starts where setTime put the clock and moves on in
//                       real time
//                       whatever is done to the clock, which can sit on it or behind it, never past it
//   seek(ms) · pause() · play() · setPace(n) · goLive()   what a player does to it; live: now, at a second a second
//
// Its settings (anchor, setAt, pace, playing) are observed. now() and live() are read every frame and are not: time
// passing is
// not a change of state.
import * as mobx from '../../vendor/mobx.esm.js'

export class Clock {
  anchor = null // the moment it was last set to; null while there is no shared clock
  setAt = 0 // the wall-clock moment it was set
  pace = 1
  playing = true
  #live = null
  #liveAt = 0 // the live edge when it was set, and the wall-clock moment that was
  constructor() {
    mobx.makeAutoObservable(this, { now: false, live: false })
  }
  get shared() {
    return this.anchor != null
  }
  now() {
    return this.anchor == null
      ? Date.now()
      : Math.min(this.live(), this.anchor + (this.playing ? (Date.now() - this.setAt) * this.pace : 0))
  }
  live() {
    return this.#live == null ? Date.now() : this.#live + (Date.now() - this.#liveAt)
  }
  setTime(ms, pace = this.pace) {
    this.anchor = this.#live = ms
    this.setAt = this.#liveAt = Date.now()
    this.pace = pace
    this.playing = true
  }
  /** go to a moment, playing or paused as it was */
  seek(ms) {
    this.anchor = Math.min(ms, this.live())
    this.setAt = Date.now()
  }
  setPace(pace) {
    this.anchor = this.now()
    this.setAt = Date.now()
    this.pace = pace
  }
  pause() {
    this.anchor = this.now()
    this.playing = false
  }
  play() {
    this.setAt = Date.now()
    this.playing = true
  }
  goLive() {
    this.setPace(1)
    this.seek(Infinity)
    this.play()
  }
}
