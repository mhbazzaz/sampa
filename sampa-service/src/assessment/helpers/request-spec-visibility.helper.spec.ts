import { LayerStates } from 'src/common/enums/layer-states.enum';
import type { RequestSpecContent } from 'src/spec/entities/request-spec-content.entity';
import type { AssessmentLayer } from '../entities/assessment-layer.entity';
import {
  filterVisibleRequestSpecContents,
  getVisibleRequestSpecTypeIds,
  hasFinalizedSpecs,
} from './request-spec-visibility.helper';

const layer = (name: LayerStates, assessmentTypeId = 'first') =>
  ({ state: { name }, assessmentTypeId }) as AssessmentLayer;

const content = (id: string, typeIds: string[], isPrivate = false) =>
  ({
    id,
    requestSpecItem: {
      isPrivate,
      assessmentType: typeIds.map((typeId) => ({ id: typeId })),
    },
  }) as RequestSpecContent;

describe('request spec visibility on the assessment-layer page', () => {
  it.each([
    LayerStates.Initiated,
    LayerStates.Approved,
    LayerStates.SAM_Assigned,
    LayerStates.Supervised,
    LayerStates.GroupReady,
    LayerStates.Onboarding,
    LayerStates.LayerCancelled,
  ])('hides request specs in %s', (state) => {
    expect(hasFinalizedSpecs(layer(state))).toBe(false);
  });

  it.each([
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
  ])('shows finalized specs in %s', (state) => {
    expect(hasFinalizedSpecs(layer(state))).toBe(true);
  });

  it('fails closed for missing state', () => {
    expect(hasFinalizedSpecs({})).toBe(false);
  });

  it('requires onboarding to be complete on the selected layer and filters siblings', () => {
    const first = layer(LayerStates.PendingLayerTestcases);
    const second = layer(LayerStates.Onboarding, 'second');
    const third = layer(LayerStates.LayerAssessmentCompleted, 'third');
    const layers = [first, second, third];
    expect(getVisibleRequestSpecTypeIds(second, layers)).toEqual([]);
    expect(getVisibleRequestSpecTypeIds(first, layers)).toEqual([
      'first',
      'third',
    ]);
  });

  it('includes the finalized selected layer even when the sibling list is empty', () => {
    const selected = layer(LayerStates.PendingLayerTestcases);
    expect(getVisibleRequestSpecTypeIds(selected, [])).toEqual(['first']);
    expect(
      getVisibleRequestSpecTypeIds(selected, [
        layer(LayerStates.Onboarding, 'second'),
      ]),
    ).toEqual(['first']);
  });

  it('uses the selected layer state instead of a stale sibling copy', () => {
    const selected = layer(LayerStates.PendingLayerTestcases);
    expect(
      getVisibleRequestSpecTypeIds(selected, [layer(LayerStates.Onboarding)]),
    ).toEqual(['first']);
    expect(
      getVisibleRequestSpecTypeIds(layer(LayerStates.Onboarding), [selected]),
    ).toEqual([]);
  });

  it('keeps private specs internal and omits values from unfinished layers', () => {
    const items = [
      content('public', ['first']),
      content('private', ['first'], true),
      content('early', ['second']),
      content('shared', ['first', 'second']),
      { id: 'unknown' } as RequestSpecContent,
    ];
    expect(
      filterVisibleRequestSpecContents(items, ['first'], false).map(
        (item) => item.id,
      ),
    ).toEqual(['public', 'shared']);
    expect(
      filterVisibleRequestSpecContents(items, ['first'], true).map(
        (item) => item.id,
      ),
    ).toEqual(['public', 'private', 'shared']);
    expect(filterVisibleRequestSpecContents(items, [], true)).toEqual([]);
  });
});
