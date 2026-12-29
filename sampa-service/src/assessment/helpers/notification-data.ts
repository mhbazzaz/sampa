import type { AssessmentRequest } from '../entities/assessment-request.entity';
import type { AssessmentType } from '../entities/assessment-type.entity';

export function applicantData(request: AssessmentRequest) {
  const applicant = request.applicant;
  return {
    ApplicantName: [applicant?.firstName, applicant?.lastName]
      .filter(Boolean)
      .join(' ') || '—',
    Applicant: { OrganizationUnit: applicant?.departmentName || '—' },
  };
}

export function assetData(request: AssessmentRequest) {
  return {
    AssetName: request.asset?.title || '—',
    AssetBaseline: request.assetToAuditBaseline ?? '—',
  };
}

export function layerNames(types: (AssessmentType | undefined)[]): string {
  const names = types
    .map((type) => type?.description || type?.name)
    .filter(Boolean);
  return [...new Set(names)].join('، ');
}

export function requestLayerNames(request: AssessmentRequest): string {
  return layerNames(
    (request.assessmentLayers ?? []).map((layer) => layer.assessmentType),
  );
}

export function requestDetails(request: AssessmentRequest) {
  return {
    RequestNumber: request.requestNumber,
    ...assetData(request),
    ...applicantData(request),
  };
}
