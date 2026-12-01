import { useEffect, useState, type ReactNode } from 'react';
import {
  Image,
  Platform,
  View,
  type ImageStyle,
  type StyleProp,
} from 'react-native';

interface AuthenticatedImageProps {
  uri: string;
  accessToken: string;
  accessibilityLabel: string;
  style: StyleProp<ImageStyle>;
  fallback: ReactNode;
}

export function AuthenticatedImage({
  uri,
  accessToken,
  accessibilityLabel,
  style,
  fallback,
}: AuthenticatedImageProps) {
  const [webUri, setWebUri] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') {
      return;
    }

    const controller = new AbortController();
    let objectUrl: string | null = null;
    fetch(uri, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error('The student photo could not be loaded.');
        }
        return response.blob();
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        setWebUri(objectUrl);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setWebUri(null);
        }
      });

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [accessToken, uri]);

  if (Platform.OS === 'web') {
    return webUri ? (
      <Image
        accessibilityLabel={accessibilityLabel}
        source={{ uri: webUri }}
        style={style}
      />
    ) : (
      <View accessibilityLabel={accessibilityLabel}>{fallback}</View>
    );
  }

  return (
    <Image
      accessibilityLabel={accessibilityLabel}
      source={{
        uri,
        headers: { Authorization: `Bearer ${accessToken}` },
      }}
      style={style}
    />
  );
}
