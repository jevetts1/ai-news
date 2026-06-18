import { SearchX } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
}

export const EmptyState = ({ title, description }: EmptyStateProps) => (
  <div className="empty-state">
    <SearchX size={32} aria-hidden="true" />
    <h3>{title}</h3>
    <p>{description}</p>
  </div>
);
