import { addDays, clock, describeDay, weekOf, weekStreak } from '@/domain/dates';

describe('dates', () => {
  it('starts weeks on Monday and crosses months and years', () => {
    expect(weekOf('2026-03-01')[0]).toBe('2026-02-23'); // a Sunday
    expect(weekOf('2026-03-02')[0]).toBe('2026-03-02');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('counts weeks in a row without punishing the current week', () => {
    const goal2 = ['2026-02-16', '2026-02-18', '2026-02-23', '2026-02-25'];
    expect(weekStreak(goal2, '2026-03-02', 2)).toBe(2);
    expect(weekStreak([...goal2, '2026-03-02', '2026-03-03'], '2026-03-03', 2)).toBe(3);
    expect(weekStreak(['2026-02-16', '2026-02-18'], '2026-03-02', 2)).toBe(0);
  });
  it('writes days and times in plain words', () => {
    expect([describeDay('2026-03-04', '2026-03-04'), describeDay('2026-03-03', '2026-03-04'), describeDay('2026-03-01', '2026-03-04')]).toEqual(['today', 'yesterday', '3 days ago']);
    expect([clock(65), clock(3725), clock(0)]).toEqual(['1:05', '1:02:05', '0:00']);
  });
});
