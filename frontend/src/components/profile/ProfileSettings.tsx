import { CalendarClock, CheckCircle2, Clock3, Mail, RefreshCw, UserRound } from 'lucide-react';
import type { AuthUser } from '../../types/auth';
import type { AutoSyncFrequency, AutoSyncMode, ProfileSyncSettings } from '../../types/news';
import { formatSyncTime } from '../../utils/formatters';

interface ProfileSettingsProps {
  user: AuthUser;
  settings: ProfileSyncSettings;
  isSyncActive: boolean;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  onSettingsChange: (settings: ProfileSyncSettings) => void;
  onRunSync: (mode: AutoSyncMode) => void;
}

const frequencyLabels: Record<AutoSyncFrequency, string> = {
  hourly: 'Hourly',
  every_6_hours: 'Every 6 hours',
  daily: 'Daily',
  weekdays: 'Weekdays',
  weekly: 'Weekly',
};

export const ProfileSettings = ({
  user,
  settings,
  isSyncActive,
  saveStatus,
  onSettingsChange,
  onRunSync,
}: ProfileSettingsProps) => {
  const updateSettings = (partialSettings: Partial<ProfileSyncSettings>) => {
    onSettingsChange({ ...settings, ...partialSettings });
  };

  return (
    <div className="profile-settings">
      <section className="profile-settings__panel" aria-label="Profile details">
        <div className="profile-settings__header">
          <span className="eyebrow">Account</span>
          <h2>Profile details</h2>
        </div>

        <div className="profile-detail-list">
          <div>
            <UserRound size={18} aria-hidden="true" />
            <span>Name</span>
            <strong>{user.name}</strong>
          </div>
          <div>
            <Mail size={18} aria-hidden="true" />
            <span>Email</span>
            <strong>{user.email}</strong>
          </div>
          <div>
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>Account ID</span>
            <strong>{user.id}</strong>
          </div>
        </div>
      </section>

      <section className="profile-settings__panel" aria-label="Sync settings">
        <div className="profile-settings__header profile-settings__header--split">
          <div>
            <span className="eyebrow">Sync</span>
            <h2>Automatic syncing</h2>
          </div>
          <label className="toggle-field">
            <input
              type="checkbox"
              checked={settings.automaticSyncEnabled}
              onChange={(event) => updateSettings({ automaticSyncEnabled: event.target.checked })}
            />
            <span>{settings.automaticSyncEnabled ? 'On' : 'Off'}</span>
          </label>
        </div>

        <div className="settings-save-state" data-state={saveStatus} aria-live="polite">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>
            {saveStatus === 'saving'
              ? 'Saving sync settings'
              : saveStatus === 'saved'
                ? `Sync settings saved${settings.updatedAt ? ` ${formatSyncTime(settings.updatedAt)}` : ''}`
                : saveStatus === 'error'
                  ? 'Sync settings could not be saved'
                  : settings.updatedAt
                    ? `Sync settings saved ${formatSyncTime(settings.updatedAt)}`
                    : 'Changes save automatically'}
          </span>
        </div>

        <div className="settings-grid">
          <label>
            Sync type
            <select
              value={settings.syncMode}
              onChange={(event) => updateSettings({ syncMode: event.target.value as AutoSyncMode })}
            >
              <option value="articles">Feed sync</option>
              <option value="headlines">Briefing sync</option>
            </select>
          </label>

          <label>
            Frequency
            <select
              value={settings.syncFrequency}
              onChange={(event) => updateSettings({ syncFrequency: event.target.value as AutoSyncFrequency })}
            >
              {Object.entries(frequencyLabels).map(([value, label]) => (
                <option value={value} key={value}>{label}</option>
              ))}
            </select>
          </label>

          <label>
            Preferred time
            <div className="input-with-icon">
              <Clock3 size={17} aria-hidden="true" />
              <input
                type="time"
                value={settings.syncTime}
                onChange={(event) => updateSettings({ syncTime: event.target.value })}
              />
            </div>
          </label>

          <label>
            Timezone
            <input
              value={settings.timezone}
              onChange={(event) => updateSettings({ timezone: event.target.value.trim() || 'UTC' })}
              placeholder="UTC"
            />
          </label>
        </div>

        <div className="sync-settings-summary">
          <CalendarClock size={18} aria-hidden="true" />
          <div>
            <strong>
              {settings.automaticSyncEnabled
                ? `${frequencyLabels[settings.syncFrequency]} at ${settings.syncTime}`
                : 'Automatic syncing is paused'}
            </strong>
            <span>
              {settings.lastAutomaticSyncAt
                ? `Last automatic sync ${formatSyncTime(settings.lastAutomaticSyncAt)}`
                : settings.nextRunAt
                  ? `Next automatic sync ${formatSyncTime(settings.nextRunAt)}`
                  : 'No automatic sync has run yet'}
            </span>
          </div>
        </div>

        <div className="profile-settings__actions">
          <button
            type="button"
            className="ghost-button"
            onClick={() => onRunSync(settings.syncMode)}
            disabled={isSyncActive}
          >
            <RefreshCw size={16} aria-hidden="true" />
            {isSyncActive ? 'Syncing' : 'Run now'}
          </button>
        </div>
      </section>
    </div>
  );
};