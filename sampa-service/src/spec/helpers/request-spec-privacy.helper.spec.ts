import type { RequestSpecContent } from '../entities/request-spec-content.entity';
import {
  filterPublicRequestSpecContents,
  hasApplicantRole,
} from './request-spec-privacy.helper';

describe('request spec privacy', () => {
  it.each(['applicant', 'applicant manager'])(
    'restricts %s even when an internal role is also assigned',
    (name) => {
      expect(hasApplicantRole([{ name }])).toBe(true);
      expect(hasApplicantRole([{ name: 'ciso' }, { name }])).toBe(true);
    },
  );

  it('does not restrict other roles by name', () => {
    expect(
      hasApplicantRole([{ name: 'ciso' }, { name: 'ava auditor' }]),
    ).toBe(false);
  });

  it('returns only explicitly public values, excluding missing items', () => {
    const contents = [
      { id: 'public', requestSpecItem: { isPrivate: false } },
      { id: 'private', requestSpecItem: { isPrivate: true } },
      { id: 'unknown', requestSpecItem: {} },
      { id: 'missing' },
    ] as RequestSpecContent[];

    expect(
      filterPublicRequestSpecContents(contents).map(({ id }) => id),
    ).toEqual(['public']);
    expect(filterPublicRequestSpecContents(undefined)).toEqual([]);
    expect(contents).toHaveLength(4);
  });
});
