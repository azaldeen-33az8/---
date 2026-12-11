import { View } from 'react-native';
import { Button } from '../components';
import { useLang } from '../i18n';
import { downloadFile } from './download';
import { VideoHeading, styles, videoSrc } from './videoShared';

/** Native: the animated explainer (narrated HTML player) opens in the in-app browser. Nothing when the chapter has none. */
export function Video({ video }) {
  const { t, lang } = useLang();
  const src = videoSrc(video, lang);
  if (!src) return null;
  return (
    <View style={styles.wrap} nativeID="video">
      <VideoHeading />
      <Button title={t('videoOpen')} icon="video" variant="secondary" onPress={() => downloadFile(src)} testID="video-open" />
    </View>
  );
}
