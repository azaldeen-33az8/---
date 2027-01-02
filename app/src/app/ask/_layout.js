// "Ask me": the chat list beside the open chat; on narrow screens one at a time.
import { StyleSheet, View } from 'react-native';
import { Slot, usePathname } from 'expo-router';
import { QuestionsProvider } from '../../api';
import { ChatList, Glass, useSideBySide } from '../../components';
import { useTheme } from '../../theme/ThemeProvider';

export default function AskLayout() {
  const { colors } = useTheme();
  const path = usePathname();
  const wide = useSideBySide();
  const home = path === '/ask';
  return (
    <QuestionsProvider>
      <Glass color={colors.card} intensity={20} style={styles.chats}>
        {wide || home ? (
          <View style={wide ? [styles.list, { borderEndColor: colors.glassLine }] : { flex: 1 }}>
            <ChatList currentId={path.split('/')[2]} />
          </View>
        ) : null}
        <View style={[styles.pane, !wide && home && { display: 'none' }]}>
          <Slot />
        </View>
      </Glass>
    </QuestionsProvider>
  );
}

const styles = StyleSheet.create({
  chats: { flex: 1, flexDirection: 'row', minHeight: 0 },
  list: { width: 330, borderEndWidth: 1 },
  pane: { flex: 1, minWidth: 0 },
});
