import { computeDeviceFingerprint, signDeviceCertificate } from './core.js';

const ANCHOR_LS_KEY = 'sfc_electronic_device_anchor_v2';
const CERT_LS_KEY = 'sfc_electronic_device_cert_v2';
const IDB_NAME = 'SFC_ElectronicVault';
const IDB_STORE = 'vault';

function openVaultDB() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

async function idbGet(key) {
  const db = await openVaultDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

async function idbSet(key, val) {
  const db = await openVaultDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

async function idbDelete(key) {
  const db = await openVaultDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

function createRandomAnchor() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'ANC-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}

/**
 * Generates and persists a permanent Electronic Device Fingerprint (EFP-XXXXXXXXXXXX)
 * stored redundantly in both IndexedDB and localStorage so it NEVER changes when IP changes.
 */
export async function getOrCreateElectronicFingerprint() {
  let anchor = localStorage.getItem(ANCHOR_LS_KEY);
  const idbAnchor = await idbGet(ANCHOR_LS_KEY);

  if (idbAnchor && !anchor) {
    anchor = idbAnchor;
    localStorage.setItem(ANCHOR_LS_KEY, anchor);
  } else if (anchor && !idbAnchor) {
    await idbSet(ANCHOR_LS_KEY, anchor);
  } else if (!anchor && !idbAnchor) {
    anchor = createRandomAnchor();
    localStorage.setItem(ANCHOR_LS_KEY, anchor);
    await idbSet(ANCHOR_LS_KEY, anchor);
  }

  return computeDeviceFingerprint({
    anchor,
    platform: navigator.platform || '',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    screen: `${window.screen.width}x${window.screen.height}`,
    cores: navigator.hardwareConcurrency || 0,
    touch: navigator.maxTouchPoints || 0
  });
}

export async function saveElectronicCertificate(serialHash, maskedKey, deviceFp) {
  const cert = {
    keyHash: serialHash,
    maskedKey,
    boundDevice: deviceFp,
    signature: signDeviceCertificate(serialHash, deviceFp),
    activatedAt: new Date().toLocaleString('ar-LY')
  };
  localStorage.setItem(CERT_LS_KEY, JSON.stringify(cert));
  await idbSet(CERT_LS_KEY, cert);
  return cert;
}

export async function loadElectronicCertificate(currentDeviceFp, legacyLicense) {
  let cert = null;
  try {
    cert = JSON.parse(localStorage.getItem(CERT_LS_KEY) || 'null');
  } catch (_) {}

  if (!cert) {
    cert = await idbGet(CERT_LS_KEY);
    if (cert) {
      localStorage.setItem(CERT_LS_KEY, JSON.stringify(cert));
    }
  }

  // Seamless migration from older license storage (v1) to permanent electronic certificate
  if (!cert && legacyLicense && legacyLicense.keyHash) {
    cert = await saveElectronicCertificate(
      legacyLicense.keyHash,
      legacyLicense.maskedKey || 'SFC-****',
      currentDeviceFp
    );
  }

  if (!cert) return null;

  // Verify cryptographic signature against THIS device's Electronic Fingerprint (IP-independent!)
  const expectedSig = signDeviceCertificate(cert.keyHash, currentDeviceFp);
  const isValid = cert.boundDevice === currentDeviceFp && cert.signature === expectedSig;
  return { cert, isValid };
}

export async function clearElectronicCertificate() {
  localStorage.removeItem(CERT_LS_KEY);
  await idbDelete(CERT_LS_KEY);
}
