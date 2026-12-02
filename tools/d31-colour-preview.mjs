import postcss from 'postcss';

function endOfFunction(value, start) {
  let depth = 1;
  for (let index = start; index < value.length; index++) {
    if (value[index] === '(') depth++;
    if (value[index] === ')') depth--;
    if (depth === 0) return index + 1;
  }
  return start;
}

export function replaceColourTokens(value, pairs) {
  const replacements = new Map(pairs);
  const edits = [];
  for (const match of value.matchAll(/var\(\s*(--[\w-]+)/g)) {
    const target = replacements.get(match[1]);
    if (!target || edits.some(({ end }) => end > match.index)) continue;
    const end = endOfFunction(value, match.index + match[0].length);
    if (end > match.index) edits.push({ start: match.index, end, target });
  }
  for (const [token, target] of replacements) {
    if (token.startsWith('--')) continue;
    for (const match of value.matchAll(new RegExp(`(?<![\\w#-])${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'g'))) {
      if (!edits.some(({ start, end }) => match.index >= start && match.index < end))
        edits.push({ start: match.index, end: match.index + token.length, target });
    }
  }
  return edits.sort((a, b) => b.start - a.start).reduce((css, { start, end, target }) =>
    css.slice(0, start) + target + css.slice(end), value);
}

function themedSelector(selector, theme) {
  const root = `:root[data-interface-theme="${theme}"]`;
  return postcss.list.comma(selector).map((branch) => branch.startsWith(':root') ? branch.replace(':root', root) :
    branch.startsWith('[data-interface-theme') ? `${root}${branch}` : `${root} ${branch}`).join(', ');
}

export function previewOperations(model, select = () => true) {
  const rows = model.applications.filter((row) => row.selector && row.colour !== row.to && select(row)
    && !row.at.some((entry) => /@media[^\n]*\bprint\b|@keyframes/.test(entry)) && !row.selector.includes('@'));
  const declarations = Map.groupBy(rows, (row) => [row.file, row.line, row.column, row.property, row.theme].join(':'));
  return [...declarations.values()].map((group) => {
    const row = group[0];
    const value = replaceColourTokens(row.value, group.map(({ token, to }) => [token, to]));
    const shadowShape = row.property === 'box-shadow' && group.every(({ role }) => role === row.role) && model.shadow.levels[row.role];
    const after = shadowShape ? `${shadowShape} ${row.to}` : value;
    return { file: row.file, line: row.line, column: row.column, property: row.property, theme: row.theme,
      sourceSelector: row.selector, selector: themedSelector(row.selector, row.theme), value: row.value, after,
      at: row.at.filter((entry) => !entry.startsWith('@layer') && entry !== '@media screen'),
      approvals: group.map(({ id, owner, role, delta }) => ({ id, owner, role, delta })) };
  }).filter(({ value, after }) => value !== after);
}

export function previewCss(operations, purpose) {
  const output = operations.map((row) => {
    const selector = row.selector;
    const rule = `${selector} { ${row.property}: ${row.after} !important; }`;
    return row.at.reduceRight((css, wrapper) => `${wrapper} {\n  ${css}\n}`, rule);
  });
  return `/* D31 · ${purpose}. Alleen laden in een geïsoleerde proef. */\n@media screen {\n${output.join('\n')}\n}\n`;
}
