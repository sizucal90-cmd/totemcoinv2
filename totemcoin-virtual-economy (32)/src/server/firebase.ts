import { initializeApp, getApps, getApp, setLogLevel } from 'firebase/app';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  query,
  where,
  Firestore
} from 'firebase/firestore/lite';
import fs from 'fs';
import path from 'path';

// Silence verbose internal Firebase SDK RPC errors when database is not provisioned
try {
  setLogLevel('silent');
} catch (e) {}

let firebaseApp: any = null;
let firestoreDb: Firestore | null = null;

try {
  const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const rawConfig = fs.readFileSync(configPath, 'utf-8');
    const config = JSON.parse(rawConfig);
    
    if (config && config.projectId) {
      firebaseApp = getApps().length === 0 ? initializeApp(config) : getApp();
      firestoreDb = config.firestoreDatabaseId
        ? getFirestore(firebaseApp, config.firestoreDatabaseId)
        : getFirestore(firebaseApp);
      console.log('✅ Firebase Firestore (Lite) connected successfully. Database ID:', config.firestoreDatabaseId || 'default');
    }
  }
} catch (err) {
  console.error('❌ Failed to initialize Firebase Firestore:', err);
}

export { firestoreDb, doc, getDoc, setDoc, collection, getDocs, query, where };
