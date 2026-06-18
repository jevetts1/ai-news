import { Archive, Bot, Flame, LogOut, Newspaper, Radio, Settings2, SlidersHorizontal, UserCircle } from 'lucide-react';
import type { AuthUser } from '../../types/auth';

type View = 'today' | 'backlog' | 'headlines' | 'sources' | 'customization' | 'llm';

interface AppShellProps {
  activeView: View;
  unreadCount: number;
  user: AuthUser;
  onViewChange: (view: View) => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export const AppShell = ({ activeView, unreadCount, user, onViewChange, onSignOut, children }: AppShellProps) => (
  <div className="app-shell">
    <aside className="sidebar" aria-label="Primary navigation">
      <div>
        <div className="brand">
          <div className="brand__icon">
            <Radio size={22} aria-hidden="true" />
          </div>
          <div>
            <span>Signal Desk</span>
            <small>LLM-ranked news</small>
          </div>
        </div>

        <nav className="sidebar__nav">
          <button
            type="button"
            className={activeView === 'headlines' ? 'is-active' : ''}
            onClick={() => onViewChange('headlines')}
          >
            <Flame size={18} aria-hidden="true" />
            Headlines
          </button>
          <button
            type="button"
            className={activeView === 'today' ? 'is-active' : ''}
            onClick={() => onViewChange('today')}
          >
            <Newspaper size={18} aria-hidden="true" />
            Today's Articles
            <span>{unreadCount}</span>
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
          </button>
          <button
            type="button"
            className={activeView === 'customization' ? 'is-active' : ''}
            onClick={() => onViewChange('customization')}
          >
            <SlidersHorizontal size={18} aria-hidden="true" />
            Customize
          </button>
          <button
            type="button"
            className={activeView === 'llm' ? 'is-active' : ''}
            onClick={() => onViewChange('llm')}
          >
            <Bot size={18} aria-hidden="true" />
            LLM
          </button>
        </nav>
      </div>

      <div className="sidebar__account">
        <div className="account-chip">
          <UserCircle size={20} aria-hidden="true" />
          <div>
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
        </div>
        <button type="button" className="sidebar__logout" onClick={onSignOut}>
          <LogOut size={16} aria-hidden="true" />
          Sign out
        </button>
      </div>
    </aside>

    <main className="main-content">{children}</main>
  </div>
);
