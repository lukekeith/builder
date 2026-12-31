// The looks of what floats over the page while a panel's KPIs are edited: put in the page the panel is on, once.
export const CSS = `
.ke { position: fixed; z-index: 9000; box-sizing: border-box; width: 268px; padding: 10px 12px 12px; border: 1px solid #454d5c; border-radius: 8px; background: #11151c; color: #e8ecf2; font: 12px/1.4 system-ui, sans-serif; display: flex; flex-direction: column; gap: 9px; }
.ke h4 { margin: 0; font-size: 13px; font-weight: 600; } .ke p { margin: 2px 0 0; color: #8d97a8; }
.ke h5 { margin: 0 0 4px; font-size: 10px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #6d778a; }
.ke-choice { font: inherit; color: #c3cad6; background: none; border: 1px solid rgba(255, 255, 255, .14); border-radius: 6px; padding: 4px 9px; cursor: pointer; white-space: nowrap; }
.ke-choice:hover { color: #fff; border-color: rgba(255, 255, 255, .3); background: rgba(255, 255, 255, .06); }
.ke-choice.on { color: #fff; background: rgba(255, 255, 255, .12); border-color: rgba(255, 255, 255, .34); }
.ke label { display: flex; align-items: center; gap: 6px; padding: 2px 0; cursor: pointer; color: #c3cad6; } .ke label:hover { color: #fff; }
/* what is big in the card is its text: the parts set in it follow */
.ke.card .button, .ke.card .tabs-row button { font-size: 13px; }
/* the colours: a column a family, a row a step */
.ke .pal { grid-column: 1 / -1; display: grid; grid-template-columns: 40px repeat(18, minmax(0, 1fr)); gap: 2px; align-items: center; } .ke .pal small { color: #8d97a8; font-size: 10px; line-height: 1; font-variant-numeric: tabular-nums; }
.ke .pal button { cursor: pointer; height: 15px; padding: 0; border: 0; border-radius: 3px; background: var(--c); } .ke .pal > :nth-child(-n+19) { margin-bottom: 8px; } .ke .pal > button:nth-child(-n+19) { height: 20px; } .ke .pal button:hover { background: var(--c); outline: 1px solid #c3cad6; outline-offset: 1px; } .ke .pal button.on, .ke .pal button:focus-visible { outline: 2px solid #fff; outline-offset: 1px; z-index: 1; }
.ke .foot { display: flex; gap: 6px; padding-top: 9px; border-top: 1px solid rgba(255, 255, 255, .1); } .ke .foot i { flex: 1; }
/* editing one KPI: the page goes dark but for that tile, and a press on the dark is done */
.ke-dark { position: fixed; inset: 0; z-index: 8998; cursor: default; }
.ke-hole { position: fixed; z-index: 8999; pointer-events: none; box-sizing: border-box; border: 1px solid #c3cad6; box-shadow: 0 0 0 200vmax rgba(2, 3, 6, .72); }
.ke-ring { position: fixed; z-index: 8990; pointer-events: none; box-sizing: border-box; border: 2px solid #338ced; box-shadow: 0 0 0 200vmax rgba(2, 3, 6, .6); opacity: 0; transition: opacity .16s ease; }
.ke-ring.in { opacity: 1; }
.ke-off { position: fixed; inset: 0; z-index: 8989; }
.ke-add { position: fixed; z-index: 8995; transform: translateX(-50%); display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 14px; border: 0; border-radius: 0 0 8px 8px; background: #338ced; color: #fff; font: 600 12px/1 system-ui, sans-serif; white-space: nowrap; cursor: pointer; opacity: 0; transition: opacity .16s ease; }
.ke-add.up { border-radius: 8px 8px 0 0; } .ke-add.in { opacity: 1; } .ke-add:hover { background: #4b9cf2; }
.ke .grab { cursor: grab; margin: -10px -12px 0; padding: 10px 12px 0; user-select: none; } .ke.dragging, .ke.dragging .grab { cursor: grabbing; }
.ke .grab h4 { display: flex; align-items: center; gap: 7px; } .ke .grab h4 svg { color: #566074; flex: none; } .ke .grab:hover h4 svg { color: #c3cad6; }
.ke .foot .button { height: 28px; padding: 0 14px; } .ke .foot .ke-icons { display: flex; gap: 6px; } .ke .foot .ke-icons .button { display: grid; place-items: center; width: 30px; padding: 0; }
.ke.card { width: 720px; max-width: calc(100vw - 12px); padding: 14px 16px 16px; gap: 12px; font-size: 13px; } .ke.card .grab { margin: -14px -16px 0; padding: 14px 16px 0; } .ke.card .size, .ke.card .lay { gap: 8px; } .ke.card .size button { font-size: 11px; padding-bottom: 6px; } .ke.card .lay button { font-size: 12px; line-height: 15px; padding: 6px 6px 7px; }
.ke .tgt { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 4px 16px; align-items: start; } .ke .tgt h5 { grid-column: 1 / -1; }
.ke .tgt .tabs-row button { display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 4px 6px; } .ke .tgt .tabs-row small { color: #8d97a8; font-size: 11px; font-variant-numeric: tabular-nums; } .ke .tgt .tabs-row [aria-pressed=true] small { color: #c3cad6; }
.ke .tgt .own { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 8px; align-items: center; padding: 0; cursor: default; }
.ke .tgt .own input { box-sizing: border-box; width: 100%; height: 30px; padding: 0 8px; border: 1px solid #454d5c; border-radius: 6px; background: #0b0e14; color: #e8ecf2; font: inherit; font-variant-numeric: tabular-nums; outline: none; } .ke .tgt .own input:focus { border-color: #338ced; }
.ke .tgt .own input[aria-invalid=true] { border-color: #e5484d; } .ke .tgt .own span { grid-column: 2; color: #8d97a8; font-size: 11px; } .ke .tgt .own span.err { color: #f2767a; }
.ke .tabs-line { margin: 0 -16px; border-bottom-color: rgba(255, 255, 255, .1); }
.ke.card .cust { margin: 0 -4px; padding: 0 4px; max-height: min(760px, calc(100vh - 210px)); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #454d5c transparent; } .ke.card .cust .tabs-row button { height: 32px; } .ke.card .cust .tgt { gap: 8px 16px; } .ke.card .cust .tgt .tabs-row button { height: auto; padding: 6px 8px; } .ke.card .cust .tgt .own input { height: 34px; }
/* a setting: what it is and does on the left, its choices on the right */
.ke .row { display: grid; grid-template-columns: minmax(0, 200px) minmax(0, 1fr); gap: 6px 28px; align-items: start; padding: 14px 0; } .ke .row + .row { border-top: 1px solid rgba(255, 255, 255, .08); }
.ke .row .what h5 { margin: 0; font-size: 13px; line-height: 18px; letter-spacing: normal; text-transform: none; color: #e8ecf2; } .ke .row .what p { margin: 2px 0 0; font-size: 12px; line-height: 16px; } .ke .row .how { display: grid; gap: 12px; min-width: 0; }
.ke .charts { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; } .ke .charts button { display: grid; gap: 5px; padding: 5px 5px 6px; font-size: 12px; line-height: 15px; }
.ke .pc { display: block; height: 46px; overflow: hidden; border-radius: 3px; background: #06080c; } .ke .pc i { display: block; width: 18px; height: 1px; margin: 23px auto 0; background: #6d778a; }
@media (max-width: 560px) { .ke .row { grid-template-columns: minmax(0, 1fr); } }
.ke.card .tabs-line { margin-bottom: 4px; }
.ke .lay .pv { display: block; border-radius: 3px; background: #06080c; }
.ke .lay { display: grid; grid-template-columns: repeat(var(--cols, 1), minmax(0, 1fr)); align-content: start; gap: 8px; max-height: min(480px, 44vh); overflow-y: auto; overscroll-behavior: contain; margin-right: -8px; padding-right: 8px; scrollbar-width: thin; scrollbar-color: #454d5c transparent; }
.ke .lay button { flex: none; }
.ke .lay button { display: flex; flex-direction: column; align-items: stretch; gap: 3px; padding: 4px 4px 5px; color: #8d97a8; white-space: normal; text-align: center; font-size: 11px; line-height: 13px; }
.ke .lay button svg { display: block; width: 100%; height: auto; border-radius: 3px; background: #0b0e14; color: #c3cad6; }
.ke .lay button.on { color: #fff; border-color: #338ced; background: rgba(51, 140, 237, .14); box-shadow: inset 0 0 0 1px #338ced; } .ke .lay button.on svg { color: #fff; }
/* the layouts as one sheet: a line round it and between each, no gaps and no corners; the one chosen is ringed */
.ke.card .lay { gap: 1px; padding: 1px; margin-right: 0; }
.ke.card .lay button { padding: 0; border: 0; border-radius: 0; background: #06080c; box-shadow: 0 0 0 1px #454d5c; position: relative; }
.ke.card .lay button:hover { background: #0b0e14; z-index: 1; box-shadow: 0 0 0 1px #8d97a8; }
.ke.card .lay button.on { z-index: 2; box-shadow: 0 0 0 1px #338ced, inset 0 0 0 1px #338ced; background: #06080c; }
.ke.card .lay .pv { border-radius: 0; background: none; } .ke.card .lay button:not(.on) .pv { opacity: .75; } .ke.card .lay button:hover .pv { opacity: 1; }
.ke .size { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.ke .size button { display: flex; flex-direction: column; align-items: stretch; gap: 3px; padding: 0 0 4px; overflow: hidden; color: #6d778a; text-transform: uppercase; letter-spacing: .06em; font-size: 10px; font-weight: 600; text-align: center; }
.ke .size button svg { display: block; width: 100%; height: auto; background: #1a1f29; color: #c3cad6; }
.ke .size button.on { color: #fff; border-color: #338ced; box-shadow: inset 0 0 0 1px #338ced; } .ke .size button:not(.on) svg { opacity: .6; } .ke .size button:hover svg { opacity: 1; }
.ke { position: fixed; }
/* in and out: the dark comes up and the editor slides the last few pixels from the tile's side; out is the same, back */
.ke, .ke-hole { opacity: 0; transition: opacity .16s ease, transform .16s ease; }
.ke { transform: translate(var(--from-x, 0), var(--from-y, 0)); }
.ke.in, .ke-hole.in { opacity: 1; transform: none; }
@media (prefers-reduced-motion: reduce) { .ke, .ke-hole { transition: none; } }
.ke.pick { width: 320px; padding: 0; gap: 0; max-height: 360px; overflow: hidden; }
.ke.pick input { box-sizing: border-box; width: 100%; height: 34px; flex: none; padding: 0 12px; border: 0; border-bottom: 1px solid rgba(255, 255, 255, .1); outline: none; background: none; color: #e8ecf2; font: inherit; }
.ke.pick .opts { overflow: auto; scrollbar-width: thin; padding: 4px 0 6px; }
.ke.pick h5 { margin: 0; padding: 8px 12px 3px; }
.ke.pick .opt { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 10px; width: 100%; padding: 5px 12px; border: 0; border-radius: 0; text-align: left; white-space: normal; }
.ke .mo { display: inline-flex; align-items: center; gap: 4px; margin-left: 8px; padding: 1px 6px 1px 5px; border-radius: 3px; background: rgba(51, 140, 237, .18); color: #7db8f7; font: 600 10px/14px system-ui, sans-serif; font-style: normal; letter-spacing: .05em; text-transform: uppercase; vertical-align: 1px; }
.ke.pick.big { width: 720px; max-width: calc(100vw - 12px); max-height: min(680px, calc(100vh - 24px)); }
.ke.pick.big .grab { margin: 0; padding: 14px 16px 8px; } .ke.pick.big input { height: 38px; padding: 0 16px; font-size: 13px; border-top: 1px solid rgba(255, 255, 255, .1); }
.ke.pick.big .opts { padding: 4px 16px 16px; } .ke.pick.big h5 { padding: 12px 0 6px; }
.ke.pick.big .tags i { flex: none; width: 1px; align-self: stretch; margin: 2px 4px; background: rgba(255, 255, 255, .14); }
.ke.pick.big .opt .on { grid-column: 2; grid-row: 3; display: flex; flex-wrap: wrap; gap: 4px; padding-top: 6px; } .ke.pick.big .opt .on i { padding: 1px 7px; border-radius: 9px; background: rgba(255, 255, 255, .07); color: #8d97a8; font: 11px/16px system-ui, sans-serif; font-style: normal; }
.ke.pick.big .grp + .grp { margin-top: -1px; }
.ke.pick.big .tags { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 16px; border-bottom: 1px solid rgba(255, 255, 255, .1); flex: none; }
.ke.pick.big .tags button { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 12px; border-radius: 13px; color: #c3cad6; } .ke.pick.big .tags button .mo { margin: 0; padding: 0; background: none; }
.ke.pick.big .tags button.on { color: #0b0e14; background: #e8ecf2; border-color: #e8ecf2; } .ke.pick.big .tags button.on .mo { color: #0b0e14; }
.ke.pick.big .grp { display: flex; flex-direction: column; gap: 1px; padding: 1px; }
.ke.pick.big .opt { display: grid; grid-template-columns: 280px minmax(0, 1fr) auto; grid-template-rows: auto auto 1fr; gap: 2px 16px; align-items: start; padding: 0; background: #06080c; box-shadow: 0 0 0 1px #454d5c; position: relative; }
.ke.pick.big .opt:hover { z-index: 1; box-shadow: 0 0 0 1px #8d97a8; background: #0b0e14; }
.ke.pick.big .opt .pv { grid-column: 1; grid-row: 1 / 4; display: block; width: 280px; height: 128px; border-right: 1px solid #262b35; }
.ke.pick.big .opt b { grid-column: 2; grid-row: 1; padding-top: 16px; font-size: 14px; } .ke.pick.big .opt small { grid-column: 2; grid-row: 2; font-size: 12px; line-height: 17px; }
.ke.pick.big .opt em { grid-column: 3; grid-row: 1 / 4; align-self: center; padding-right: 16px; }
.ke.pick.big .opt .add { grid-column: 3; grid-row: 1 / 4; align-self: center; display: grid; place-items: center; width: 48px; height: 48px; margin-right: 16px; color: #fff; opacity: .5; transition: opacity .16s ease, transform .16s ease; }
.ke.pick.big .opt:not(.has) em { grid-column: 2; grid-row: 3; align-self: start; padding: 4px 0 0; }
.ke.pick.big .opt:hover .add { opacity: 1; transform: scale(1.12); } .ke.pick.big .opt { transition: background-color .16s ease, box-shadow .16s ease; } .ke.pick.big .opt .pv { transition: opacity .16s ease; }
@media (prefers-reduced-motion: reduce) { .ke.pick.big .opt, .ke.pick.big .opt .add, .ke.pick.big .opt .pv { transition: none; } .ke.pick.big .opt:hover .add { transform: none; } } .ke.pick.big .opt.has .pv { opacity: .45; }
.ke.pick .opt b { font-weight: 500; color: #e8ecf2; } .ke.pick .opt small { grid-column: 1; color: #8d97a8; font-size: 11px; }
.ke.pick .opt em { grid-row: 1 / 3; grid-column: 2; align-self: center; font-style: normal; color: #6d778a; font-size: 11px; }
.ke.pick .opt.has b { color: #8d97a8; } .ke.pick .none { padding: 16px; color: #6d778a; text-align: center; }
`
