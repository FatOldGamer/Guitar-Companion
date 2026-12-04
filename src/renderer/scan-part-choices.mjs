function sourcePageLabel(pages) {
  if (!pages?.length) return '';
  const ranges = [];
  for (const page of pages) {
    const previous = ranges.at(-1);
    if (previous?.end === page - 1) previous.end = page;
    else ranges.push({ start: page, end: page });
  }
  const label = ranges.map(({ start, end }) => (start === end ? String(start) : `${start}–${end}`)).join(', ');
  return pages.length === 1 ? `p. ${label}` : `pp. ${label}`;
}

export function scanPartChoices({ scores, issues }, { mode, scanApproval, playablePart }) {
  const candidates = scores
    .flatMap(({ score, number }) =>
      score.parts.filter(playablePart).map((part, index) => {
        const sourcePages = part.recognition?.sourcePages ?? score.recognition?.sourcePages ?? [];
        const pages = sourcePageLabel(sourcePages);
        const count = (part.measures ?? score.measures).length;
        return {
          score,
          partId: part.id,
          order: [sourcePages[0] ?? Infinity, number, index],
          item: {
            ...part,
            name: /^(?:voice|stem|part|partij)(?:\s*\d+)?$/i.test(part.name.trim())
              ? `Partij uit deel ${number}`
              : part.name,
            kind: 'part',
            sourceName: [`Deel ${number}`, pages, `${count} ${count === 1 ? 'maat' : 'maten'}`]
              .filter(Boolean)
              .join(' · '),
          },
        };
      }),
    )
    .sort(
      (left, right) =>
        left.order[0] - right.order[0] || left.order[1] - right.order[1] || left.order[2] - right.order[2],
    );
  return {
    scan: { candidates, mode },
    scanApproval,
    choices: candidates.map(({ item }) => item),
    issues,
    title: candidates[0]?.score.origin?.filename?.replace(/\.[^.]+$/, '') ?? scores[0].score.title,
  };
}
