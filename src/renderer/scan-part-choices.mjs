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
  const candidates = scores.flatMap(({ score, number }) =>
    score.parts.filter(playablePart).map((part) => {
      const pages = sourcePageLabel(part.recognition?.sourcePages ?? score.recognition?.sourcePages);
      const count = (part.measures ?? score.measures).length;
      return {
        score,
        partId: part.id,
        item: {
          ...part,
          kind: 'part',
          sourceName: [`Deel ${number}`, pages, `${count} ${count === 1 ? 'maat' : 'maten'}`]
            .filter(Boolean)
            .join(' · '),
        },
      };
    }),
  );
  return {
    scan: { candidates, mode },
    scanApproval,
    choices: candidates.map(({ item }) => item),
    issues,
    title: scores[0].score.title,
  };
}
