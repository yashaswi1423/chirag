export default function SustainabilityBadge({ score }: { score: number | null }) {
  if (score === null) return null;
  const cls = score >= 75 ? 'badge-green' : score >= 50 ? 'badge-orange' : 'badge-red';
  return (
    <span className={`badge ${cls}`} title="SYNTHETIC DATA — not from real ecological sources">
      🌿 {score}/100 <small className="synthetic">[SYNTHETIC]</small>
    </span>
  );
}
