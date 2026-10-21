/** A year (class) a school teaches, e.g. KG 1 or Year 5. */
export interface SchoolYearLike {
  name: string;
  stageLevel?: string | null;
}

/** School order for years: KG and other early years first, then Year 1 upwards, then anything else. */
export function orderSchoolYears<T extends SchoolYearLike>(years: T[]): T[] {
  const rank = (y: T): [number, number] => {
    const text = `${y.stageLevel ?? ''} ${y.name}`.toLowerCase();
    if (/\b(kg|kindergarten|nursery|reception|baby|middle|top class|early years)\b/.test(text)) {
      const n = text.match(/\d+/);
      return [0, n ? Number(n[0]) : 0];
    }
    const year = text.match(/(?:year|stage|grade|primary|p\.?)\s*(\d{1,2})/);
    return year ? [1, Number(year[1])] : [2, 0];
  };
  return [...years].sort((a, b) => {
    const [ga, na] = rank(a);
    const [gb, nb] = rank(b);
    return ga - gb || na - nb || a.name.localeCompare(b.name);
  });
}
