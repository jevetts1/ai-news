import { Archive, Home, LayoutList, LogOut, Newspaper, Settings2, UserCircle } from 'lucide-react';
import type { AuthUser } from '../../types/auth';
import { formatCompactNumber } from '../../utils/formatters';
import { BrandMark } from '../ui/BrandMark';

type View = 'home' | 'brief' | 'today' | 'backlog' | 'sources' | 'profile';

interface AppShellProps {
  activeView: View;
  unreadCount: number;
  newBriefCount: number;
  needsSources: boolean;
  needsLlm: boolean;
  user: AuthUser;
  onViewChange: (view: View) => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export const AppShell = ({
  activeView,
  unreadCount,
  newBriefCount,
  needsSources,
  needsLlm,
  user,
  onViewChange,
  onSignOut,
  children,
}: AppShellProps) => (
  <div className="app-shell">
    <aside className="sidebar" aria-label="Primary navigation">
      <div>
        <div className="brand">
          <div className="brand__icon">
            <BrandMark />
          </div>
          <div>
            <span>Signal Desk</span>
            <small>LLM-ranked news</small>
          </div>
        </div>

        <nav className="sidebar__nav">
          <button
            type="button"
            className={activeView === 'home' ? 'is-active' : ''}
            onClick={() => onViewChange('home')}
          >
            <Home size={18} aria-hidden="true" />
            Home
          </button>
          <button
            type="button"
            className={activeView === 'brief' ? 'is-active' : ''}
            onClick={() => onViewChange('brief')}
          >
            <LayoutList size={18} aria-hidden="true" />
            Today's Brief
            {newBriefCount > 0 ? <span className="nav-badge nav-badge--new">New</span> : null}
          </button>
          <button
            type="button"
            className={activeView === 'today' ? 'is-active' : ''}
            onClick={() => onViewChange('today')}
          >
            <Newspaper size={18} aria-hidden="true" />
            Today's Articles
            {unreadCount > 0 ? <span>{formatCompactNumber(unreadCount)}</span> : null}
          </button>
          <button
            type="button"
            className={activeView === 'backlog' ? 'is-active' : ''}
            onClick={() => onViewChange('backlog')}
          >
            <Archive size={18} aria-hidden="true" />
            Article Backlog
          </button>
          <button
            type="button"
            className={activeView === 'sources' ? 'is-active' : ''}
            onClick={() => onViewChange('sources')}
          >
            <Settings2 size={18} aria-hidden="true" />
            Sources
            {needsSources ? <span className="nav-badge nav-badge--setup">Add</span> : null}
          </button>
        </nav>
      </div>

      <div className="sidebar__account">
        <button
          type="button"
          className={`account-chip${activeView === 'profile' ? ' is-active' : ''}`}
          onClick={() => onViewChange('profile')}
          aria-label="Open profile preferences and settings"
        >
          <UserCircle size={20} aria-hidden="true" />
          <div>
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
          {needsLlm ? <span className="account-chip__badge">Action required</span> : null}
        </button>
        <button type="button" className="sidebar__logout" onClick={onSignOut}>
          <LogOut size={16} aria-hidden="true" />
          Sign out
        </button>
      </div>
    </aside>

    <main className="main-content">{children}</main>
  </div>
);
