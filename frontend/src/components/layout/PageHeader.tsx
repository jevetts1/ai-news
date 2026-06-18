interface PageHeaderProps {
  title: string;
  eyebrow: string;
  description: string;
  actions?: React.ReactNode;
}

export const PageHeader = ({ title, eyebrow, description, actions }: PageHeaderProps) => (
  <header className="page-header">
    <div>
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
    {actions ? <div className="page-header__actions">{actions}</div> : null}
  </header>
);
