import { LayerStates } from 'src/common/enums/layer-states.enum';
import type { AssessmentLayer } from '../entities/assessment-layer.entity';
import type { RequestSpecContent } from 'src/spec/entities/request-spec-content.entity';

// Onboarding is complete when the layer enters pendingLayerTestcases.
// Use an allowlist: cancelled layers may have been cancelled before onboarding.
const finalizedSpecStates = new Set<string>([
  LayerStates.PendingLayerTestcases,
  LayerStates.LayerAssessmentCompleted,
  LayerStates.LayerAssessmentReviewBySAM,
  LayerStates.LayerAssessmentReviewBySAMDone,
  LayerStates.LayerAssessmentFinalReview,
  LayerStates.LayerReportIssued,
  LayerStates.RemediateLayerVulnerabilities,
  LayerStates.ReviewLayerRemediates,
  LayerStates.LayerReEvaluationRequested,
  LayerStates.LayerAssessmentFulfilled,
  LayerStates.LayerClosure,
]);

export function hasFinalizedSpecs(
  layer: Pick<AssessmentLayer, 'state'>,
): boolean {
  return !!layer.state && finalizedSpecStates.has(layer.state.name);
}

export function getVisibleRequestSpecTypeIds(
  currentLayer: AssessmentLayer,
  requestLayers: AssessmentLayer[],
): string[] {
  if (!hasFinalizedSpecs(currentLayer)) return [];
  // The selected layer is already authorized and loaded. Do not depend on
  // the sibling relation containing another copy of it.
  const layers = [
    currentLayer,
    ...requestLayers.filter(
      (layer) => layer.assessmentTypeId !== currentLayer.assessmentTypeId,
    ),
  ];
  return [
    ...new Set(
      layers
        .filter(hasFinalizedSpecs)
        .map((layer) => layer.assessmentTypeId)
        .filter(Boolean),
    ),
  ];
}

export function filterVisibleRequestSpecContents(
  contents: RequestSpecContent[] | undefined,
  typeIds: string[],
  canReadPrivate: boolean,
): RequestSpecContent[] {
  const visibleTypes = new Set(typeIds);
  return (contents ?? []).filter((content) => {
    const item = content.requestSpecItem;
    return (
      !!item &&
      (canReadPrivate || item.isPrivate === false) &&
      !!item.assessmentType?.some((type) => visibleTypes.has(type.id))
    );
  });
}
