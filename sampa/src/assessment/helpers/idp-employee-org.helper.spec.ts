import { extractDeputies, toApplicantOrg } from './idp-employee-org.helper';

describe('extractDeputies', () => {
  it('returns unique vice-president deputies and skips employees without one', () => {
    expect(
      extractDeputies([
        {
          VicePresidentId: 'd-it',
          VicePresidentName: 'IT Deputy',
          ManagementId: 'mg-infra',
          ManagementName: 'Infra',
          ADUserName: 'iranet\\ali',
        },
        {
          VicePresidentId: 'd-it',
          VicePresidentName: 'IT Deputy',
          ManagementId: 'mg-apps',
          ManagementName: 'Apps',
          ADUserName: 'iranet\\sara',
        },
        {
          VicePresidentId: 'd-hr',
          VicePresidentName: 'HR Deputy',
          ManagementId: 'mg-people',
          ManagementName: 'People',
          ADUserName: 'iranet\\nima',
        },
        {
          DepartmentId: 'mg-only',
          DepartmentName: 'Some Management',
          ADUserName: 'iranet\\no-deputy',
        },
      ]),
    ).toEqual([
      { deputyId: 'd-it', deputyName: 'IT Deputy' },
      { deputyId: 'd-hr', deputyName: 'HR Deputy' },
    ]);
  });

  it('returns only the deputy that matches a management or group filter', () => {
    expect(
      extractDeputies(
        [
          {
            VicePresidentId: 'd-it',
            VicePresidentName: 'IT Deputy',
            ManagementId: 'mg-infra',
            ManagementName: 'Infra',
            GroupId: 'g-net',
            GroupName: 'Network',
            ADUserName: 'iranet\\ali',
          },
          {
            VicePresidentId: 'd-hr',
            VicePresidentName: 'HR Deputy',
            ManagementId: 'mg-people',
            ManagementName: 'People',
            ADUserName: 'iranet\\nima',
          },
        ].filter((employee) => employee.ManagementId === 'mg-infra'),
      ),
    ).toEqual([{ deputyId: 'd-it', deputyName: 'IT Deputy' }]);
  });
});

describe('toApplicantOrg', () => {
  it('maps vice president as deputy and management/department as management', () => {
    expect(
      toApplicantOrg({
        VicePresidentId: 'd-it',
        VicePresidentName: 'IT Deputy',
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

  it('does not treat DepartmentId as a deputy', () => {
    expect(
      toApplicantOrg({
        DepartmentId: 'mg-infra',
        DepartmentName: 'Infra',
        ManagementId: 'mg-infra',
        ManagementName: 'Infra',
      }),
    ).toBeUndefined();
  });
});
