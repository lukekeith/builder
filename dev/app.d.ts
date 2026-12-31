// The pages are plain JavaScript that finds its elements by selector, which TypeScript can only call an Element: here
// what is found, and what an event came from, may be asked for anything an element can have. Everything else is checked.
interface ParentNode {
  querySelector(selectors: string): any
  querySelectorAll(selectors: string): NodeListOf<any>
}
interface Element {
  closest(selectors: string): any
}
interface EventTarget {
  [more: string]: any
}
interface Window {
  BUILDER?: any
}
interface Document {
  builderSheets?: any
}
