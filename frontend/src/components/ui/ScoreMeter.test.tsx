import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ScoreMeter } from './ScoreMeter';

const mockBreakdown = [
  { label: 'Severity', score: 80, reasoning: 'High severity event' },
  { label: 'Scale', score: 60, reasoning: 'Regional impact' },
];

describe('ScoreMeter', () => {
  it('renders the label text', () => {
    render(<ScoreMeter label="Impact Score" value={75} />);
    expect(screen.getByText('Impact Score')).toBeInTheDocument();
  });

  it('renders the numeric value', () => {
    render(<ScoreMeter label="Impact Score" value={75} />);
    expect(screen.getByText('75')).toBeInTheDocument();
  });

  it.each(['impact', 'relevance', 'neutral'] as const)(
    'applies the correct data-tone attribute for "%s"',
    (tone) => {
      const { container } = render(<ScoreMeter label="Score" value={50} tone={tone} />);
      const root = container.querySelector('.score-meter');
      expect(root).toHaveAttribute('data-tone', tone);
    },
  );

  describe('breakdown popup', () => {
    it('shows the breakdown popup when clicked with breakdown data', async () => {
      const user = userEvent.setup();
      render(
        <ScoreMeter
          label="Impact Score"
          value={75}
          tone="impact"
          breakdown={mockBreakdown}
        />,
      );

      const button = screen.getByRole('button');
      await user.click(button);

      // After clicking, reasoning text should be visible
      expect(screen.getByText('High severity event')).toBeVisible();
      expect(screen.getByText('Regional impact')).toBeVisible();
      expect(screen.getByText('Impact Score breakdown')).toBeVisible();
    });

    it('does NOT show a breakdown popup when clicked without breakdown data', async () => {
      const user = userEvent.setup();
      render(<ScoreMeter label="Impact Score" value={75} />);

      const button = screen.getByRole('button');
      await user.click(button);

      // Hint tooltip should not exist
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      // Breakdown heading should not exist
      expect(screen.queryByText('Impact Score breakdown')).not.toBeInTheDocument();
    });

    it('closes the popup when clicking again', async () => {
      const user = userEvent.setup();
      render(
        <ScoreMeter
          label="Impact Score"
          value={75}
          tone="impact"
          breakdown={mockBreakdown}
        />,
      );

      const button = screen.getByRole('button');
      await user.click(button);

      // Verify open — breadkdown content is in the DOM and visible
      expect(screen.getByText('High severity event')).toBeVisible();

      // Click again to close
      await user.click(button);

      // Reasoning text should no longer be visible (hidden attribute set)
      expect(screen.getByText('High severity event')).not.toBeVisible();
    });
  });

  describe('edge cases', () => {
    it('handles value=0', () => {
      render(<ScoreMeter label="Impact Score" value={0} />);
      expect(screen.getByText('0')).toBeInTheDocument();
      expect(screen.getByText('Impact Score')).toBeInTheDocument();
    });

    it('handles value=100', () => {
      render(<ScoreMeter label="Impact Score" value={100} />);
      expect(screen.getByText('100')).toBeInTheDocument();
      expect(screen.getByText('Impact Score')).toBeInTheDocument();
    });

    it('handles empty label', () => {
      const { container } = render(<ScoreMeter label="" value={50} />);
      expect(container.querySelector('.score-meter')).toBeInTheDocument();
    });
  });
});
