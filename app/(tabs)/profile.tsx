import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  View,
  Text,
  Pressable,
  Alert,
  ScrollView,
  ActivityIndicator,
  Switch,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ProfileAvatar } from '../../src/components/ProfileAvatar';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/stores/authStore';
import {
  usePreferencesStore,
  syncNotificationToggleWithOs,
} from '../../src/stores/preferencesStore';
import { OfflineBanner } from '../../src/components/OfflineBanner';
import { Screen } from '../../src/components/Screen';
import { useNetwork } from '../../src/hooks/useNetwork';
import { useOrientation } from '../../src/hooks/useOrientation';

export default function ProfileScreen() {
  const user = useAuthStore((s) => s.user);
  const stats = useAuthStore((s) => s.stats);
  const logout = useAuthStore((s) => s.logout);
  const updateAvatar = useAuthStore((s) => s.updateAvatar);
  const loadStats = useAuthStore((s) => s.loadStats);
  const avatarUrl = useAuthStore((s) => s.user?.avatar?.url);
  const [avatarUpdating, setAvatarUpdating] = useState(false);
  const notificationsEnabled = usePreferencesStore((s) => s.notificationsEnabled);
  const setNotificationsEnabled = usePreferencesStore((s) => s.setNotificationsEnabled);
  const [togglingNotifications, setTogglingNotifications] = useState(false);
  const { isConnected } = useNetwork();
  const { isLandscape, horizontalPadding } = useOrientation();

  const handleNotificationsToggle = useCallback(
    async (value: boolean) => {
      if (togglingNotifications) return;
      setTogglingNotifications(true);
      try {
        const result = await setNotificationsEnabled(value);
        if (!result.ok && result.reason === 'permission_denied') {
          Alert.alert(
            'Notifications disabled',
            'Allow notifications in system settings to receive learning reminders.',
          );
        }
      } finally {
        setTogglingNotifications(false);
      }
    },
    [setNotificationsEnabled, togglingNotifications],
  );

  const pickImage = useCallback(async () => {
    if (avatarUpdating) return;

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow photo library access to update avatar.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setAvatarUpdating(true);
      try {
        await updateAvatar(asset.uri, asset.mimeType ?? 'image/jpeg');
        Alert.alert('Success', 'Profile picture updated.');
      } catch {
        Alert.alert('Error', 'Could not update profile picture. Please try again.');
      } finally {
        setAvatarUpdating(false);
      }
    }
  }, [avatarUpdating, updateAvatar]);

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  useFocusEffect(
    useCallback(() => {
      loadStats();
      void syncNotificationToggleWithOs();
    }, [loadStats]),
  );

  if (!user) return null;

  const headerSection = (
    <View
      className="items-center bg-primary-600 px-6 pb-8 pt-12"
      style={isLandscape ? { flex: 1, justifyContent: 'center' } : undefined}
    >
      <Pressable onPress={pickImage} disabled={avatarUpdating} className="relative">
        <ProfileAvatar uri={avatarUrl} size={isLandscape ? 120 : 96} />
        {avatarUpdating ? (
          <View
            className="absolute inset-0 items-center justify-center rounded-full bg-black/40"
            style={{
              width: isLandscape ? 120 : 96,
              height: isLandscape ? 120 : 96,
              borderRadius: isLandscape ? 60 : 48,
            }}
          >
            <ActivityIndicator color="#fff" />
          </View>
        ) : null}
        <View className="absolute bottom-0 right-0 rounded-full bg-white p-1.5">
          <Ionicons name="camera" size={18} color="#4f46e5" />
        </View>
      </Pressable>
      <Text className="mt-4 text-xl font-bold text-white">{user.username}</Text>
      <Text className="text-primary-100">{user.email}</Text>
    </View>
  );

  const bodyContent = (
    <>
      <View
        className={`${isLandscape ? 'mt-4' : '-mt-4'} flex-row rounded-2xl bg-white p-4 shadow-sm`}
        style={{ marginHorizontal: isLandscape ? horizontalPadding : 16 }}
      >
        <StatBox label="Enrolled" value={String(stats.coursesEnrolled)} />
        <StatBox label="Bookmarks" value={String(stats.bookmarksCount)} />
        <StatBox label="Progress" value={`${stats.progressPercent}%`} />
      </View>

      <View
        className="mt-6 rounded-2xl bg-white p-4 shadow-sm"
        style={{ marginHorizontal: isLandscape ? horizontalPadding : 16 }}
      >
        <Text className="mb-3 text-sm font-semibold uppercase text-slate-400">
          Preferences
        </Text>
        <View className="flex-row items-center justify-between py-3">
          <Text className="text-slate-800">Push notifications</Text>
          <Switch
            value={notificationsEnabled}
            onValueChange={handleNotificationsToggle}
            disabled={togglingNotifications}
            trackColor={{ false: '#cbd5e1', true: '#a5b4fc' }}
            thumbColor={notificationsEnabled ? '#4f46e5' : '#f8fafc'}
          />
        </View>
      </View>

      <Pressable
        onPress={handleLogout}
        className="mt-8 flex-row items-center justify-center rounded-xl border border-red-200 bg-red-50 py-4"
        style={{ marginHorizontal: isLandscape ? horizontalPadding : 16, marginBottom: 32 }}
      >
        <Ionicons name="log-out-outline" size={20} color="#dc2626" />
        <Text className="ml-2 font-semibold text-red-600">Sign Out</Text>
      </Pressable>
    </>
  );

  return (
    <Screen edges={['left', 'right']}>
      <OfflineBanner visible={!isConnected} />
      {isLandscape ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ width: '38%', minWidth: 280, maxWidth: 400 }}>{headerSection}</View>
          <ScrollView className="flex-1 bg-slate-50" contentContainerStyle={{ paddingTop: 16 }}>
            {bodyContent}
          </ScrollView>
        </View>
      ) : (
        <ScrollView className="flex-1 bg-slate-50">
          {headerSection}
          {bodyContent}
        </ScrollView>
      )}
    </Screen>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 items-center border-r border-slate-100 last:border-r-0">
      <Text className="text-2xl font-bold text-primary-600">{value}</Text>
      <Text className="mt-1 text-xs text-slate-500">{label}</Text>
    </View>
  );
}
