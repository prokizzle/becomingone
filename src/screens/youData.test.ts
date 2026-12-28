import { STATS, WEEKDAY_LABELS, buildCalendar } from './youData';

describe('STATS', () => {
  it('has 3 stats', () => { expect(STATS).toHaveLength(3); });
  it('all have non-empty values and labels', () => {
    for (const s of STATS) {
      expect(s.value.length).toBeGreaterThan(0);
      expect(s.label.length).toBeGreaterThan(0);
      expect(s.icon.length).toBeGreaterThan(0);
    }
  });
});

describe('WEEKDAY_LABELS', () => {
  it('has 7 labels', () => { expect(WEEKDAY_LABELS).toHaveLength(7); });
  it('starts with M and ends with S', () => {
    expect(WEEKDAY_LABELS[0]).toBe('M');
    expect(WEEKDAY_LABELS[6]).toBe('S');
  });
});

describe('buildCalendar', () => {
  it('returns 5 weeks of 7 days', () => {
    const cal = buildCalendar();
    expect(cal).toHaveLength(5);
    for (const w of cal) expect(w).toHaveLength(7);
  });
  it('exactly one cell is today', () => {
    expect(buildCalendar().flat().filter(c => c.today)).toHaveLength(1);
  });
});
