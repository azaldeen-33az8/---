import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';

/** Native: open the file URL in the in-app browser (which offers download/share); fall back to the system browser. */
export async function downloadFile(url) {
  if (!url) return;
  try {
    await WebBrowser.openBrowserAsync(url);
  } catch {
    await Linking.openURL(url);
  }
}
