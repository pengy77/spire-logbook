// A run row's act bar, pointed at: the act's name over its HP line and map icons, drawn as the run
// page draws them (run-lines.js actPanel), so a bar in a list of runs opens onto the same picture
// as the act on the run's own page. The list knows only the index, so the run's own file is read
// (run-files.js, kept for the whole app); pointing at the bars starts the read, so the line is
// usually there when the glance opens. Until it is, the glance holds the act's scene at the same
// size, so it never moves. An act the run never reached says so, as on the run page.
import { cssUrl, src } from './art.js';
import { actsOf, hpScale } from './run-acts.js';
import { readRun } from './run-files.js';
import { PANEL_H, actPanel } from './run-lines.js';
import { h } from './ui.js';
import { floorTitle, namer } from './view-shared.js';

// The act's scene with nothing drawn on it yet, as tall as the drawing and its icons; or, for an
// act never reached, a dim panel that says so (no floors, so no icons).
function emptyLine(id, label = null) {
  return h('div.act-line', null,
    h(`div.act-panel${label ? '.is-empty' : ''}`, { style: `height:${PANEL_H}px;${id && !label ? `--scene:${cssUrl(src.scene(id))}` : ''}` },
      label ? h('span.label', null, label) : null),
    label ? null : h('div.act-floors'));
}

function drawnLine(run, i, names) {
  const act = actsOf(run)[i];
  if (!act) return emptyLine(run.acts?.[i]);
  const death = run.win ? null : run.floors.at(-1)?.n ?? null;
  return actPanel(act, {
    scale: hpScale(run),
    death: act.floors.some((f) => f.n === death) ? death : null,
    ended: run.abandoned ? 'Abandoned' : 'Died',
    floorName: (f) => floorTitle(f, names),
  });
}

// For a list of runs (runRow's glances): warm(run) starts reading the run's file, and
// glance(run, i) is act i's glance, for withTip. run: the run's line in the index.
export function actGlances(store) {
  const names = namer(store.catalog);
  return {
    warm: (run) => { if (!store.runs.has(run.id)) readRun(store, run.id).catch(() => {}); },
    glance: (run, i) => {
      const id = run.acts?.[i];
      const reached = i <= run.lastAct;
      const full = store.runs.get(run.id);
      const body = h('div.act-glance-line', null, !reached ? emptyLine(id, 'Not reached') : full ? drawnLine(full, i, names) : emptyLine(id));
      if (reached && !full) {
        readRun(store, run.id).then((r) => body.replaceChildren(drawnLine(r, i, names)), (err) => console.error(err));
      }
      return h(`div.act-glance${reached ? '' : '.is-unreached'}`, null,
        h('div.run-act-head', null, h('b.act-title', null, `Act ${i + 1}`), id ? h('span.act-sub', null, names.act(id)) : null),
        body);
    },
  };
}
