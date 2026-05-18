import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { appStorage } from './storage';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const BOOKMARK_MILESTONE = 5;

const CHANNELS = {
  DEFAULT: 'default',
  MILESTONES: 'milestones',
} as const;

let channelsReady = false;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

async function getAppNotificationPreference(): Promise<boolean> {
  const prefs = await appStorage.getPreferences<{ notificationsEnabled?: boolean }>();
  return prefs?.notificationsEnabled !== false;
}

export async function ensureNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsReady) return;

  await Notifications.setNotificationChannelAsync(CHANNELS.DEFAULT, {
    name: 'General',
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 250],
  });

  await Notifications.setNotificationChannelAsync(CHANNELS.MILESTONES, {
    name: 'Learning milestones',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    enableVibrate: true,
    sound: 'default',
  });

  channelsReady = true;
}

export async function requestNotificationPermissions(): Promise<boolean> {
  await ensureNotificationChannels();

  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;

  const { status } = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });

  return status === 'granted';
}

export async function hasOsNotificationPermission(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted';
}

export async function areNotificationsEnabled(): Promise<boolean> {
  const appEnabled = await getAppNotificationPreference();
  if (!appEnabled) return false;
  return hasOsNotificationPermission();
}

export async function cancelAllAppNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.dismissAllNotificationsAsync();
}

export async function showBookmarkMilestoneNotification(count: number): Promise<boolean> {
  if (count < BOOKMARK_MILESTONE) return false;

  const appEnabled = await getAppNotificationPreference();
  if (!appEnabled) return false;

  await ensureNotificationChannels();

  if (!(await hasOsNotificationPermission())) {
    return false;
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Learning streak building!',
      body: `You've bookmarked ${count} courses. Keep exploring!`,
      data: { type: 'bookmark_milestone', count },
      sound: 'default',
      priority: Notifications.AndroidNotificationPriority.HIGH,
      ...(Platform.OS === 'android'
        ? { channelId: CHANNELS.MILESTONES }
        : {}),
    },
    trigger: null,
  });

  return true;
}

export async function maybeNotifyBookmarkMilestone(
  previousCount: number,
  nextCount: number,
): Promise<void> {
  const crossedMilestone =
    previousCount < BOOKMARK_MILESTONE && nextCount >= BOOKMARK_MILESTONE;

  if (!crossedMilestone) return;

  const alreadyNotified = await appStorage.getBookmarkNotified();
  if (alreadyNotified) return;

  const sent = await showBookmarkMilestoneNotification(nextCount);
  if (sent) {
    await appStorage.setBookmarkNotified(true);
  }
}

export async function checkStoredBookmarkMilestone(): Promise<void> {
  const appEnabled = await getAppNotificationPreference();
  if (!appEnabled) return;

  const bookmarks = await appStorage.getBookmarks();
  if (bookmarks.length < BOOKMARK_MILESTONE) return;

  const alreadyNotified = await appStorage.getBookmarkNotified();
  if (alreadyNotified) return;

  const sent = await showBookmarkMilestoneNotification(bookmarks.length);
  if (sent) {
    await appStorage.setBookmarkNotified(true);
  }
}

export async function resetBookmarkMilestoneIfNeeded(nextCount: number): Promise<void> {
  if (nextCount < BOOKMARK_MILESTONE) {
    await appStorage.setBookmarkNotified(false);
  }
}

export async function scheduleInactivityReminder(): Promise<void> {
  const enabled = await areNotificationsEnabled();
  if (!enabled) return;

  await ensureNotificationChannels();

  const lastOpen = await appStorage.getLastOpen();
  const now = Date.now();

  if (lastOpen && now - lastOpen < TWENTY_FOUR_HOURS_MS) {
    return;
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Continue your learning journey',
      body: "It's been a while! Check out new courses waiting for you.",
      data: { type: 'inactivity_reminder' },
      ...(Platform.OS === 'android' ? { channelId: CHANNELS.DEFAULT } : {}),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      repeats: false,
      ...(Platform.OS === 'android' ? { channelId: CHANNELS.DEFAULT } : {}),
    },
  });
}

export async function registerBackgroundReminder(): Promise<void> {
  const enabled = await areNotificationsEnabled();
  if (!enabled) return;

  await ensureNotificationChannels();

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Daily learning reminder',
      body: 'Pick up where you left off — new courses are available!',
      data: { type: 'daily_reminder' },
      ...(Platform.OS === 'android' ? { channelId: CHANNELS.DEFAULT } : {}),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: TWENTY_FOUR_HOURS_MS / 1000,
      repeats: true,
      ...(Platform.OS === 'android' ? { channelId: CHANNELS.DEFAULT } : {}),
    },
  });
}

export async function trackAppOpen(): Promise<void> {
  const lastOpen = await appStorage.getLastOpen();
  const now = Date.now();
  await appStorage.setLastOpen(now);

  if (lastOpen && now - lastOpen >= TWENTY_FOUR_HOURS_MS) {
    await scheduleInactivityReminder();
  }
}
