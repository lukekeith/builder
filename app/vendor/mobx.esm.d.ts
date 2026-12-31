// What the code here uses of MobX, for the type check (dev/tsconfig.app.json). The library is mobx.esm.js, as published.
type Fn = (...args: any[]) => any
type Off = () => void
export const observable: { <T>(value: T, overrides?: object, options?: object): T; ref: any; shallow: any; map: Fn; box: Fn; [more: string]: any }
export const computed: any
export const action: any
export function autorun(run: Fn, options?: object): Off
export function reaction<T>(of: () => T, then: (now: T, was: T) => void, options?: object): Off
export function when(of: () => any, then?: Fn, options?: object): any
export function runInAction<T>(run: () => T): T
export function makeObservable<T>(target: T, annotations?: object, options?: object): T
export function makeAutoObservable<T>(target: T, overrides?: object, options?: object): T
export function untracked<T>(run: () => T): T
export function toJS<T>(value: T): T
export function configure(options: object): void
export function onBecomeObserved(target: any, ...rest: any[]): Off
export function onBecomeUnobserved(target: any, ...rest: any[]): Off
export function createAtom(name: string, seen?: Fn, unseen?: Fn): { reportObserved(): boolean; reportChanged(): void }
export namespace comparer { const structural: Fn; const shallow: Fn; const identity: Fn }
declare const _default: any
export {}
