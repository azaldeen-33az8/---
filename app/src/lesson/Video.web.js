import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLang } from '../i18n';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/tokens';
import { VideoHeading, styles, videoSrc } from './videoShared';

/**
 * Web: the animated explainer (narrated HTML player from the Study Hub) embedded in an iframe.
 * The page posts { hubVideoHeight } so the frame grows to fit without a scrollbar.
 * Nothing is rendered when the chapter has no video.
 */
export function Video({ video }) {
  const { t, lang } = useLang();
  const { colors } = useTheme();
  const ref = useRef(null);
  const [height, setHeight] = useState(560);
  const src = videoSrc(video, lang);

  useEffect(() => {
    const onMsg = (e) => {
      const h = e.data && e.data.hubVideoHeight;
      if (ref.current && e.source === ref.current.contentWindow && Number.isFinite(h) && h > 100) setHeight(Math.ceil(h));
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  if (!src) return null;
  return (
    <View style={styles.wrap} nativeID="video">
      <VideoHeading />
      <View style={{ borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.glassLine }}>
        <iframe
          ref={ref}
          key={src}
          src={src}
          title={t('video')}
          allow="fullscreen; autoplay"
          allowFullScreen
          loading="lazy"
          style={{ width: '100%', height, border: 0, display: 'block', background: '#fff' }}
          data-testid="video-frame"
        />
      </View>
    </View>
  );
}
