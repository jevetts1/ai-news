import { useId, useState } from 'react';

export interface ScoreMeterBreakdownItem {
  label: string;
  score: number;
  reasoning: string;
}

interface ScoreMeterProps {
  label: string;
  value: number;
  tone?: 'impact' | 'relevance' | 'neutral';
  breakdown?: ScoreMeterBreakdownItem[];
}

export const ScoreMeter = ({ label, value, tone = 'neutral', breakdown = [] }: ScoreMeterProps) => {
  const breakdownId = useId();
  const hintId = useId();
  const hasBreakdown = breakdown.length > 0;
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div
      className="score-meter"
      data-tone={tone}
      data-has-breakdown={hasBreakdown}
      data-open={isOpen}
    >
      <button
        type="button"
        className="score-meter__summary"
        disabled={!hasBreakdown}
        aria-expanded={hasBreakdown ? isOpen : undefined}
        aria-controls={hasBreakdown ? breakdownId : undefined}
        aria-describedby={hasBreakdown ? hintId : undefined}
        onClick={() => setIsOpen((current) => !current)}
      >
        <div className="score-meter__header">
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
        <div className="score-meter__track" aria-hidden="true">
          <span style={{ width: `${value}%` }} />
        </div>
        {hasBreakdown ? <span className="score-meter__action">{isOpen ? 'Hide details' : 'View details'}</span> : null}
      </button>
      {hasBreakdown ? (
        <div className="score-meter__hint" id={hintId} role="tooltip">
          <strong>{label} inputs</strong>
          <ul>
            {breakdown.map((item) => (
              <li key={item.label}>
                <span>{item.label}</span>
                <strong>{item.score}</strong>
              </li>
            ))}
          </ul>
          <small>Click for rationales</small>
        </div>
      ) : null}
      {hasBreakdown ? (
        <div className="score-meter__breakdown" id={breakdownId} hidden={!isOpen}>
          <strong>{label} breakdown</strong>
          <ul>
            {breakdown.map((item) => (
              <li key={item.label}>
                <div className="score-meter__breakdown-row">
                  <span>{item.label}</span>
                  <strong>{item.score}</strong>
                </div>
                <div className="score-meter__mini-track" aria-hidden="true">
                  <span style={{ width: `${item.score}%` }} />
                </div>
                {item.reasoning ? <p>{item.reasoning}</p> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
};
