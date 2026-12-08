import {
  addDaysToIsoDate,
  calculateBMI,
  calculateRemaining,
  computeDeviceFingerprint,
  computeSubscriptionStatus,
  generateSerialKey,
  hashPassword,
  hashSerial,
  normalizeDigits,
  signDeviceCertificate,
  verifyPasswordMatch
} from '../src/utils/core.js';
import { amountToArabicWords } from '../src/utils/excelExport.js';

describe('الوظائف الأساسية لتطبيق نادي اللياقة الذكي v10', () => {
  test('توحيد الأرقام العربية إلى إنجليزية', () => {
    expect(normalizeDigits('٠٩٢٣٤٨٢٦٦٢')).toBe('0923482662');
    expect(normalizeDigits('١٢٣٤')).toBe('1234');
  });

  test('حساب مؤشر كتلة الجسم BMI وتصنيفه بدقة', () => {
    expect(calculateBMI(68, 165)).toEqual({ value: 25.0, status: 'زيادة وزن' });
    expect(calculateBMI(60, 170)).toEqual({ value: 20.8, status: 'وزن مثالي' });
    expect(calculateBMI(45, 170)).toEqual({ value: 15.6, status: 'نحافة' });
    expect(calculateBMI(95, 165)).toEqual({ value: 34.9, status: 'سمنة' });
    expect(calculateBMI(0, 170)).toEqual({ value: null, status: '' });
  });

  test('حساب المبلغ المتبقي من الاشتراك دون قيم سالبة', () => {
    expect(calculateRemaining(150, 100)).toBe(50);
    expect(calculateRemaining(150, 150)).toBe(0);
    expect(calculateRemaining(150, 200)).toBe(0);
  });

  test('تشفير سيريال التفعيل يعطي نفس الناتج بغض النظر عن حالة الأحرف والمسافات', () => {
    const h1 = hashSerial('SFC-UCED-WECU-3QLQ');
    const h2 = hashSerial('  sfc-uced-wecu-3qlq  ');
    expect(h1).toBe(h2);
    expect(h1).toBe('878135ffd0a6d9c9');
  });

  test('تشفير كلمات المرور والتحقق منها (مع التوافق مع الكلمات القديمة)', () => {
    const hashed = hashPassword('1234');
    expect(hashed.startsWith('PWD_H2:')).toBe(true);
    expect(verifyPasswordMatch(hashed, '1234')).toBe(true);
    expect(verifyPasswordMatch(hashed, '9999')).toBe(false);
    expect(verifyPasswordMatch('1234', '1234')).toBe(true);
  });

  test('حساب حالة صلاحية الاشتراك وتاريخ الانتهاء والتجميد', () => {
    expect(addDaysToIsoDate('2026-12-01', 30)).toBe('2026-12-31');
    const active = computeSubscriptionStatus(
      { packageType: 'شهري (30 يوم)', startDate: '2026-12-01', endDate: '2026-12-31' },
      '2026-12-10'
    );
    expect(active.code).toBe('active');
    expect(active.daysLeft).toBe(21);

    const soon = computeSubscriptionStatus(
      { packageType: 'شهري (30 يوم)', startDate: '2026-12-01', endDate: '2026-12-12' },
      '2026-12-10'
    );
    expect(soon.code).toBe('expiring_soon');

    const expired = computeSubscriptionStatus(
      { packageType: 'شهري (30 يوم)', startDate: '2026-11-01', endDate: '2026-12-01' },
      '2026-12-10'
    );
    expect(expired.code).toBe('expired');
  });

  test('توليد البصمة الإلكترونية وتوقيع شهادة الجهاز (مستقلة عن IP)', () => {
    const sig = {
      anchor: 'uuid-1234',
      platform: 'Win32',
      timezone: 'Africa/Tripoli',
      screen: '1920x1080',
      cores: 8,
      touch: 0
    };
    const fp1 = computeDeviceFingerprint(sig);
    const fp2 = computeDeviceFingerprint(sig);
    expect(fp1).toBe(fp2);
    expect(fp1.startsWith('EFP-')).toBe(true);
    const certSig = signDeviceCertificate('878135ffd0a6d9c9', fp1);
    expect(certSig).toHaveLength(16);
  });

  test('توليد مفتاح تفعيل جديد بالصيغة الصحيحة وتحويل المبالغ إلى تفقيط عربي', () => {
    const key = generateSerialKey();
    expect(key).toMatch(/^SFC-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(amountToArabicWords(150)).toBe('فقط وقدره مائة و خمسون دينار ليبي لا غير');
  });
});
