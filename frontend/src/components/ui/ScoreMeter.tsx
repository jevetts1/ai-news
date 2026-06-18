interface ScoreMeterProps {
  label: string;
  value: number;
  tone?: 'impact' | 'relevance' | 'neutral';
}

export const ScoreMeter = ({ label, value, tone = 'neutral' }: ScoreMeterProps) => (
  <div className="score-meter" data-tone={tone}>
    <div className="score-meter__header">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
    <div className="score-meter__track" aria-hidden="true">
      <span style={{ width: `${value}%` }} />
    </div>
  </div>
);
