import { isStaff } from '@/data/types';

describe('isStaff', () => {
  it('is true for tutors and admins only', () => {
    expect(isStaff('tutor')).toBe(true);
    expect(isStaff('admin')).toBe(true);
    expect(isStaff('ersti')).toBe(false);
    expect(isStaff(undefined)).toBe(false);
  });
});
