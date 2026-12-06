import { dayStatus, unavailableMembersByDay } from './group-availability';

describe('unavailableMembersByDay', () => {
  it('groups unavailable members by day', () => {
    const byDay = unavailableMembersByDay(
      [
        { userId: 'a', dateStr: '2026-12-08' },
        { userId: 'b', dateStr: '2026-12-08' },
        { userId: 'a', dateStr: '2026-12-09' },
      ],
      ['a', 'b'],
    );
    expect(byDay.get('2026-12-08')).toEqual(['a', 'b']);
    expect(byDay.get('2026-12-09')).toEqual(['a']);
    expect(byDay.has('2026-12-10')).toBe(false);
  });

  it('ignores people who are no longer members', () => {
    const byDay = unavailableMembersByDay(
      [
        { userId: 'a', dateStr: '2026-12-08' },
        { userId: 'removed', dateStr: '2026-12-08' },
        { userId: 'removed', dateStr: '2026-12-09' },
      ],
      ['a'],
    );
    expect(byDay.get('2026-12-08')).toEqual(['a']);
    expect(byDay.has('2026-12-09')).toBe(false);
  });

  it('counts a member once per day', () => {
    const byDay = unavailableMembersByDay(
      [
        { userId: 'a', dateStr: '2026-12-08' },
        { userId: 'a', dateStr: '2026-12-08' },
      ],
      ['a'],
    );
    expect(byDay.get('2026-12-08')).toEqual(['a']);
  });
});

describe('dayStatus', () => {
  it('is free when nobody is unavailable', () => {
    expect(dayStatus(0, 2)).toBe('free');
  });

  it('is partial below the threshold', () => {
    expect(dayStatus(1, 2)).toBe('partial');
  });

  it('is blocked once the threshold is reached', () => {
    expect(dayStatus(2, 2)).toBe('blocked');
    expect(dayStatus(3, 2)).toBe('blocked');
  });
});
