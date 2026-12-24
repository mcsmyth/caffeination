'use strict';

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '..', '..');

const readJsonIfPresent = (filePath) => {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
};

const loadPublicFirebaseConfig = () => {
  const fromEnv = {
    apiKey: process.env.FIREBASE_WEB_API_KEY || '',
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || '',
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    appId: process.env.FIREBASE_APP_ID || '',
    firestoreDatabaseId: process.env.FIRESTORE_DATABASE_ID || '',
  };

  const fileConfig =
    readJsonIfPresent(path.join(ROOT_DIR, 'firebase-applet-config.json')) ||
    readJsonIfPresent(path.join(ROOT_DIR, 'src', 'firebase', 'firebase-applet-config.json')) ||
    {};

  return {
    apiKey: fromEnv.apiKey || fileConfig.apiKey || '',
    authDomain: fromEnv.authDomain || fileConfig.authDomain || '',
    projectId: fromEnv.projectId || fileConfig.projectId || '',
    appId: fromEnv.appId || fileConfig.appId || '',
    firestoreDatabaseId: fromEnv.firestoreDatabaseId || fileConfig.firestoreDatabaseId || '',
  };
};

const parseServiceAccount = () => {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.client_email && parsed.private_key) return parsed;
  } catch {
    return null;
  }
  return null;
};

const hasAdminCredentials = () =>
  Boolean(
    parseServiceAccount() ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      process.env.K_SERVICE
  );

let cached = null;

const getAdminServices = () => {
  if (cached) return cached;
  if (!hasAdminCredentials()) {
    cached = { configured: false, auth: null, db: null, publicConfig: loadPublicFirebaseConfig() };
    return cached;
  }

  const admin = require('firebase-admin');
  const { getFirestore } = require('firebase-admin/firestore');
  const publicConfig = loadPublicFirebaseConfig();
  const serviceAccount = parseServiceAccount();
  const projectId =
    process.env.FIREBASE_PROJECT_ID ||
    (serviceAccount && serviceAccount.project_id) ||
    publicConfig.projectId;

  if (!admin.apps.length) {
    if (serviceAccount) {
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId,
      });
    } else {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId,
      });
    }
  }

  const databaseId = publicConfig.firestoreDatabaseId;
  const db = databaseId ? getFirestore(admin.app(), databaseId) : getFirestore(admin.app());

  cached = {
    configured: true,
    auth: admin.auth(),
    db,
    publicConfig,
  };
  return cached;
};

const resetAdminServicesForTests = () => {
  cached = null;
};

module.exports = {
  loadPublicFirebaseConfig,
  hasAdminCredentials,
  getAdminServices,
  resetAdminServicesForTests,
};
