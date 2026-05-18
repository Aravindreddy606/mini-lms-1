import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

const PLACEHOLDER_PATTERN = /placeholder|dummyimage|via\.placeholder/i;
const LOCAL_AVATAR_PREFIX = 'profile-avatar';

export function isUsableRemoteAvatarUrl(url: string | undefined): boolean {
  if (!url) return false;
  if (!url.startsWith('http')) return false;
  return !PLACEHOLDER_PATTERN.test(url);
}

export function toDisplayUri(uri: string): string {
  if (uri.startsWith('http')) return uri;
  if (uri.startsWith('file://') || uri.startsWith('content://')) return uri;
  return Platform.OS === 'android' ? `file://${uri}` : uri;
}

function toFilePath(displayUri: string): string {
  const withoutQuery = displayUri.split('?')[0];
  return withoutQuery.startsWith('file://')
    ? withoutQuery.replace('file://', '')
    : withoutQuery;
}

export function isLocalAvatarUri(uri: string | undefined): boolean {
  if (!uri) return false;
  const path = toFilePath(uri);
  const dir = FileSystem.documentDirectory?.replace('file://', '') ?? '';
  return path.includes(LOCAL_AVATAR_PREFIX) && (!dir || path.startsWith(dir));
}

export async function removeLocalAvatarFile(displayUri: string | undefined): Promise<void> {
  if (!displayUri || !isLocalAvatarUri(displayUri)) return;
  try {
    const path = toFilePath(displayUri);
    const info = await FileSystem.getInfoAsync(path);
    if (info.exists) {
      await FileSystem.deleteAsync(path, { idempotent: true });
    }
  } catch {}
}

export async function persistAvatarLocally(sourceUri: string): Promise<string> {
  const dest = `${FileSystem.documentDirectory}${LOCAL_AVATAR_PREFIX}-${Date.now()}.jpg`;
  try {
    await FileSystem.copyAsync({ from: sourceUri, to: dest });
    return toDisplayUri(dest);
  } catch {
    return toDisplayUri(sourceUri);
  }
}

export function getPersistedAvatarPath(): string {
  return `${FileSystem.documentDirectory}${LOCAL_AVATAR_PREFIX}.jpg`;
}
