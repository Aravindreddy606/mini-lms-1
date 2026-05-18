import { useEffect, useRef } from 'react';
import { View, type ImageStyle, type StyleProp } from 'react-native';
import { Image } from 'expo-image';

interface ProfileAvatarProps {
  uri?: string | null;
  size?: number;
  style?: StyleProp<ImageStyle>;
}

const PLACEHOLDER_COLOR = '#c7d2fe';

export function ProfileAvatar({ uri, size = 96, style }: ProfileAvatarProps) {
  const dimension = { width: size, height: size, borderRadius: size / 2 };
  const lastUriRef = useRef<string | null>(null);

  useEffect(() => {
    if (uri) {
      lastUriRef.current = uri;
    }
  }, [uri]);

  const displayUri = uri ?? lastUriRef.current;

  if (!displayUri) {
    return (
      <View
        style={[
          dimension,
          { backgroundColor: PLACEHOLDER_COLOR, borderWidth: 4, borderColor: '#fff' },
        ]}
      />
    );
  }

  return (
    <Image
      source={{ uri: displayUri }}
      style={[
        dimension,
        { borderWidth: 4, borderColor: '#fff', backgroundColor: PLACEHOLDER_COLOR },
        style,
      ]}
      contentFit="cover"
      cachePolicy="memory-disk"
      transition={0}
    />
  );
}
