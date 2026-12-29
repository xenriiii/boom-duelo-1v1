import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getDatabase, ref, onValue, type Database } from 'firebase/database';

const PLACEHOLDER_PATTERNS = [
  'your_',
  'your-',
  'tu_',
  'tu-',
  'placeholder',
  'example',
  'change_me',
  'replace_me',
  'xxxx',
];

function isRealEnvValue(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  const lower = trimmed.toLowerCase();
  return !PLACEHOLDER_PATTERNS.some((pattern) => lower.includes(pattern));
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

const hasValidUrl =
  isRealEnvValue(firebaseConfig.databaseURL) &&
  /^https?:\/\//i.test(firebaseConfig.databaseURL!.trim());

export const isFirebaseConfigured: boolean =
  isRealEnvValue(firebaseConfig.apiKey) && hasValidUrl;

let app: FirebaseApp | null = null;
let database: Database | null = null;
let serverTimeOffset = 0;

if (isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    database = getDatabase(app);

    const offsetRef = ref(database, '.info/serverTimeOffset');
    onValue(
      offsetRef,
      (snapshot) => {
        const val = snapshot.val();
        if (typeof val === 'number' && Number.isFinite(val)) {
          serverTimeOffset = val;
        }
      },
      (error) => {
        console.warn('[Firebase] No se pudo sincronizar serverTimeOffset:', error);
      }
    );
  } catch (error) {
    console.error('[Firebase] Error al inicializar Firebase:', error);
    app = null;
    database = null;
  }
}

export const db: Database | null = database;

export function getServerTimeOffset(): number {
  return serverTimeOffset;
}

export function getServerNow(): number {
  return Date.now() + serverTimeOffset;
}
