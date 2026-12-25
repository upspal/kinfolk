import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from './api';

const KEY = 'kinfolk.push';
if (Platform.OS !== 'web') Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});
export const pushSupported = Platform.OS !== 'web' && Device.isDevice && Boolean(Constants.expoConfig?.extra?.eas?.projectId);
export const pushEnabled = async () => Boolean(await AsyncStorage.getItem(KEY));

/** Asked only when the person taps "Turn on", never at launch. */
export async function enablePush(): Promise<boolean> {
  if (!pushSupported) return false;
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Family', importance: Notifications.AndroidImportance.DEFAULT });
  if (!(await Notifications.requestPermissionsAsync()).granted) return false;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId: Constants.expoConfig!.extra!.eas.projectId })).data;
  await api.registerPush(token);
  await AsyncStorage.setItem(KEY, token);
  return true;
}
export async function disablePush() {
  const token = await AsyncStorage.getItem(KEY);
  if (token) { await api.unregisterPush(token).catch(() => {}); await AsyncStorage.removeItem(KEY); }
}
