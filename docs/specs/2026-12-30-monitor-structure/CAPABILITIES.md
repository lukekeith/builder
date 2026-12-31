# What must survive

Everything a person can do today that a rebuild could lose without a picture showing it. The Check column is filled in as
the script grows: `script`, `test` or `walk`.

| # | Where | What | Check |
|---|---|---|---|
| C1 | dashboard bar | double-click renames; Enter or leaving the field saves; Esc cancels; 80 characters at most | script |
| C2 | dashboard bar | tabs are dragged into order, and a drag can be cancelled | script; cancelling a drag: walk |
| C3 | dashboard bar | delete asks first; the last dashboard cannot be deleted | script |
| C4 | dashboard bar | the tab list refreshes when the window gets focus | script |
| C5 | dashboard bar | the live, checking and connecting label; the problems list; the page for a monitor that does not answer | script; the problems list: walk |
| C6 | configure mode | covers over panels; delete with confirm; Esc or a press on a cover leaves; it survives a reload | script |
| C7 | saving | changes are saved after 400 ms, and what is left is sent on leaving the page | script |
| C8 | saving | an edit in another tab, a conflict or a deleted panel reloads the page | script; a deleted panel: walk |
| C9 | panel settings | search and ranking by fit; All views; dragged, and centred by a double-click; Enter applies, Esc closes | script |
| C10 | panel settings | width and height as px or %, with the error text; pinned to a project or to all; Live; title bar position | script; pinned to a project: walk |
| C11 | panel settings | a double-click opens them on a panel with no title bar | script |
| C12 | presets | arrow keys; the three-dot menu by keyboard; rename, duplicate, delete, Save as new, This panel | script |
| C13 | lines | dragging snaps at 8 px; Alt moves freely; tying and untying | script |
| C14 | designer | seven layouts and Custom; lines drawn, moved, slid and shortened; Alt moves one stretch | script; sliding and shortening a line: walk |
| C15 | designer | Delete and Backspace; undo; each level of Esc; typed sizes; Cancel; Hide, and the toolbar's kept place | script; Hide and the kept place of the toolbar: walk |
| C16 | designer | a draft is abandoned or kept; the change from one layout to the next is animated | script; the animation: walk |
| C17 | work list | a click picks, with ⌘ several; arrows, Enter and Esc in search; filters kept; repeated `?run=` | script |
| C18 | timelines | click, drag, pull past the end, zoom, window drag, stretch, reset, the handle's cursor; play, pause, skip, speeds, steps | script; stretching a window: walk |
| C19 | title bars | choices are kept by panel; a narrow bar folds into its menu; top, bottom and none | script; pictures at small sizes |
| C20 | KPIs | add, move, edit, cancel, target, polarity, two colors, layouts; Open waits opened and ignored | script; targets, polarity and colors: pictures; Open waits: test and walk |
| C21 | catalog | list width by mouse and arrows; list or cards; filter; ↑ and ↓ change view | script |
| C22 | catalog | sample or this machine; three modes; sizes; fps; options folded; docs and Copy; Configure moved and resized | script; Copy, and Configure resized: walk |
| C23 | catalog | every form of the address; what the browser keeps; thumbnails hold still after 3 s | script |
| C24 | catalog | approve and unapprove, with where a view is in use | script |
| C25 | single views | the full-page, embedded and widget forms; ← and → between views; choices written to the address | script |
| C26 | records | a run starts, progresses and lands; a new fleet takes the dashboard to it; an hour and midnight pass | script |
| C27 | offline | the socket reconnects with growing waits, falls back to asking, and starts over after a long absence | script; a long absence: test |
| C28 | development | a saved view reloads only itself, Run included with its two children; a shared file reloads the page | script |
| C29 | grid page | lines dragged and kept in the browser | script |
