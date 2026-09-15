import { extractDeputies, toApplicantOrg } from './idp-employee-org.helper';

describe('extractDeputies', () => {
  it('returns unique deputies from employees and skips those without a department', () => {
    expect(
      extractDeputies([
        {
          DepartmentId: 'd-it',
          DepartmentName: 'IT Deputy',
          ADUserName: 'iranet\\ali',
        },
        {
          DepartmentId: 'd-it',
          DepartmentName: 'IT Deputy',
          ADUserName: 'iranet\\sara',
        },
        {
          DepartmentId: 'd-hr',
          DepartmentName: 'HR Deputy',
          ADUserName: 'iranet\\nima',
        },
        {
          ADUserName: 'iranet\\no-dept',
        },
      ]),
    ).toEqual([
      { deputyId: 'd-it', deputyName: 'IT Deputy' },
      { deputyId: 'd-hr', deputyName: 'HR Deputy' },
    ]);
  });
});

describe('toApplicantOrg', () => {
  it('maps department as deputy and keeps management and group', () => {
    expect(
      toApplicantOrg({
        DepartmentId: 'd-it',
        DepartmentName: 'IT Deputy',
        ManagementId: 'mg-infra',
        ManagementName: 'Infra',
        GroupId: 'g-net',
        GroupName: 'Network',
      }),
    ).toEqual({
      deputyId: 'd-it',
      deputyName: 'IT Deputy',
      managementId: 'mg-infra',
      managementName: 'Infra',
      groupId: 'g-net',
      groupName: 'Network',
    });
  });
});
