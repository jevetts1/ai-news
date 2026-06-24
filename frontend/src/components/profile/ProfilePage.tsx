import { useState } from 'react';
import { Bot, Settings, SlidersHorizontal } from 'lucide-react';
import { CustomizationPage } from '../customization/CustomizationPage';
import { LlmManagement } from '../llm/LlmManagement';
import { ProfileSettings } from './ProfileSettings';
import type { AuthUser } from '../../types/auth';
import type {
  AutoSyncMode,
  LlmProviderConfig,
  LlmProviderInput,
  LlmProviderUpdateInput,
  ProfileSyncSettings,
} from '../../types/news';
import type { UserInterestProfile } from '../../types/preferences';

type ProfileTab = 'preferences' | 'llm' | 'settings';

interface ProfilePageProps {
  user: AuthUser;
  profile: UserInterestProfile;
  error: string | null;
  llmConfig: LlmProviderConfig;
  llmProviders: LlmProviderConfig[];
  needsLlm: boolean;
  syncSettings: ProfileSyncSettings;
  isSyncActive: boolean;
  syncSettingsSaveStatus: 'idle' | 'saving' | 'saved' | 'error';
  onSavePreferences: (themes: string[], summary: string, sourceCategories: string[]) => Promise<void>;
  onDirtyChange: (isDirty: boolean) => void;
  onBeforeTabChange: () => boolean;
  onSaveLlmConfig: (input: LlmProviderInput) => Promise<void>;
  onSetActiveLlmProvider: (providerId: string) => Promise<void>;
  onUpdateLlmProvider: (providerId: string, input: LlmProviderUpdateInput) => Promise<void>;
  onDeleteLlmProvider: (providerId: string) => Promise<void>;
  onSyncSettingsChange: (settings: ProfileSyncSettings) => void;
  onRunSync: (mode: AutoSyncMode) => void;
}

const tabs: Array<{ id: ProfileTab; label: string; icon: typeof SlidersHorizontal }> = [
  { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
  { id: 'llm', label: 'LLM', icon: Bot },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const ProfilePage = ({
  user,
  profile,
  error,
  llmConfig,
  llmProviders,
  needsLlm,
  syncSettings,
  isSyncActive,
  syncSettingsSaveStatus,
  onSavePreferences,
  onDirtyChange,
  onBeforeTabChange,
  onSaveLlmConfig,
  onSetActiveLlmProvider,
  onUpdateLlmProvider,
  onDeleteLlmProvider,
  onSyncSettingsChange,
  onRunSync,
}: ProfilePageProps) => {
  const [activeTab, setActiveTab] = useState<ProfileTab>('preferences');

  const changeTab = (tab: ProfileTab) => {
    if (tab === activeTab) {
      return;
    }

    if (!onBeforeTabChange()) {
      return;
    }

    setActiveTab(tab);
  };

  return (
    <div className="profile-page">
      <div className="profile-tabs" role="tablist" aria-label="Profile sections">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              type="button"
              role="tab"
              aria-selected={isActive}
              className={isActive ? 'is-active' : ''}
              onClick={() => changeTab(tab.id)}
              key={tab.id}
            >
              <Icon size={17} aria-hidden="true" />
              {tab.label}
              {tab.id === 'llm' && needsLlm ? <span>Action required</span> : null}
            </button>
          );
        })}
      </div>

      {activeTab === 'preferences' ? (
        <CustomizationPage
          profile={profile}
          error={error}
          onSave={onSavePreferences}
          onDirtyChange={onDirtyChange}
        />
      ) : null}

      {activeTab === 'llm' ? (
        <LlmManagement
          config={llmConfig}
          providers={llmProviders}
          onSave={onSaveLlmConfig}
          onSetActive={onSetActiveLlmProvider}
          onUpdate={onUpdateLlmProvider}
          onDelete={onDeleteLlmProvider}
        />
      ) : null}

      {activeTab === 'settings' ? (
        <ProfileSettings
          user={user}
          settings={syncSettings}
          isSyncActive={isSyncActive}
          saveStatus={syncSettingsSaveStatus}
          onSettingsChange={onSyncSettingsChange}
          onRunSync={onRunSync}
        />
      ) : null}
    </div>
  );
};