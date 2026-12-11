import { StyleSheet, View } from 'react-native';
import { Button, Icon, Txt } from '../components';
import { useLang } from '../i18n';
import { useTheme } from '../theme/ThemeProvider';
import { fileUrl } from '../api';
import { space } from '../theme/tokens';
import { downloadFile } from './download';

const ITEMS = [
  { key: 'pptx', label: 'dlSlides', icon: 'slides' },
  { key: 'pdfEn', label: 'dlPdfEn', icon: 'file' },
  { key: 'pdfAr', label: 'dlPdfAr', icon: 'file' },
];

/** Downloads section: three buttons (PPTX AR+EN, PDF English, PDF Arabic). Disabled + "Not available yet" when missing. */
export function Downloads({ files, stacked = false }) {
  const { t } = useLang();
  const { colors } = useTheme();
  return (
    <View style={styles.wrap} nativeID="downloads">
      <View style={styles.head}>
        <Icon name="download" size={22} color={colors.accent} strokeWidth={1.9} />
        <Txt variant="h2" accessibilityRole="header" aria-level={2}>
          {t('downloads')}
        </Txt>
      </View>
      <View style={[styles.row, stacked && { flexDirection: 'column' }]}>
        {ITEMS.map((it) => {
          const url = fileUrl(files?.[it.key]);
          return (
            <View key={it.key} style={stacked ? null : styles.cell}>
            <Button
              title={t(it.label)}
              icon={it.icon}
              iconEnd={url ? 'download' : undefined}
              variant="secondary"
              disabled={!url}
              hint={url ? undefined : t('dlMissing')}
              onPress={() => downloadFile(url)}
              testID={`download-${it.key}`}
            />
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  cell: { flexGrow: 1, flexBasis: 220 },
});
