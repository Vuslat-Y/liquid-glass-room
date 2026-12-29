/* js/user-room.js 178-205 at 1f54c48. This excerpt expects its original room DOM and data. */

const UR_SHEET_SPLITS = [2, 8];

function urSheetHTML(rows) {

  const kind = rows.length >= 4 ? 'sheet-tall' : 'sheet';
  return '<div class="ur-sheet" data-glass="' + kind + '">' + rows.join('') + '</div>';
}

function urRowHTML(r) {
  const label = r.indexLabel || r;
  return '<button type="button" class="ur-row" data-act="' + r.act + '"'
    + (r.act === 'dead' ? ' data-dead="1"' : '')
    + '>'
    + '<span class="ur-row-txt">'
    + '<span class="ur-row-en">' + escapeHtml(label.en || '') + '</span>'
    + '<span class="ur-row-cn"><b>' + escapeHtml(label.cn) + '</b><i>' + escapeHtml(label.note || '') + '</i></span>'
    + '</span><span class="ur-row-go" aria-hidden="true">›</span></button>';
}

function urBuildRows() {
  const box = urEl('urRows');
  if (!box) return;
  const rows = UR_ROWS.map(urRowHTML);
  const cuts = [0].concat(UR_SHEET_SPLITS, rows.length);
  let html = '';
  for (let i = 0; i < cuts.length - 1; i++) html += urSheetHTML(rows.slice(cuts[i], cuts[i + 1]));
  box.innerHTML = html;
}
