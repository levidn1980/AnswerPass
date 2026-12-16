// AnswerPass: the AnswerPass web app (web/index.html, packed into html.js) inside a native shell.
import { Linking, StatusBar, useColorScheme } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import html from './html';

const BASE = 'https://answerpass.app/';

export default function App() {
  const dark = useColorScheme() === 'dark';
  const bg = dark ? '#14110f' : '#f6f3ef';
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: bg }}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <WebView
          originWhitelist={['*']}
          source={{ html, baseUrl: BASE }}
          style={{ flex: 1, backgroundColor: bg }}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          bounces={false}
          allowsBackForwardNavigationGestures={false}
          setSupportMultipleWindows={false}
          keyboardDisplayRequiresUserAction={false}
          onShouldStartLoadWithRequest={(req) => {
            const u = req.url || '';
            if (u.startsWith(BASE) || u === 'about:blank' || u.startsWith('data:') || u.startsWith('blob:')) return true;
            Linking.openURL(u).catch(() => {});
            return false;
          }}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
