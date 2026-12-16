import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
} catch {
  // Safe fallback for Expo Go Android where notification module may be restricted
}

export async function registerForPushNotificationsAsync(): Promise<{
  token: string | null;
  statusMessage: string;
}> {
  if (Platform.OS === 'web') {
    return {
      token: null,
      statusMessage: 'Push tokens work on physical Android/iOS devices.',
    };
  }

  try {
    if (Platform.OS === 'android') {
      try {
        await Notifications.setNotificationChannelAsync('expenses', {
          name: 'Expense Approvals',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 200, 120, 200],
          lightColor: '#141413',
        });
      } catch {
        // Expo Go Android (SDK 53+) restricts native channel manager; continue gracefully
      }
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return {
        token: null,
        statusMessage: 'Notification permission not granted yet.',
      };
    }

    if (!Device.isDevice) {
      return {
        token: null,
        statusMessage: 'Local notifications enabled (remote token needs a physical phone).',
      };
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;

    const pushTokenResponse = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    return {
      token: pushTokenResponse.data,
      statusMessage: 'Expo Push Token active and ready for n8n.',
    };
  } catch {
    return {
      token: null,
      statusMessage:
        'Local alerts active. Remote Expo Push tokens on Android require a standalone APK / dev build (Expo Go restricts remote push on SDK 53+).',
    };
  }
}

export async function sendLocalNotificationAsync(title: string, body: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
      },
      trigger: null,
    });
  } catch {
    // Ignore notification errors in Expo Go / unsupported runtimes
  }
}
