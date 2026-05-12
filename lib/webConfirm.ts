import { Alert, Platform } from 'react-native';

export interface ConfirmOption {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void | Promise<void>;
}

/**
 * Cross-platform confirm. On native, mirrors Alert.alert (which works).
 * On web, Alert.alert button callbacks silently no-op on Pressable taps
 * (react-native-web quirk), so we fall back to window.confirm + a manual
 * branch on yes/no. For destructive flows, the destructive button is the
 * "OK" path.
 */
export function confirmAction(title: string, message: string, options: ConfirmOption[]): void {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, options as Parameters<typeof Alert.alert>[2]);
    return;
  }
  const affirmative = options.find((o) => o.style !== 'cancel') ?? options[options.length - 1];
  const cancel = options.find((o) => o.style === 'cancel');
  // eslint-disable-next-line no-alert
  const ok = window.confirm(`${title}\n\n${message}`);
  if (ok) {
    void affirmative?.onPress?.();
  } else {
    void cancel?.onPress?.();
  }
}
