/** Shading bins for the predicted checkup gap, shared by the map and its legend. */
export const GAP_BINS = [
  {
    label: "Below 0 pp",
    test: (g: number) => g < 0,
    className: "fill-primary/15",
  },
  {
    label: "0 to 1 pp",
    test: (g: number) => g >= 0 && g < 1,
    className: "fill-primary/40",
  },
  {
    label: "1 to 2 pp",
    test: (g: number) => g >= 1 && g < 2,
    className: "fill-primary/65",
  },
  {
    label: "2 pp or more",
    test: (g: number) => g >= 2,
    className: "fill-primary/90",
  },
];

export const gapClass = (gap: number | null) =>
  gap === null
    ? "fill-muted"
    : GAP_BINS.find((bin) => bin.test(gap))!.className;
