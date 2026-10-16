/**
 * Built-in worksheet pictures: simple black line drawings that print cleanly
 * and can be coloured in. The system repeats a picture an exact number of
 * times, so a counting task always shows the right count.
 */
export const WORKSHEET_PICTURES = ['apple', 'star', 'ball', 'fish', 'flower', 'heart', 'sun', 'tree', 'cup', 'book'] as const;
export type WorksheetPicture = typeof WORKSHEET_PICTURES[number];

const LINE = 'fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
const SHAPES: Record<WorksheetPicture, string> = {
  apple: `<path ${LINE} d="M32 20c-8-6-22-2-22 14 0 12 9 24 16 24 3 0 4-2 6-2s3 2 6 2c7 0 16-12 16-24 0-16-14-20-22-14z"/><path ${LINE} d="M32 20c0-6 2-10 6-13"/><path ${LINE} d="M38 12c5-4 10-3 12 0-4 4-9 4-12 0z"/>`,
  star: `<path ${LINE} d="M32 6l8 17 18 2-13 13 3 19-16-9-16 9 3-19L6 25l18-2z"/>`,
  ball: `<circle ${LINE} cx="32" cy="32" r="24"/><path ${LINE} d="M8 32h48M32 8c-12 8-12 40 0 48M32 8c12 8 12 40 0 48"/>`,
  fish: `<path ${LINE} d="M6 32c10-16 30-18 40-6l12-10v32L46 38C36 50 16 48 6 32z"/><circle cx="18" cy="29" r="2.5" fill="#111"/>`,
  flower: `<circle ${LINE} cx="32" cy="24" r="6"/><circle ${LINE} cx="32" cy="11" r="6"/><circle ${LINE} cx="44" cy="20" r="6"/><circle ${LINE} cx="40" cy="34" r="6"/><circle ${LINE} cx="24" cy="34" r="6"/><circle ${LINE} cx="20" cy="20" r="6"/><path ${LINE} d="M32 40v20M32 52c6-8 12-8 16-6-4 6-10 8-16 6z"/>`,
  heart: `<path ${LINE} d="M32 54C12 40 8 28 14 19c5-7 14-6 18 2 4-8 13-9 18-2 6 9 2 21-18 35z"/>`,
  sun: `<circle ${LINE} cx="32" cy="32" r="12"/><path ${LINE} d="M32 6v8M32 50v8M6 32h8M50 32h8M14 14l6 6M44 44l6 6M50 14l-6 6M20 44l-6 6"/>`,
  tree: `<path ${LINE} d="M32 6c-12 0-20 9-20 19s8 17 20 17 20-7 20-17S44 6 32 6z"/><path ${LINE} d="M28 42v16h8V42"/>`,
  cup: `<path ${LINE} d="M12 16h32v22a12 12 0 0 1-12 12h-8a12 12 0 0 1-12-12z"/><path ${LINE} d="M44 22h5a7 7 0 0 1 0 14h-5M10 58h36"/>`,
  book: `<path ${LINE} d="M8 14c8-4 16-4 24 2 8-6 16-6 24-2v36c-8-4-16-4-24 2-8-6-16-6-24-2z"/><path ${LINE} d="M32 16v36"/>`,
};

/** One picture as inline SVG. Markup comes only from this file, never from user or AI text. */
export function worksheetPictureSvg(name: WorksheetPicture, sizePx: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${sizePx}" height="${sizePx}" role="img" aria-label="${name}">${SHAPES[name]}</svg>`;
}
