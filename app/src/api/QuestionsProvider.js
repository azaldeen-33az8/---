import { createContext, useContext } from 'react';
import { usePathname } from 'expo-router';
import { getQuestions } from './client';
import { useFetch } from './useFetch';
import { useUnread } from './UnreadProvider';

const QuestionsContext = createContext({ data: null, error: null, retry() {} });

/** The chat list, shared by the list itself and the open chat. Read again on every page change and when the red number changes. */
export function QuestionsProvider({ children }) {
  const { unread } = useUnread();
  const path = usePathname();
  const value = useFetch((signal) => getQuestions({ signal }), [unread, path]);
  return <QuestionsContext.Provider value={value}>{children}</QuestionsContext.Provider>;
}

/** { data: { items, leftToday } | null, error, retry } */
export const useQuestions = () => useContext(QuestionsContext);
