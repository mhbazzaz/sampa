import type { Role } from 'src/role/entities/role.entity';
import type { RequestSpecContent } from '../entities/request-spec-content.entity';

// Applicant roles must never receive private specs, even if another role
// grants internal or operational spec access.
export function hasApplicantRole(roles: readonly Pick<Role, 'name'>[]): boolean {
  return roles.some(
    (role) => role.name === 'applicant' || role.name === 'applicant manager',
  );
}

export function filterPublicRequestSpecContents(
  contents: RequestSpecContent[] | undefined,
): RequestSpecContent[] {
  // Fail closed if the associated item is missing or its privacy is unknown.
  return (contents ?? []).filter(
    (content) => content.requestSpecItem?.isPrivate === false,
  );
}
