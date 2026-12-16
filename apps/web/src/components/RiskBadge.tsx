/**
 * Shows risk score SEPARATELY from authenticity — never conflated.
 */
export default function RiskBadge({ score, flagged }: { score: number | null; flagged: boolean | number }) {
  if (score === null) return <span className="badge badge-grey">No Risk Score</span>;
  const f = Boolean(flagged);
  return (
    <span className={`badge ${f ? 'badge-red' : 'badge-green'}`} title="SYNTHETIC MODEL — illustrative only">
      Risk {score.toFixed(2)} {f ? '⚠ FLAGGED' : '✓'} <small className="synthetic">[SYNTHETIC]</small>
    </span>
  );
}
