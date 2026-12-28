import { Camera } from 'expo-camera';

/** Asks for the camera, once they pressed the button for it. `settings`: only the phone's own settings can allow it now. */
export async function askForCamera(): Promise<'yes' | 'no' | 'settings'> {
  const { granted, canAskAgain } = await Camera.requestCameraPermissionsAsync();
  return granted ? 'yes' : canAskAgain ? 'no' : 'settings';
}
