// Pure taxonomy helpers. No browser persistence and no automatic verification.
export function cascade(registry, selection = {}) {
  const countries = registry.countries ?? [];
  const branches = (registry.military_branches ?? []).filter(x => x.country_code === selection.country);
  const branch = branches.find(x => x.id === selection.branch);
  const uniforms = branch ? (registry.uniform_types ?? []).filter(x => x.branch_id === branch.id) : [];
  const uniform = uniforms.find(x => x.id === selection.uniform);
  const links = uniform ? (registry.uniform_pattern_links ?? []).filter(x => x.uniform_id === uniform.id) : [];
  const patterns = (registry.camouflage_patterns ?? []).filter(x => links.some(l => l.pattern_id === x.id));
  return { countries, branches, uniforms, patterns };
}
export function changeSelection(previous, field, value) {
  const fields = ['country','branch','uniform','pattern'];
  const index = fields.indexOf(field);
  if (index < 0) throw new Error('Invalid taxonomy field');
  return Object.fromEntries(fields.map((key,i) => [key,i < index ? previous[key] ?? null : i === index ? value : null]));
}
// Scores are ranking signals, not probabilities. Missing evidence is not a negative match.
export function assessCandidate(candidate, policy) {
  const reasons = [];
  if (!candidate.taxonomyVerified) reasons.push('taxonomy_unverified');
  if (!Number.isInteger(candidate.independentReferenceCount) || candidate.independentReferenceCount < policy.minReferences) reasons.push('insufficient_references');
  if (!Number.isFinite(candidate.topTwoMargin) || candidate.topTwoMargin < policy.minMargin) reasons.push('ambiguous_match');
  if (!candidate.calibrationValidated) reasons.push('calibration_unvalidated');
  if (['country','branch','uniform'].includes(candidate.level) && !candidate.independentAnchor) reasons.push('missing_independent_anchor');
  if (candidate.conflictingEvidence) reasons.push('conflicting_evidence');
  return { status: reasons.length ? 'proposal' : 'eligible_for_review', reasons };
}
