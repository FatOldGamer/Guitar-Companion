const inset = 8;

export function chordSystemZoomLimit(view, line) {
  if (!line || view.hidden || !line.querySelector('.engraving.staff') || !line.querySelector('.engraving.tab')) {
    return Infinity;
  }
  const paperScale = Number(line.closest('.paper')?.style.zoom || 1);
  const naturalHeight = line.getBoundingClientRect().height / paperScale;
  return naturalHeight ? (view.clientHeight - 2 * inset) / naturalHeight : Infinity;
}

export function createChordScoreFocus() {
  let previous;

  return (view, line) => {
    if (!view || view.hidden || !line) {
      previous = undefined;
      return;
    }
    const { innerHeight: height, innerWidth: width } = view.ownerDocument.defaultView;
    if (previous?.line === line && previous.view === view && previous.height === height && previous.width === width)
      return;
    previous = { line, view, height, width };
    const row = line.getBoundingClientRect();
    const visible = view.getBoundingClientRect();
    if (row.top < visible.top || row.bottom > visible.bottom) view.scrollTop += row.top - visible.top - inset;
  };
}
