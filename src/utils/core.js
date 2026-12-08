export function normalizeDigits(str) {
  return String(str ?? '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

export function calculateBMI(weightKg, heightCm) {
  const w = parseFloat(normalizeDigits(weightKg));
  const h = parseFloat(normalizeDigits(heightCm)) / 100;
  if (!(w > 0 && h > 0)) return { value: null, status: '' };
  const bmi = Number((w / (h * h)).toFixed(1));
  let status = 'وزن مثالي';
  if (bmi < 18.5) status = 'نحافة';
  else if (bmi >= 25 && bmi < 30) status = 'زيادة وزن';
  else if (bmi >= 30) status = 'سمنة';
  return { value: bmi, status };
}

export function calculateRemaining(totalFee, paidAmount) {
  const total = parseFloat(normalizeDigits(totalFee)) || 0;
  const paid = parseFloat(normalizeDigits(paidAmount)) || 0;
  return Number(Math.max(0, total - paid).toFixed(2));
}

export function hashSerial(serial) {
  const salt = 'SFC#2026@MO7EB!IP_LOCK';
  const text = salt + normalizeDigits(serial).trim().toUpperCase();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + 0x55;
    h2 = ((h2 << 5) - h2 + c) >>> 0;
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function hashPassword(plainPassword) {
  const clean = normalizeDigits(plainPassword).trim();
  if (!clean) return '';
  if (clean.startsWith('PWD_H2:')) return clean;
  const h1 = hashSerial('PASS_SALT_A:' + clean);
  const h2 = hashSerial('PASS_SALT_B:' + clean.split('').reverse().join(''));
  return `PWD_H2:${h1}${h2}`;
}

export function verifyPasswordMatch(storedPassword, candidatePlain) {
  const stored = normalizeDigits(storedPassword).trim();
  const cand = normalizeDigits(candidatePlain).trim();
  if (!stored || !cand) return false;
  if (stored === cand) return true;
  if (stored.startsWith('PWD_H2:') && hashPassword(cand) === stored) return true;
  return false;
}

export function computeDeviceFingerprint(signals) {
  const raw = [
    signals.anchor || '',
    signals.platform || '',
    signals.timezone || '',
    signals.screen || '',
    signals.cores || '',
    signals.touch || ''
  ].join('|');
  const h = hashSerial('EFP_V2:' + raw).slice(0, 12).toUpperCase();
  return 'EFP-' + h;
}

export function signDeviceCertificate(serialHash, deviceFingerprint) {
  return hashSerial(`CERT_V2:${serialHash}:${deviceFingerprint}:SFC_LOCK`);
}

export function generateSerialKey() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const block = () =>
    Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `SFC-${block()}-${block()}-${block()}`;
}

export const PACKAGE_DURATIONS = {
  'شهري (30 يوم)': 30,
  '3 أشهر (90 يوم)': 90,
  '6 أشهر (180 يوم)': 180,
  'سنوي (365 يوم)': 365,
  'باقة حصص محددة': 60
};

export function addDaysToIsoDate(isoDateStr, days) {
  const baseStr = isoDateStr || new Date().toISOString().split('T')[0];
  const parts = baseStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return baseStr;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  dt.setUTCDate(dt.getUTCDate() + (Number(days) || 0));
  return dt.toISOString().split('T')[0];
}

export function computeSubscriptionStatus(member, todayIsoOverride) {
  const todayStr = todayIsoOverride || new Date().toISOString().split('T')[0];
  const start = member.startDate || member.payDate || todayStr;
  const defaultDays = PACKAGE_DURATIONS[member.packageType] || 30;
  const end = member.endDate || addDaysToIsoDate(start, defaultDays);

  if (member.frozenUntil && member.frozenUntil >= todayStr) {
    return {
      code: 'frozen',
      daysLeft: 0,
      endDate: end,
      label: `❄️ مجمّد حتى ${member.frozenUntil}`,
      badgeClass: 'badge-teal'
    };
  }

  if (member.packageType === 'باقة حصص محددة' && Number(member.sessionsTotal) > 0) {
    const left = Math.max(0, Number(member.sessionsTotal) - (Number(member.sessionsUsed) || 0));
    if (left <= 0) {
      return {
        code: 'expired',
        daysLeft: 0,
        endDate: end,
        label: '⛔ نفدت الحصص (0 متبقية)',
        badgeClass: 'badge-red'
      };
    }
    if (left <= 2) {
      return {
        code: 'expiring_soon',
        daysLeft: left,
        endDate: end,
        label: `⏳ متبقي ${left} حصص`,
        badgeClass: 'badge-amber'
      };
    }
    return {
      code: 'active',
      daysLeft: left,
      endDate: end,
      label: `✅ ساري (${left} حصة متبقية)`,
      badgeClass: 'badge-green'
    };
  }

  const tParts = todayStr.split('-').map(Number);
  const eParts = end.split('-').map(Number);
  const tMs = Date.UTC(tParts[0], tParts[1] - 1, tParts[2]);
  const eMs = Date.UTC(eParts[0], eParts[1] - 1, eParts[2]);
  const daysLeft = Math.round((eMs - tMs) / (24 * 60 * 60 * 1000));

  if (daysLeft < 0) {
    return {
      code: 'expired',
      daysLeft,
      endDate: end,
      label: `⛔ منتهي منذ ${Math.abs(daysLeft)} يوم`,
      badgeClass: 'badge-red'
    };
  }
  if (daysLeft <= 3) {
    return {
      code: 'expiring_soon',
      daysLeft,
      endDate: end,
      label: daysLeft === 0 ? '⚠️ ينتهي اليوم!' : `⏳ ينتهي خلال ${daysLeft} يوم`,
      badgeClass: 'badge-amber'
    };
  }
  return {
    code: 'active',
    daysLeft,
    endDate: end,
    label: `✅ ساري (${daysLeft} يوم)`,
    badgeClass: 'badge-green'
  };
}
