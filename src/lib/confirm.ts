import { Alert, Platform } from 'react-native';

/** Says something that must not be missed. */
export function tell(title: string, message: string) {
  if (Platform.OS === 'web') globalThis.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}
export const notSaved = () => tell('That wasn’t saved', 'Try again. If it keeps happening, check that your phone has free space.');

/** Asks back before a run is saved that is most likely a typing mistake. `odd` comes from `oddRun`. */
export const isRunRight = async (odd: string | null | undefined): Promise<boolean> => !odd || confirm('Is this right?', `${odd} It would count for your records, your level and your plan.`, 'Save it');

/** Asks before something that cannot be undone. Resolves to true when confirmed. */
export function confirm(title: string, message: string, action: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: action, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
