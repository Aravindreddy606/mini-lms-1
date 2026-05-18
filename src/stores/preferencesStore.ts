import { create } from 'zustand';
import { appStorage } from '../services/storage';
import {
  cancelAllAppNotifications,
  hasOsNotificationPermission,
  registerBackgroundReminder,
  requestNotificationPermissions,
} from '../services/notifications';
import type { UserPreferences } from '../types';

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'system',
  notificationsEnabled: true,
};

export type SetNotificationsResult =
  | { ok: true }
  | { ok: false; reason: 'permission_denied' | 'error' };

interface PreferencesState extends UserPreferences {
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  setTheme: (theme: UserPreferences['theme']) => Promise<void>;
  setNotificationsEnabled: (enabled: boolean) => Promise<SetNotificationsResult>;
}

async function persistPreferences(prefs: UserPreferences): Promise<void> {
  await appStorage.setPreferences({
    theme: prefs.theme,
    notificationsEnabled: prefs.notificationsEnabled,
  });
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  ...DEFAULT_PREFERENCES,
  isHydrated: false,

  async hydrate() {
    const stored = await appStorage.getPreferences<UserPreferences>();
    const prefs = { ...(stored ?? DEFAULT_PREFERENCES) };
    set({ ...prefs, isHydrated: true });

    if (!prefs.notificationsEnabled) {
      await cancelAllAppNotifications();
    }
  },

  async setTheme(theme) {
    const { notificationsEnabled } = get();
    await persistPreferences({ theme, notificationsEnabled });
    set({ theme });
  },

  async setNotificationsEnabled(notificationsEnabled) {
    const previous = get().notificationsEnabled;
    set({ notificationsEnabled });

    try {
      if (notificationsEnabled) {
        const granted = await requestNotificationPermissions();
        if (!granted) {
          await persistPreferences({
            theme: get().theme,
            notificationsEnabled: false,
          });
          set({ notificationsEnabled: false });
          return { ok: false, reason: 'permission_denied' };
        }
        await registerBackgroundReminder();
      } else {
        await cancelAllAppNotifications();
      }

      await persistPreferences({
        theme: get().theme,
        notificationsEnabled,
      });
      return { ok: true };
    } catch {
      set({ notificationsEnabled: previous });
      await persistPreferences({
        theme: get().theme,
        notificationsEnabled: previous,
      });
      return { ok: false, reason: 'error' };
    }
  },
}));

export async function syncNotificationToggleWithOs(): Promise<void> {
  const { isHydrated, notificationsEnabled, setNotificationsEnabled } =
    usePreferencesStore.getState();
  if (!isHydrated || !notificationsEnabled) return;

  if (!(await hasOsNotificationPermission())) {
    await setNotificationsEnabled(false);
  }
}
