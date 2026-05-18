import { create } from 'zustand';
import { authApi, setAvatarUploadTokenGetter } from '../api/auth';
import { setAuthHandlers } from '../api/client';
import { secureStorage, appStorage } from '../services/storage';
import {
  persistAvatarLocally,
  removeLocalAvatarFile,
  toDisplayUri,
} from '../utils/avatar';
import type { LoginPayload, RegisterPayload, User, UserStats } from '../types';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;
  stats: UserStats;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  initialize: () => Promise<void>;
  refreshAccessToken: () => Promise<string | null>;
  updateAvatar: (uri: string, mimeType?: string) => Promise<void>;
  loadStats: () => Promise<void>;
}

let initializePromise: Promise<void> | null = null;
let avatarUploadGeneration = 0;

async function applySavedAvatar(user: User): Promise<User> {
  const savedUri = await appStorage.getAvatarUri();
  if (!savedUri) return user;
  const displayUri = toDisplayUri(savedUri);
  return {
    ...user,
    avatar: {
      ...(user.avatar ?? { url: '', localPath: '', _id: '' }),
      url: displayUri,
    },
  };
}

async function clearSession(set: (partial: Partial<AuthState>) => void): Promise<void> {
  await secureStorage.clearTokens();
  await appStorage.clearAvatarUri();
  set({
    user: null,
    accessToken: null,
    refreshToken: null,
    error: null,
    stats: { coursesEnrolled: 0, bookmarksCount: 0, progressPercent: 0 },
  });
}

export const useAuthStore = create<AuthState>((set, get) => {
  const refreshAccessToken = async (): Promise<string | null> => {
    const { refreshToken } = get();
    if (!refreshToken) return null;
    try {
      const tokens = await authApi.refreshToken(refreshToken);
      await secureStorage.setTokens(tokens.accessToken, tokens.refreshToken);
      set({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      });
      return tokens.accessToken;
    } catch {
      await clearSession(set);
      return null;
    }
  };

  setAuthHandlers(
    () => get().accessToken,
    refreshAccessToken,
  );

  setAvatarUploadTokenGetter(() => get().accessToken);

  return {
    user: null,
    accessToken: null,
    refreshToken: null,
    isLoading: false,
    isInitialized: false,
    error: null,
    stats: { coursesEnrolled: 0, bookmarksCount: 0, progressPercent: 0 },

    async initialize() {
      if (get().isInitialized) return;
      if (initializePromise) return initializePromise;

      initializePromise = (async () => {
        set({ isLoading: true, error: null });

        try {
          const { accessToken, refreshToken } = await secureStorage.getTokens();

          if (!accessToken || !refreshToken) {
            return;
          }

          set({ accessToken, refreshToken });

          try {
            const user = await applySavedAvatar(await authApi.getCurrentUser());
            set({ user });
            await get().loadStats();
          } catch {
            const newToken = await refreshAccessToken();
            if (!newToken) return;

            const user = await applySavedAvatar(await authApi.getCurrentUser());
            set({ user });
            await get().loadStats();
          }
        } catch {
          await clearSession(set);
        } finally {
          set({ isInitialized: true, isLoading: false });
          initializePromise = null;
        }
      })();

      return initializePromise;
    },

    async login(payload) {
      set({ isLoading: true, error: null });
      try {
        const data = await authApi.login(payload);
        await secureStorage.setTokens(data.accessToken, data.refreshToken);
        const user = await applySavedAvatar(data.user);
        set({
          user,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          isLoading: false,
          isInitialized: true,
        });
        await get().loadStats();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Login failed';
        set({ error: message, isLoading: false });
        throw err;
      }
    },

    async register(payload) {
      set({ isLoading: true, error: null });
      try {
        await authApi.register(payload);
        set({ isLoading: false });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Registration failed';
        set({ error: message, isLoading: false });
        throw err;
      }
    },

    async logout() {
      try {
        if (get().accessToken) {
          await authApi.logout();
        }
      } catch {}
      await clearSession(set);
      set({ isLoading: false, isInitialized: true });
    },

    refreshAccessToken,

    async updateAvatar(uri, mimeType = 'image/jpeg') {
      const { user } = get();
      if (!user) return;

      const generation = ++avatarUploadGeneration;
      const previousUri = user.avatar?.url;
      const displayUri = await persistAvatarLocally(uri);

      if (generation !== avatarUploadGeneration) return;

      set({
        user: {
          ...user,
          avatar: { ...user.avatar, url: displayUri },
        },
      });
      await appStorage.setAvatarUri(displayUri);

      void authApi
        .uploadAvatar(uri, mimeType)
        .then(() => {
          if (generation !== avatarUploadGeneration) return;
          void removeLocalAvatarFile(previousUri);
        })
        .catch(() => {});
    },

    async loadStats() {
      const [bookmarks, enrolled] = await Promise.all([
        appStorage.getBookmarks(),
        appStorage.getEnrolled(),
      ]);
      const enrolledCount = enrolled.length;
      const progressPercent =
        enrolledCount > 0
          ? Math.min(100, Math.round((enrolledCount / Math.max(bookmarks.length, 1)) * 100))
          : 0;
      set({
        stats: {
          coursesEnrolled: enrolledCount,
          bookmarksCount: bookmarks.length,
          progressPercent,
        },
      });
    },
  };
});
