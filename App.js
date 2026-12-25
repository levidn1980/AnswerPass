// AnswerPass: the AnswerPass web app (web/index.html, packed into html.js) inside a native shell.
// The web app talks to this shell with window.ReactNativeWebView.postMessage:
//   {t:'haptic', k:'sel'|'tap'|'ok'|'err'}      -> iOS haptic feedback
//   {t:'file', name, mime, data}                 -> writes a file and opens the iOS share sheet
//   {t:'pdf', name, html}                        -> renders a PDF and opens the iOS share sheet
//   {t:'store', data}                            -> keeps the app's data in a file (read back at the next launch)
import { useRef, useState } from 'react';
import { Linking, StatusBar, useColorScheme } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { File, Paths } from 'expo-file-system';
import html from './html';

const BASE = 'https://answerpass.app/';
const UTI = {
  'text/csv': 'public.comma-separated-values-text',
  'text/plain': 'public.plain-text',
  'application/pdf': 'com.adobe.pdf',
};

function safeName(name) {
  return String(name || 'AnswerPass').replace(/[^\w.\- ]+/g, '').slice(0, 80) || 'AnswerPass';
}

function freshFile(name) {
  const f = new File(Paths.cache, safeName(name));
  if (f.exists) f.delete();
  return f;
}

async function share(uri, mime, title) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available');
  await Sharing.shareAsync(uri, { mimeType: mime, UTI: UTI[mime], dialogTitle: title });
}

// The web app's data also lives in a file of the app's own, because the WebView's storage can lose
// the last change when the app is closed right after it.
const storeFile = () => new File(Paths.document, 'answerpass-data.json');
function readStore() {
  try {
    const f = storeFile();
    return f.exists ? f.textSync() : null;
  } catch {
    return null;
  }
}
async function writeStore(data) {
  const f = storeFile();
  if (!f.exists) f.create();
  if (typeof f.writeSync === 'function') f.writeSync(String(data));
  else await f.write(String(data));
}

function haptic(k) {
  if (k === 'ok') return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  if (k === 'err') return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  if (k === 'tap') return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  return Haptics.selectionAsync();
}

export default function App() {
  const web = useRef(null);
  const [saved] = useState(readStore);
  const dark = useColorScheme() === 'dark';
  const bg = dark ? '#121019' : '#f6f4fb';

  const toast = (m) =>
    web.current?.injectJavaScript(
      `window.__apNative&&window.__apNative(${JSON.stringify({ t: 'toast', m })});true;`
    );

  const onMessage = async (e) => {
    let m;
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    try {
      if (m.t === 'store') {
        await writeStore(m.data);
      } else if (m.t === 'haptic') {
        await haptic(m.k);
      } else if (m.t === 'file') {
        const f = freshFile(m.name);
        f.create();
        f.write(String(m.data ?? ''));
        await share(f.uri, m.mime || 'text/plain', m.name);
      } else if (m.t === 'pdf') {
        const { uri } = await Print.printToFileAsync({ html: m.html });
        let out = uri;
        try {
          const dest = freshFile(m.name);
          new File(uri).copy(dest);
          out = dest.uri;
        } catch {
          // keep the generated name if the copy fails
        }
        await share(out, 'application/pdf', m.name);
      }
    } catch (err) {
      if (m.t === 'store') toast('Could not save your data on this iPhone.');
      else if (m.t !== 'haptic') toast('Could not save the file. Please try again.');
    }
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: bg }}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <WebView
          ref={web}
          originWhitelist={['*']}
          source={{ html, baseUrl: BASE }}
          style={{ flex: 1, backgroundColor: bg }}
          injectedJavaScriptBeforeContentLoaded={`window.AP_NATIVE=true;window.AP_STORE=${JSON.stringify(saved)};true;`}
          onMessage={onMessage}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          // feel like a native app: no rubber-band bounce, no zoom, no link previews
          bounces={false}
          overScrollMode="never"
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          allowsLinkPreview={false}
          dataDetectorTypes="none"
          textZoom={100}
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
