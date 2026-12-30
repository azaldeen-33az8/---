import { Redirect, useLocalSearchParams } from 'expo-router';

/** /login can be shared or bookmarked: it opens the login panel on the landing page (src/app/index.js). */
export default function Login() {
  const { next } = useLocalSearchParams();
  return <Redirect href={{ pathname: '/', params: { login: '1', ...(typeof next === 'string' ? { next } : {}) } }} />;
}
