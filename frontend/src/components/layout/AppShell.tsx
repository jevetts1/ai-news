import { useEffect, useState } from 'react';
import { Archive, Home, LayoutList, LogOut, Menu, Newspaper, Settings2, UserCircle, X } from 'lucide-react';
import type { AuthUser } from '../../types/auth';
import type { SyncProgressEvent, FeedSyncResult } from '../../types/news';
import { formatCompactNumber } from '../../utils/formatters';
import { BrandMark } from '../ui/BrandMark';
import { SyncIndicator } from './SyncIndicator';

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
  // Sync indicator props
  isSyncing: boolean;
  isSyncingHeadlines: boolean;
  syncProgress: SyncProgressEvent | null;
  latestSourceSyncAt: string | null;
  lastSyncResult: FeedSyncResult | null;
  syncingSourceName: string | null;
  onSync: () => void;
  onCancel: () => void;
  onDismiss: () => void;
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
  isSyncing,
  isSyncingHeadlines,
  syncProgress,
  latestSourceSyncAt,
  lastSyncResult,
  syncingSourceName,
  onSync,
  onCancel,
  onDismiss,
}: AppShellProps) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobilePillExiting, setMobilePillExiting] = useState(false);

  useEffect(() => {
    if (mobileMenuOpen) {
      const previous = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = previous;
      };
    }
  }, [mobileMenuOpen]);

  // Close the menu when resizing past the mobile breakpoint
  useEffect(() => {
    const mql = window.matchMedia('(min-width: 981px)');
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) setMobileMenuOpen(false);
    };
    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, []);

  // Close the menu on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const closeMobileMenu = () => setMobileMenuOpen(false);

  const handleViewChange = (view: View) => {
    closeMobileMenu();
    onViewChange(view);
  };

  const handleSignOut = () => {
    closeMobileMenu();
    onSignOut();
  };

  const syncIndicatorProps = {
    isSyncing,
    isSyncingHeadlines,
    syncProgress,
    latestSourceSyncAt,
    lastSyncResult,
    syncingSourceName,
    onSync,
    onCancel,
    onDismiss,
  };

  const handleMobileDismiss = () => {
    setMobilePillExiting(true);
    setTimeout(() => {
      onDismiss();
      setMobilePillExiting(false);
    }, 300);
  };

  const showMobilePill = isSyncing || isSyncingHeadlines || lastSyncResult || mobilePillExiting;

  return (
    <div className="app-shell">
      <div className="mobile-top-bar">
        <button
          type="button"
          className="hamburger-btn"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileMenuOpen}
          aria-controls="primary-nav"
        >
          {mobileMenuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>
        <div className="mobile-top-bar__brand">
          <BrandMark size={24} />
          <span>Signal Desk</span>
        </div>
      </div>

      <div
        className={`sidebar-overlay${mobileMenuOpen ? ' sidebar-overlay--visible' : ''}`}
        onClick={closeMobileMenu}
        role="button"
        tabIndex={0}
        aria-label="Close navigation menu"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            closeMobileMenu();
          }
        }}
      />

      {(showMobilePill) && (
        <div
          className={`mobile-sync-pill${mobilePillExiting ? ' mobile-sync-pill--exiting' : ''}`}
          data-testid="mobile-sync-pill"
        >
          <SyncIndicator
            {...syncIndicatorProps}
            onDismiss={handleMobileDismiss}
          />
        </div>
      )}

      <aside
        id="primary-nav"
        className={`sidebar${mobileMenuOpen ? ' sidebar--open' : ''}`}
        aria-label="Primary navigation"
      >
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

          <div className={`sidebar__sync${showMobilePill ? ' sidebar__sync--hidden-mobile' : ''}`}>
            <SyncIndicator {...syncIndicatorProps} />
          </div>

          <nav className="sidebar__nav">
            <button
              type="button"
              className={activeView === 'home' ? 'is-active' : ''}
              onClick={() => handleViewChange('home')}
            >
              <Home size={18} aria-hidden="true" />
              Home
            </button>
            <button
              type="button"
              className={activeView === 'brief' ? 'is-active' : ''}
              onClick={() => handleViewChange('brief')}
            >
              <LayoutList size={18} aria-hidden="true" />
              Today's Brief
              {newBriefCount > 0 ? <span className="nav-badge nav-badge--new">New</span> : null}
            </button>
            <button
              type="button"
              className={activeView === 'today' ? 'is-active' : ''}
              onClick={() => handleViewChange('today')}
            >
              <Newspaper size={18} aria-hidden="true" />
              Today's Articles
              {unreadCount > 0 ? <span>{formatCompactNumber(unreadCount)}</span> : null}
            </button>
            <button
              type="button"
              className={activeView === 'backlog' ? 'is-active' : ''}
              onClick={() => handleViewChange('backlog')}
            >
              <Archive size={18} aria-hidden="true" />
              Article Backlog
            </button>
            <button
              type="button"
              className={activeView === 'sources' ? 'is-active' : ''}
              onClick={() => handleViewChange('sources')}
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
            onClick={() => handleViewChange('profile')}
            aria-label="Open profile preferences and settings"
          >
            <UserCircle size={20} aria-hidden="true" />
            <div>
              <strong>{user.name}</strong>
              <span>{user.email}</span>
            </div>
            {needsLlm ? <span className="account-chip__badge">Action required</span> : null}
          </button>
          <button type="button" className="sidebar__logout" onClick={handleSignOut}>
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      <main className="main-content">{children}</main>
    </div>
  );
};
