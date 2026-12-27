// AnswerPass: the AnswerPass web app (web/index.html, packed into html.js) inside a native shell.
// The web app talks to this shell with window.ReactNativeWebView.postMessage:
//   {t:'haptic', k:'sel'|'tap'|'ok'|'err'}      -> iOS haptic feedback
//   {t:'file', name, mime, data}                 -> writes a file and opens the iOS share sheet
//   {t:'pdf', name, html}                        -> renders a PDF and opens the iOS share sheet
//   {t:'store', data}                            -> keeps the app's data in a file (read back at the next launch)
//   {t:'screen', v}                              -> which screen is open (ads stay off the student screens)
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, StatusBar, View, useColorScheme } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { File, Paths } from 'expo-file-system';
import html from './html';
import mobileAds, {
  AdEventType,
  AdsConsent,
  AppOpenAd,
  BannerAd,
  BannerAdSize,
  InterstitialAd,
  MaxAdContentRating,
  TestIds,
} from 'react-native-google-mobile-ads';

// ---- Ads (Google AdMob) ----
// Ad unit IDs from AdMob. If one is left empty, Google's test ad is shown instead.
const AD_UNITS = {
  appOpen: 'ca-app-pub-3986633967125744/1413267245',
  interstitial: 'ca-app-pub-3986633967125744/8311728419',
  banner: 'ca-app-pub-3986633967125744/2155861096',
};
const unit = (k, test) => AD_UNITS[k] || test;
// Ads never show on screens that students or guests use.
const STUDENT_SCREENS = ['kiosk', 'present', 'respond'];
const SESSION_GAP = 30 * 60 * 1000; // back after 30 minutes away = a new session
const OPEN_AD_WAIT = 6000; // at launch, show the opening ad only if it is ready within 6 seconds
const AD_GAP = 60 * 1000; // at least a minute between two full-screen ads
const REQUEST = { requestNonPersonalizedAdsOnly: true }; // no tracking, so no tracking prompt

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

  // ---- ads state ----
  const [adsOk, setAdsOk] = useState(false);
  const [screen, setScreen] = useState('home');
  const ads = useRef({
    screen: 'home',
    openShown: false,
    interShown: false,
    lastFull: 0,
    sessionStart: Date.now(),
    background: 0,
    full: false,
    open: null,
    openReady: false,
    inter: null,
    interReady: false,
  }).current;
  const studentScreen = (v) => STUDENT_SCREENS.includes(v);

  const loadOpen = () => {
    const ad = AppOpenAd.createForAdRequest(unit('appOpen', TestIds.APP_OPEN), REQUEST);
    ads.open = ad;
    ads.openReady = false;
    ad.addAdEventListener(AdEventType.LOADED, () => {
      ads.openReady = true;
      // at the start of a session, show it if it came quickly and nobody is answering
      if (!ads.openShown && Date.now() - ads.sessionStart < OPEN_AD_WAIT) showOpen();
    });
    ad.addAdEventListener(AdEventType.CLOSED, () => {
      ads.full = false;
      loadOpen();
    });
    ad.addAdEventListener(AdEventType.ERROR, () => {
      ads.full = false;
      ads.openReady = false;
    });
    ad.load();
  };
  const showOpen = () => {
    if (!ads.open || !ads.openReady || ads.openShown || ads.full || studentScreen(ads.screen)) return;
    ads.openShown = true;
    ads.full = true;
    ads.lastFull = Date.now();
    ads.open.show().catch(() => (ads.full = false));
  };

  const loadInter = () => {
    const ad = InterstitialAd.createForAdRequest(unit('interstitial', TestIds.INTERSTITIAL), REQUEST);
    ads.inter = ad;
    ads.interReady = false;
    ad.addAdEventListener(AdEventType.LOADED, () => (ads.interReady = true));
    ad.addAdEventListener(AdEventType.CLOSED, () => {
      ads.full = false;
      loadInter();
    });
    ad.addAdEventListener(AdEventType.ERROR, () => {
      ads.full = false;
      ads.interReady = false;
    });
    ad.load();
  };
  // one interstitial a session, at a natural break: back on My forms after a form or after kiosk mode
  const adBreak = () => {
    if (!ads.inter || !ads.interReady || ads.interShown || ads.full) return;
    if (Date.now() - ads.lastFull < AD_GAP) return;
    ads.interShown = true;
    ads.full = true;
    ads.lastFull = Date.now();
    ads.inter.show().catch(() => (ads.full = false));
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        // asks for consent only where the law needs it (EU, UK, Switzerland)
        const consent = await AdsConsent.gatherConsent().catch(() => null);
        if (consent && consent.canRequestAds === false) return;
        await mobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.G });
        await mobileAds().initialize();
        if (!alive) return;
        setAdsOk(true);
        loadOpen();
        loadInter();
      } catch {
        // no ads if anything goes wrong: the app keeps working
      }
    })();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') ads.background = Date.now();
      if (st === 'active' && ads.background && Date.now() - ads.background > SESSION_GAP && !ads.full) {
        ads.openShown = false;
        ads.interShown = false;
        ads.sessionStart = Date.now();
        if (ads.openReady) showOpen();
        else if (ads.open) loadOpen();
      }
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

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
      if (m.t === 'screen') {
        const prev = ads.screen;
        ads.screen = m.v;
        setScreen(m.v);
        if (m.v === 'home' && ['ed', 'class', ...STUDENT_SCREENS].includes(prev)) adBreak();
      } else if (m.t === 'store') {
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
        {adsOk && !studentScreen(screen) ? (
          <View style={{ alignItems: 'center', backgroundColor: bg }}>
            <BannerAd
              unitId={unit('banner', TestIds.ADAPTIVE_BANNER)}
              size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
              requestOptions={REQUEST}
            />
          </View>
        ) : null}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
