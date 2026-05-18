import '../global.css';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { useAuthStore } from '../src/stores/authStore';
import { useCourseStore } from '../src/stores/courseStore';
import {
  usePreferencesStore,
  syncNotificationToggleWithOs,
} from '../src/stores/preferencesStore';
import {
  requestNotificationPermissions,
  registerBackgroundReminder,
  trackAppOpen,
  ensureNotificationChannels,
  checkStoredBookmarkMilestone,
} from '../src/services/notifications';

async function setupNotifications(): Promise<void> {
  try {
    await ensureNotificationChannels();
    await requestNotificationPermissions();
    await checkStoredBookmarkMilestone();
    await registerBackgroundReminder();
    await trackAppOpen();
  } catch {}
}

export default function RootLayout() {
  const initialize = useAuthStore((s) => s.initialize);
  const hydrateCourses = useCourseStore((s) => s.hydrate);
  const hydratePrefs = usePreferencesStore((s) => s.hydrate);

  useEffect(() => {
    const init = async () => {
      try {
        await Promise.all([hydrateCourses(), hydratePrefs()]);
        await syncNotificationToggleWithOs();
      } catch {}
      await initialize();
      void setupNotifications();
    };
    void init();
  }, [initialize, hydrateCourses, hydratePrefs]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ErrorBoundary>
          <StatusBar style="auto" />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="course/[id]"
              options={{ headerShown: true, title: 'Course Details' }}
            />
            <Stack.Screen
              name="webview/[id]"
              options={{ headerShown: true, title: 'Course Content' }}
            />
          </Stack>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
