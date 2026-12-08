/* global QRCode, XLSX, Html5Qrcode, ExcelJS */
import {
  addDaysToIsoDate,
  calculateBMI,
  calculateRemaining,
  computeSubscriptionStatus,
  generateSerialKey,
  hashPassword,
  hashSerial,
  normalizeDigits,
  PACKAGE_DURATIONS,
  verifyPasswordMatch
} from './utils/core.js';
import {
  clearElectronicCertificate,
  getOrCreateElectronicFingerprint,
  loadElectronicCertificate,
  saveElectronicCertificate
} from './utils/deviceFingerprint.js';
import { HEALTHY_FOODS_CATALOG } from './utils/healthyFoods.js';
import {
  cloudAddAttendance,
  cloudAddImage,
  cloudAuthenticateDirect,
  cloudCheckDeviceLicenseActive,
  cloudClearVisitors,
  cloudCreateLicense,
  cloudDeleteImage,
  cloudDeleteMember,
  cloudDeleteUser,
  cloudListLicenses,
  cloudLoadAll,
  cloudLogVisitor,
  cloudPushAllLocalData,
  cloudSaveClub,
  cloudSavePlan,
  cloudTestConnection,
  cloudToggleLicenseActive,
  cloudUnbindLicense,
  cloudUpsertMember,
  cloudUpsertUser,
  cloudVerifyAndBindLicense,
  getCloudConfigSummary,
  isCloudEnabled,
  saveRuntimeSupabaseConfig
,
  cloudAddMeasurementHistory,
  cloudDeleteFinanceTx,
  cloudDeleteInventoryItem,
  cloudSaveCoachRate,
  cloudUpsertFinanceTx,
  cloudUpsertInventoryItem,
  cloudUpsertReceipt,
  isRealtimeConnected,
  subscribeToCloudRealtime
} from './utils/supabaseClient.js';
import {
  amountToArabicWords,
  exportCoachStatementExcelA4,
  exportFinanceExcelA4,
  exportMembersExcelA4,
  exportPaymentReceiptExcelA4,
  exportVisitorLogExcelA4,
  getClubLogoDataUrl
} from './utils/excelExport.js';

// ==================== SECURITY & ACTIVATION CONFIG ====================
    const KEYS = {
      CLUB: 'sfc_club_settings_v1',
      MEMBERS: 'sfc_members_v1',
      USERS: 'sfc_users_v2',
      ATTENDANCE: 'sfc_attendance_v1',
      VISITORS: 'sfc_visitors_v1',
      LICENSE: 'sfc_license_ip_v1',
      SESSION_USER: 'sfc_session_user_v2',
      FINANCE: 'sfc_finance_tx_v1',
      COACH_RATES: 'sfc_coach_rates_v1',
      CLUB_REGISTRY: 'sfc_club_registry_v1',
      LAST_BACKUP: 'sfc_last_backup_at_v1',
      RECEIPTS: 'sfc_payment_receipts_v1',
      INVENTORY: 'sfc_club_inventory_v1'
    };

    const VISITOR_PASS = 'tabzed6699';

    // Valid Activation Keys (Hashed — plain keys are in private activation_keys.txt)
    const VALID_KEY_HASHES = [
      '878135ffd0a6d9c9',
      '52ebc4b70ff32091',
      'a8e475301de6337d',
      'e70d9445bc099ebf',
      '61d6a1ec8fcd00e9',
      '9db08e2af8608fd5',
      '27f52170a69f9ecd',
      '435b297f54909a01',
      '79fa4ae06cf11149',
      'f6ccf4da281f05c7',
      '2c77bb8113b6e609',
      'd6e92633bdddb9f5',
      'a0cbc55976913c51',
      'e823d0ef466af71b',
      'a18d1e9dfe8d1299',
      '5999a269293d1e6f',
      '25c88b2dd7617e51',
      '61699d6d4261b8c5',
      '1d2ebc264ba8bf17',
      '4427c1aa1e4dbb0d',
      '4882704b29fff4bb',
      '7fe905cf1707cd59',
      '617792a1504ca76d',
      'b3ae3eeb708afb43',
      'bf36f87182ddb687'
    ];

    // hashSerial imported from ./utils/core.js

    const DEFAULT_CLUB = {
      name: 'نادي اللياقة الذكي',
      tagline: 'صحتك ولياقتك تبدأ بخطوة ذكية كل يوم',
      address: 'سبها، ليبيا',
      mapUrl: '',
      appUrl: window.location.href,
      logoDataUrl: ''
    };

    const DEFAULT_ADMIN = {
      id: 'ADMIN-MAIN',
      fullName: 'الأدمن الرئيسي',
      username: 'mo7eb',
      password: 'tabzed6699@#',
      role: 'الأدمن الرئيسي',
      active: true,
      protected: true
    };

    const TIPS = {
      morning: [
        'ابدأ يومك بكوبين من الماء وتمارين إطالة لمدة 10 دقائق لتنشيط الدورة الدموية.',
        'وجبة إفطار غنية بالبروتين والشوفان تمنحك طاقة ثابتة طوال تمرين الصباح.',
        'الإحماء الجيد قبل رفع الأوزان يحمي المفاصل ويضاعف كفاءة التمرين.',
        'التنفس العميق والمنتظم أثناء التمارين يقلل الإجهاد ويزيد القدرة على التحمل.'
      ],
      evening: [
        'تمارين التهدئة والإطالة بعد تمرين المساء تساعد العضلات على الاستشفاء السريع.',
        'احرص على شرب كمية كافية من الماء وتناول وجبة خفيفة غنية بالبروتين بعد التمرين.',
        'النوم الجيد لمدة 7–8 ساعات هو جزء أساسي من بناء العضلات وحرق الدهون.',
        'تجنب الكافيين قبل النوم بـ 5 ساعات للحفاظ على جودة الاستشفاء الليلي.'
      ]
    };

    function loadUsersWithMigration() {
      let users = JSON.parse(localStorage.getItem(KEYS.USERS) || 'null');
      if (!users) {
        // Migrate non-admin users from old v1 key if present
        const oldUsers = JSON.parse(localStorage.getItem('sfc_users_v1') || '[]');
        const others = oldUsers.filter(u => u.id !== 'ADMIN-MAIN');
        users = [DEFAULT_ADMIN, ...others];
      } else {
        const idx = users.findIndex(u => u.id === 'ADMIN-MAIN');
        if (idx === -1) users.unshift(DEFAULT_ADMIN);
        else users[idx] = { ...DEFAULT_ADMIN };
      }
      localStorage.setItem(KEYS.USERS, JSON.stringify(users));
      return users;
    }

    let state = {
      club: JSON.parse(localStorage.getItem(KEYS.CLUB) || 'null') || { ...DEFAULT_CLUB },
      members: JSON.parse(localStorage.getItem(KEYS.MEMBERS) || '[]'),
      users: loadUsersWithMigration(),
      attendance: JSON.parse(localStorage.getItem(KEYS.ATTENDANCE) || '[]'),
      visitors: JSON.parse(localStorage.getItem(KEYS.VISITORS) || '[]'),
      financeTx: JSON.parse(localStorage.getItem(KEYS.FINANCE) || '[]'),
      coachRates: JSON.parse(localStorage.getItem(KEYS.COACH_RATES) || '{}'),
      receipts: JSON.parse(localStorage.getItem(KEYS.RECEIPTS) || '[]'),
      inventory: JSON.parse(localStorage.getItem(KEYS.INVENTORY) || '[]'),
      license: JSON.parse(localStorage.getItem(KEYS.LICENSE) || 'null'),
      activeUser: JSON.parse(sessionStorage.getItem(KEYS.SESSION_USER) || 'null'),
      isGuestPreview: false,
      currentIp: null,
      tipPeriod: new Date().getHours() < 15 ? 'morning' : 'evening',
      tipIndex: 0,
      sessionId: 'SES-' + Math.random().toString(36).substring(2, 8).toUpperCase(),
      scanner: null,
      deferredPrompt: null
    };

    function persist() {
      localStorage.setItem(KEYS.CLUB, JSON.stringify(state.club));
      localStorage.setItem(KEYS.MEMBERS, JSON.stringify(state.members));
      localStorage.setItem(KEYS.USERS, JSON.stringify(state.users));
      localStorage.setItem(KEYS.ATTENDANCE, JSON.stringify(state.attendance));
      localStorage.setItem(KEYS.VISITORS, JSON.stringify(state.visitors));
      localStorage.setItem(KEYS.FINANCE, JSON.stringify(state.financeTx));
      localStorage.setItem(KEYS.COACH_RATES, JSON.stringify(state.coachRates));
      localStorage.setItem(KEYS.RECEIPTS, JSON.stringify(state.receipts.slice(0, 300)));
      localStorage.setItem(KEYS.INVENTORY, JSON.stringify(state.inventory));
      if (state.license) localStorage.setItem(KEYS.LICENSE, JSON.stringify(state.license));
      else localStorage.removeItem(KEYS.LICENSE);
      if (state.activeUser) sessionStorage.setItem(KEYS.SESSION_USER, JSON.stringify(state.activeUser));
      else sessionStorage.removeItem(KEYS.SESSION_USER);
    }

    function showToast(msg) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.classList.add('show');
      setTimeout(() => t.classList.remove('show'), 3400);
    }

    // ==================== PUBLIC IP DETECTION & LICENSE CHECK ====================
    async function fetchPublicIp() {
      const endpoints = [
        async () => {
          const r = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' });
          const d = await r.json();
          return d.ip;
        },
        async () => {
          const r = await fetch('https://api64.ipify.org?format=json', { cache: 'no-store' });
          const d = await r.json();
          return d.ip;
        },
        async () => {
          const r = await fetch('https://ipwho.is/', { cache: 'no-store' });
          const d = await r.json();
          return d.ip;
        }
      ];
      for (const fn of endpoints) {
        try {
          const ip = await fn();
          if (ip && typeof ip === 'string') return ip.trim();
        } catch (_) {}
      }
      return null;
    }

    function isMobileDevice() {
      return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 820;
    }

    function isIOSDevice() {
      return /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }

    function isStandaloneMode() {
      return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    }

    function openActivationFromPublic() {
      document.getElementById('publicHomeView').classList.remove('active');
      document.getElementById('activationGate').classList.add('active');
    }

    function handleSmartInstall() {
      if (isStandaloneMode()) {
        return showToast('✅ التطبيق مثبّت بالفعل على جهازك');
      }
      if (state.deferredPrompt) {
        state.deferredPrompt.prompt();
        state.deferredPrompt.userChoice.then((choice) => {
          if (choice.outcome === 'accepted') {
            showToast('✅ جاري تثبيت التطبيق على هاتفك...');
            const b = document.getElementById('smartInstallBanner');
            if (b) b.style.display = 'none';
          }
          state.deferredPrompt = null;
          document.getElementById('installPwaBtn').style.display = 'none';
        });
        return;
      }
      // Show clear OS-specific direct instructions (iOS Safari or Android Chrome)
      const title = document.getElementById('installGuideTitle');
      const body = document.getElementById('installGuideBody');
      if (isIOSDevice()) {
        title.textContent = '📲 تثبيت التطبيق على الآيفون (iOS)';
        body.innerHTML = `
          <div>1️⃣ افتح الرابط في متصفح <strong>Safari</strong>.</div>
          <div>2️⃣ اضغط على زر <strong>المشاركة (⬆️)</strong> في أسفل الشاشة.</div>
          <div>3️⃣ اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong> ثم اضغط <strong>إضافة</strong>.</div>
        `;
      } else {
        title.textContent = '📲 تثبيت التطبيق على الأندرويد (Android)';
        body.innerHTML = `
          <div>1️⃣ اضغط على قائمة المتصفح <strong>(⋮)</strong> في أعلى الشاشة.</div>
          <div>2️⃣ اختر <strong>تثبيت التطبيق (Install App)</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>.</div>
          <div>3️⃣ اضغط <strong>تثبيت</strong> وسيظهر التطبيق فوراً بين تطبيقاتك.</div>
        `;
      }
      document.getElementById('installGuideModal').classList.add('open');
    }

    let _splashTimer = null;

    function applyUrlClubParamIfAny() {
      try {
        const params = new URLSearchParams(window.location.search);
        const clubParam = (params.get('club') || '').trim();
        if (!clubParam) return;
        const reg = getClubRegistry();
        if (reg[clubParam] && reg[clubParam].club) {
          state.club = { ...state.club, ...reg[clubParam].club };
        } else {
          state.club.name = clubParam;
        }
        persist();
      } catch (_) {}
    }

    function syncAllClubBrandElements() {
      const logoHtml = state.club.logoDataUrl
        ? `<img src="${state.club.logoDataUrl}" alt="شعار النادي" />`
        : '🏋️';
      ['headerLogoBox', 'pubHeroLogoBox', 'aboutLogoBox', 'splashLogoBox'].forEach((boxId) => {
        const box = document.getElementById(boxId);
        if (box) box.innerHTML = logoHtml;
      });
      const nameIds = ['headerClubName', 'pubClubName', 'aboutClubTitle', 'splashClubName'];
      nameIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = state.club.name || 'نادي اللياقة الذكي';
      });
      const tagIds = ['headerClubTagline', 'pubClubTagline', 'splashClubTagline'];
      tagIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = state.club.tagline || DEFAULT_CLUB.tagline;
      });
    }

    function showMobileClubSplash(autoAdvanceMs = 2200) {
      clearTimeout(_splashTimer);
      syncAllClubBrandElements();
      const splash = document.getElementById('mobileClubSplash');
      const fill = document.getElementById('splashProgressFill');
      if (fill) {
        fill.style.animation = 'none';
        void fill.offsetWidth;
        fill.style.animation = '';
      }
      if (splash) splash.classList.add('active');
      if (autoAdvanceMs > 0) {
        _splashTimer = setTimeout(() => {
          proceedFromSplashToAuth();
        }, autoAdvanceMs);
      }
    }

    function proceedFromSplashToAuth() {
      clearTimeout(_splashTimer);
      const splash = document.getElementById('mobileClubSplash');
      if (splash) splash.classList.remove('active');
      renderPublicHome();
      document.getElementById('publicHomeView').classList.add('active');
      showMobileInstallSheetIfNeeded();
    }

    async function performMobileDirectLogin(e) {
      e.preventDefault();
      const btn = document.getElementById('mobileDirectLoginBtn');
      const errBox = document.getElementById('mobileDirectLoginError');
      if (errBox) errBox.style.display = 'none';

      const un = normalizeDigits(document.getElementById('mobileDirectUsername').value).trim();
      const pw = normalizeDigits(document.getElementById('mobileDirectPassword').value).trim();
      if (!un || !pw) return showToast('يرجى إدخال اسم المستخدم وكلمة المرور');

      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ جاري التحقق...';
      }
      try {
        if (isCloudEnabled()) await syncFromCloud(false);
        let found = findAccountByCredentials(un, pw);
        if (!found && isCloudEnabled()) {
          found = await cloudAuthenticateDirect(un, pw);
          if (found) await syncFromCloud(false);
        }
        if (!found) {
          if (errBox) {
            errBox.style.display = 'block';
            errBox.textContent = '❌ اسم المستخدم أو كلمة المرور غير صحيحة.';
          }
          logVisitorAction('محاولة دخول فاشلة من الهاتف: ' + un);
          return;
        }
        if (!found.active) {
          if (errBox) {
            errBox.style.display = 'block';
            errBox.textContent = '⛔ هذا الحساب معطّل حالياً. تواصل مع إدارة النادي.';
          }
          return;
        }

        state.isGuestPreview = false;
        state.activeUser = found;
        persist();
        document.getElementById('mobileDirectUsername').value = '';
        document.getElementById('mobileDirectPassword').value = '';
        document.getElementById('activationGate').classList.remove('active');
        document.getElementById('loginGate').classList.remove('active');
        document.getElementById('publicHomeView').classList.remove('active');
        document.getElementById('mobileClubSplash')?.classList.remove('active');
        document.getElementById('appShell').classList.add('unlocked');
        renderAll();
        showMobileInstallSheetIfNeeded();
        logVisitorAction(
          'تسجيل دخول ناجح: ' +
            (found.protected ? 'الأدمن الرئيسي' : `${found.fullName} (${found.role})`)
        );
        showToast('مرحباً بك، ' + (found.protected ? 'الأدمن الرئيسي' : found.fullName));
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = '🔐 دخول للنظام';
        }
      }
    }

    function applyGuestReadOnlyLock(isGuest) {
      document.body.classList.toggle('guest-readonly-mode', Boolean(isGuest));
      const bar = document.getElementById('guestReadOnlyBar');
      if (bar) bar.classList.toggle('show', Boolean(isGuest));

      const shell = document.getElementById('appShell');
      if (!shell) return;

      const inherentReadonlyIds = new Set(['mBmiDisplay', 'mRemaining', 'finTxTotal']);
      shell.querySelectorAll('input, select, textarea').forEach((el) => {
        if (isGuest) {
          el.disabled = true;
          el.readOnly = true;
        } else {
          el.disabled = false;
          if (!inherentReadonlyIds.has(el.id)) {
            el.readOnly = false;
          }
        }
      });

      const hideInGuestIds = [
        'regResetBtn',
        'regFormActionsRow',
        'staffUploadImgForm',
        'manualSyncBtn'
      ];
      hideInGuestIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.style.display = isGuest ? 'none' : '';
      });

      const editClubBtn = document.querySelector('#appShell .brand h1 button');
      if (editClubBtn) editClubBtn.style.display = isGuest ? 'none' : 'inline-flex';

      const planSubmitBtn = document.querySelector('#planForm button[type="submit"]');
      if (planSubmitBtn) planSubmitBtn.style.display = isGuest ? 'none' : 'inline-flex';

      document.querySelectorAll('#tab-location button.btn-primary').forEach((b) => {
        b.style.display = isGuest ? 'none' : 'inline-flex';
      });
    }

    function enterGuestPreview() {
      clearTimeout(_splashTimer);
      state.isGuestPreview = true;
      state.activeUser = null;
      document.getElementById('activationGate').classList.remove('active');
      document.getElementById('loginGate').classList.remove('active');
      document.getElementById('mobileClubSplash')?.classList.remove('active');
      document.getElementById('publicHomeView').classList.remove('active');
      document.getElementById('appShell').classList.add('unlocked');
      renderAll();
      switchTab('dashboard', document.querySelector('[data-tab=dashboard]'));
      applyGuestReadOnlyLock(true);
      showMobileInstallSheetIfNeeded();
      logVisitorAction('دخول كزائر للمعاينة (وضع القراءة فقط)');
      showToast('👁️ وضع الزائر: يمكنك استعراض خيارات التسجيل وعمل النادي للقراءة فقط');
    }

    function exitGuestToLogin() {
      state.isGuestPreview = false;
      applyGuestReadOnlyLock(false);
      if (isMobileDevice()) {
        document.getElementById('appShell').classList.remove('unlocked');
        renderPublicHome();
        document.getElementById('publicHomeView').classList.add('active');
        setTimeout(() => document.getElementById('mobileDirectUsername')?.focus(), 80);
      } else {
        openLoginModal();
      }
    }

    function exitGuestToAuthGate() {
      state.isGuestPreview = false;
      applyGuestReadOnlyLock(false);
      document.getElementById('appShell').classList.remove('unlocked');
      if (isMobileDevice()) {
        renderPublicHome();
        document.getElementById('publicHomeView').classList.add('active');
      } else {
        enforceSecurityGates();
      }
    }

    let _mobileInstallDismissed = false;

    function showMobileInstallSheetIfNeeded() {
      const sheet = document.getElementById('mobileInstallSheet');
      const smartBanner = document.getElementById('smartInstallBanner');
      const installed = isStandaloneMode();

      if (smartBanner) smartBanner.style.display = installed ? 'none' : 'flex';
      if (!sheet) return;

      if (installed || _mobileInstallDismissed || !isMobileDevice()) {
        sheet.classList.remove('show');
        return;
      }

      const desc = document.getElementById('mobileInstallSheetDesc');
      const btn = document.getElementById('mobileInstallSheetBtn');
      if (state.deferredPrompt) {
        if (desc) desc.textContent = 'اضغط تثبيت لإضافة تطبيق النادي مباشرة إلى شاشة هاتفك.';
        if (btn) btn.textContent = '⬇️ تثبيت الآن';
      } else if (isIOSDevice()) {
        if (desc) desc.textContent = 'لتثبيت التطبيق على الآيفون: اضغط زر التثبيت لعرض الخطوات السريعة.';
        if (btn) btn.textContent = '📲 طريقة التثبيت';
      } else {
        if (desc) desc.textContent = 'ثبّت التطبيق على هاتفك للوصول الفوري بدون متصفح.';
        if (btn) btn.textContent = '⬇️ تثبيت';
      }
      sheet.classList.add('show');
    }

    function dismissMobileInstallSheet() {
      _mobileInstallDismissed = true;
      const sheet = document.getElementById('mobileInstallSheet');
      if (sheet) sheet.classList.remove('show');
    }

    async function syncFromCloud(showNotification = false) {
      const badge = document.getElementById('cloudStatusBadge');
      if (!isCloudEnabled()) {
        if (badge) badge.textContent = '💾 وضع محلي';
        if (showNotification) showToast('💾 التطبيق يعمل بالوضع المحلي (لم يتم ربط Supabase بعد)');
        return false;
      }
      if (badge) badge.textContent = '🔄 جاري المزامنة...';
      const res = await cloudLoadAll();
      if (res && res.ok && res.data) {
        const cloudData = res.data;
        if (cloudData.club) state.club = { ...state.club, ...cloudData.club };
        if (cloudData.users && cloudData.users.length) {
          const hasMain = cloudData.users.some((u) => u.id === 'ADMIN-MAIN');
          state.users = hasMain ? cloudData.users : [DEFAULT_ADMIN, ...cloudData.users];
        }
        if (cloudData.members) state.members = cloudData.members;
        if (cloudData.attendance) state.attendance = cloudData.attendance;
        if (cloudData.visitors) state.visitors = cloudData.visitors;
        if (cloudData.financeTx) state.financeTx = cloudData.financeTx;
        if (cloudData.coachRates) state.coachRates = { ...state.coachRates, ...cloudData.coachRates };
        if (cloudData.receipts) state.receipts = cloudData.receipts;
        if (cloudData.inventory) state.inventory = cloudData.inventory;
        persist();
        syncAllClubBrandElements();
        subscribeToCloudRealtime(() => {
          syncFromCloud(false).then((updated) => {
            if (updated && document.getElementById('appShell')?.classList.contains('unlocked')) {
              renderAll();
            }
          });
        });
        if (badge) {
          badge.textContent = isRealtimeConnected()
            ? '⚡ متصل لحظياً بسحابة Supabase'
            : '☁️ متصل بسحابة Supabase';
        }
        if (showNotification) showToast('☁️ تمت المزامنة مع السحابة بنجاح');
        return true;
      }
      if (badge) badge.textContent = '⚠️ تعذر الاتصال بالسحابة';
      if (showNotification) showToast('⚠️ تعذرت المزامنة: ' + (res?.error || 'تحقق من الإنترنت ومفاتيح Supabase'));
      return false;
    }

    async function manualCloudSync() {
      const ok = await syncFromCloud(true);
      if (ok) {
        renderAll();
        if (document.getElementById('hiddenMasterModal')?.classList.contains('open')) {
          renderMasterPanelOverview();
          renderMasterAccountsTable();
          renderMasterVisitorTable();
          renderMasterClubsBackupTable();
          updateMasterWeeklyBackupStatus();
        }
      }
    }

    async function enforceSecurityGates() {
      const activationGate = document.getElementById('activationGate');
      const loginGate = document.getElementById('loginGate');
      const publicHome = document.getElementById('publicHomeView');
      const splashView = document.getElementById('mobileClubSplash');
      const appShell = document.getElementById('appShell');
      const ipPill = document.getElementById('detectedIpPill');
      const actErr = document.getElementById('activationError');

      applyUrlClubParamIfAny();
      activationGate.classList.remove('active');
      loginGate.classList.remove('active');
      publicHome.classList.remove('active');
      if (splashView) splashView.classList.remove('active');
      appShell.classList.remove('unlocked');

      const onMobileOrStandalone = isMobileDevice() || isStandaloneMode();

      // If on Mobile/PWA and not yet logged in, show the Simple Dynamic Club Logo + Name Splash immediately while cloud sync runs!
      if (onMobileOrStandalone && !state.activeUser && !state.isGuestPreview) {
        showMobileClubSplash(2300);
      }

      // 1. Sync latest cloud data (club name, logo, users, members, settings)
      await syncFromCloud(false);

      // 2. Generate/restore permanent Electronic Device Fingerprint (IndexedDB + localStorage — immune to IP changes!)
      state.deviceFingerprint = await getOrCreateElectronicFingerprint();
      if (ipPill) {
        ipPill.textContent = '🔐 البصمة الإلكترونية للجهاز: ' + state.deviceFingerprint;
      }

      // Fetch IP quietly in background for audit log only (NEVER affects activation!)
      fetchPublicIp().then((ip) => {
        if (ip) state.currentIp = ip;
      });

      // 3. Load & verify permanent Electronic Certificate for this device
      const certResult = await loadElectronicCertificate(state.deviceFingerprint, state.license);
      if (certResult && certResult.cert) {
        state.license = certResult.cert;
      }

      // Mobile / Installed PWA Mode
      if (onMobileOrStandalone) {
        if (state.activeUser || state.isGuestPreview) {
          if (splashView) splashView.classList.remove('active');
          appShell.classList.add('unlocked');
          renderAll();
          showMobileInstallSheetIfNeeded();
        }
        return;
      }

      // Desktop Mode: Check Electronic Certificate (IP-independent!)
      if (!certResult || !certResult.isValid) {
        if (state.isGuestPreview) {
          appShell.classList.add('unlocked');
          renderAll();
          return;
        }
        activationGate.classList.add('active');
        return;
      }

      // Optional non-blocking remote revocation check when cloud is enabled
      if (isCloudEnabled()) {
        const remoteStatus = await cloudCheckDeviceLicenseActive(
          certResult.cert.keyHash,
          state.deviceFingerprint
        );
        if (!remoteStatus.ok) {
          actErr.style.display = 'block';
          actErr.innerHTML =
            remoteStatus.reason === 'revoked'
              ? '⛔ تم إيقاف هذا المفتاح من لوحة التحكم الرئيسية.'
              : '⛔ تم نقل أو فك ربط هذا المفتاح لجهاز آخر. يرجى إدخال مفتاح تفعيل جديد.';
          activationGate.classList.add('active');
          logVisitorAction('رفض وصول سحابي: ' + remoteStatus.reason);
          return;
        }
      }

      if (!state.activeUser && !state.isGuestPreview) {
        state.activeUser = DEFAULT_ADMIN;
        persist();
      }

      appShell.classList.add('unlocked');
      renderAll();
    }

    function renderPublicHome() {
      document.title = state.club.name;
      syncAllClubBrandElements();
      const fa = document.getElementById('footerAddress');
      if (fa) fa.textContent = state.club.address;
      const aa = document.getElementById('aboutModalAddress');
      if (aa) aa.textContent = state.club.address;
      const ac = document.getElementById('aboutClubTitle');
      if (ac) ac.textContent = state.club.name;
      renderTip();
    }

    async function activateLicense(e) {
      e.preventDefault();
      const input = normalizeDigits(document.getElementById('serialKeyInput').value).trim().toUpperCase();
      const errBox = document.getElementById('activationError');
      errBox.style.display = 'none';

      const fp = state.deviceFingerprint || (await getOrCreateElectronicFingerprint());
      state.deviceFingerprint = fp;

      const hashed = hashSerial(input);
      const masked = input.slice(0, 8) + '-****-' + input.slice(-4);

      // Check cloud first (supports BOTH built-in 25 keys AND newly generated keys from Hidden Master Panel!)
      let accepted = false;
      if (isCloudEnabled()) {
        const cloudLic = await cloudVerifyAndBindLicense(hashed, masked, fp);
        if (cloudLic.ok) {
          accepted = true;
        } else if (cloudLic.reason === 'used_elsewhere') {
          errBox.style.display = 'block';
          errBox.textContent = '⛔ هذا السيريال مُفعّل ومربوط بالبصمة الإلكترونية لجهاز آخر بالفعل!';
          logVisitorAction('رفض تفعيل سحابي: مستخدم على جهاز آخر');
          return;
        } else {
          errBox.style.display = 'block';
          errBox.textContent = '❌ مفتاح التفعيل غير صحيح أو موقوف! يرجى التحقق من السيريال.';
          logVisitorAction('محاولة تفعيل فاشلة بسيريال خاطئ');
          return;
        }
      } else {
        if (!VALID_KEY_HASHES.includes(hashed)) {
          errBox.style.display = 'block';
          errBox.textContent = '❌ مفتاح التفعيل غير صحيح! يرجى التأكد من السيريال والمحاولة مرة أخرى.';
          logVisitorAction('محاولة تفعيل فاشلة بسيريال خاطئ');
          return;
        }
        accepted = true;
      }

      if (!accepted) return;

      const cert = await saveElectronicCertificate(hashed, masked, fp);
      state.license = cert;
      state.isGuestPreview = false;
      persist();
      document.getElementById('serialKeyInput').value = '';
      logVisitorAction('تفعيل النظام وإنشاء بصمة إلكترونية دائمة: ' + fp);
      showToast('✅ تم التفعيل وإنشاء البصمة الإلكترونية الدائمة لهذا الجهاز بنجاح');
      enforceSecurityGates();
    }

    async function deactivateLicense() {
      if (!state.activeUser || !state.activeUser.protected) {
        return showToast('هذه الصلاحية للأدمن الرئيسي فقط');
      }
      if (!confirm('هل تريد إلغاء تفعيل هذا الجهاز ومسح البصمة الإلكترونية منه؟')) return;
      await clearElectronicCertificate();
      state.license = null;
      state.activeUser = null;
      persist();
      logVisitorAction('إلغاء تفعيل الجهاز من قبل الأدمن الرئيسي');
      enforceSecurityGates();
    }

    async function handleGateLogin(e) {
      e.preventDefault();
      const un = normalizeDigits(document.getElementById('gateUsername').value).trim();
      const pw = normalizeDigits(document.getElementById('gatePassword').value).trim();
      const errBox = document.getElementById('loginError');
      errBox.style.display = 'none';

      if (isCloudEnabled()) await syncFromCloud(false);
      let found = findAccountByCredentials(un, pw);
      if (!found && isCloudEnabled()) {
        found = await cloudAuthenticateDirect(un, pw);
      }

      if (!found) {
        errBox.style.display = 'block';
        errBox.textContent = '❌ اسم المستخدم أو كلمة المرور غير صحيحة.';
        logVisitorAction('محاولة دخول فاشلة لاسم المستخدم: ' + un);
        return;
      }
      if (!found.active) {
        errBox.style.display = 'block';
        errBox.textContent = '⛔ هذا الحساب معطّل حالياً. تواصل مع الأدمن الرئيسي.';
        return;
      }

      state.isGuestPreview = false;
      state.activeUser = found;
      persist();
      document.getElementById('gateUsername').value = '';
      document.getElementById('gatePassword').value = '';
      logVisitorAction('تسجيل دخول ناجح: ' + (found.protected ? 'الأدمن الرئيسي' : found.fullName));
      showToast('مرحباً بك، ' + (found.protected ? 'الأدمن الرئيسي' : found.fullName));
      enforceSecurityGates();
    }

    function logoutCurrentUser() {
      if (state.isGuestPreview) {
        exitGuestToAuthGate();
        showToast('تم الخروج من وضع الزائر');
        return;
      }
      if (!confirm('هل تريد تسجيل الخروج من الحساب الحالي؟')) return;
      logVisitorAction('تسجيل خروج المستخدم');
      state.activeUser = null;
      state.isGuestPreview = false;
      persist();
      stopCameraScanner();
      if (isMobileDevice() || isStandaloneMode()) {
        document.getElementById('appShell').classList.remove('unlocked');
        renderPublicHome();
        document.getElementById('publicHomeView').classList.add('active');
        showMobileInstallSheetIfNeeded();
      } else {
        openLoginModal();
      }
      showToast('تم تسجيل الخروج');
    }

    function logoutUser() {
      logoutCurrentUser();
    }

    // ==================== VISITOR LOGGING ====================
    function getDeviceSummary() {
      const ua = navigator.userAgent;
      const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);
      const os = /Windows/i.test(ua) ? 'Windows' : /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Mac/i.test(ua) ? 'macOS' : 'Linux';
      const browser = /Edg/i.test(ua) ? 'Edge' : /Chrome/i.test(ua) ? 'Chrome' : /Firefox/i.test(ua) ? 'Firefox' : /Safari/i.test(ua) ? 'Safari' : 'Browser';
      return `${isMobile ? 'هاتف' : 'حاسوب'} • ${os} • ${browser}`;
    }

    function logVisitorAction(action) {
      const userLabel = state.activeUser
        ? (state.activeUser.protected ? 'الأدمن الرئيسي' : `${state.activeUser.fullName} (${state.activeUser.role})`)
        : 'غير مسجل';
      const entry = {
        time: new Date().toLocaleString('ar-LY'),
        sessionId: state.sessionId,
        ip: state.currentIp || '—',
        action,
        user: userLabel,
        device: getDeviceSummary()
      };
      state.visitors.unshift(entry);
      if (state.visitors.length > 1000) state.visitors.length = 1000;
      persist();
      cloudLogVisitor(entry).catch(() => {});
    }

    // ==================== NAVIGATION ====================
    function switchTab(tabName, btnEl) {
      if (state.isGuestPreview) {
        const guestAllowed = new Set(['dashboard', 'register', 'plans', 'location']);
        if (!guestAllowed.has(tabName)) {
          return showToast('⛔ هذا القسم خاص بالإدارة — متاح بعد تسجيل الدخول');
        }
      }
      const isDirectorAdmin = state.activeUser && (state.activeUser.protected || state.activeUser.role === 'الأدمن الرئيسي' || state.activeUser.role === 'أدمن');
      const hasFullAccess = isDirectorAdmin || (state.activeUser && (state.activeUser.role === 'مدرب' || state.activeUser.role === 'مدربة'));
      if (tabName === 'finance' && !isDirectorAdmin) {
        return showToast('قسم الإدارة المالية مخصص للمدير والأدمن فقط');
      }
      if (tabName === 'users' && !hasFullAccess) {
        return showToast('قسم المستخدمين مخصص للأدمن والمدربين فقط');
      }
      document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
      document.querySelectorAll('.sport-btn').forEach(b => b.classList.remove('active'));
      const target = document.getElementById('tab-' + tabName);
      if (target) target.classList.add('active');
      if (btnEl) btnEl.classList.add('active');
      if (tabName !== 'barcode') stopCameraScanner();
      if (state.isGuestPreview) applyGuestReadOnlyLock(true);
      logVisitorAction('الانتقال إلى قسم: ' + tabName);
    }

    // ==================== TIPS ====================
    function renderTip() {
      const list = TIPS[state.tipPeriod];
      const isMorning = state.tipPeriod === 'morning';
      const titleText = isMorning ? '☀️ تلميح الصباح الرياضي' : '🌙 تلميح المساء الرياضي';
      const bodyText = list[state.tipIndex % list.length];
      document.getElementById('tipPeriodTitle').textContent = titleText;
      document.getElementById('tipContent').textContent = bodyText;
    }
    function toggleTipPeriod() {
      state.tipPeriod = state.tipPeriod === 'morning' ? 'evening' : 'morning';
      state.tipIndex = 0;
      renderTip();
    }
    function nextTip() {
      state.tipIndex++;
      renderTip();
    }

    // ==================== CLUB BRAND, LOCATION & QR ====================
    function getEffectiveMapLink() {
      if (state.club.mapUrl && state.club.mapUrl.trim()) return state.club.mapUrl.trim();
      return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(state.club.address || 'سبها، ليبيا');
    }

    function getEmbedMapSrc() {
      const q = encodeURIComponent(state.club.address || 'سبها، ليبيا');
      return `https://maps.google.com/maps?q=${q}&t=&z=14&ie=UTF8&iwloc=&output=embed`;
    }

    function renderQR(containerId, text, size = 150) {
      const el = document.getElementById(containerId);
      if (!el) return;
      el.innerHTML = '';
      if (typeof QRCode !== 'undefined') {
        new QRCode(el, { text: text || 'https://example.com', width: size, height: size, colorDark: '#0f172a', colorLight: '#ffffff' });
      }
    }

    function renderClubUI() {
      document.title = state.club.name + ' - إدارة النادي الرياضي';
            const logoHtml = state.club.logoDataUrl
        ? `<img src="${state.club.logoDataUrl}" alt="شعار النادي" />`
        : '🏋️';
      ['headerLogoBox', 'pubHeroLogoBox', 'aboutLogoBox'].forEach((boxId) => {
        const box = document.getElementById(boxId);
        if (box) box.innerHTML = logoHtml;
      });
      document.getElementById('headerClubName').textContent = state.club.name;
      document.getElementById('headerClubTagline').textContent = state.club.tagline;
      document.getElementById('dashAddressText').textContent = state.club.address;
      const fa = document.getElementById('footerAddress');
      if (fa) fa.textContent = state.club.address;
      const aa = document.getElementById('aboutModalAddress');
      if (aa) aa.textContent = state.club.address;
      const ac = document.getElementById('aboutClubTitle');
      if (ac) ac.textContent = state.club.name;
      document.getElementById('clubAddressInput').value = state.club.address;
      document.getElementById('clubMapUrlInput').value = state.club.mapUrl || '';
      const appUrl = state.club.appUrl || window.location.href;
      document.getElementById('appUrlInput').value = appUrl;
      document.getElementById('dashAppUrlLabel').textContent = appUrl;

      const mapLink = getEffectiveMapLink();
      renderQR('dashLocationQr', mapLink, 145);
      renderQR('settingsLocationQr', mapLink, 155);
      const qrInstallUrl = appUrl.includes('?') ? appUrl + '&install=1' : appUrl + '?install=1';
      renderQR('dashAppQr', qrInstallUrl, 145);
      renderQR('settingsAppQr', qrInstallUrl, 155);
      document.getElementById('dashMapFrame').src = getEmbedMapSrc();

      // Top bar badge: hide personal name for Main Admin and show only "الأدمن الرئيسي"
      if (state.isGuestPreview) {
        document.getElementById('activeUserBadge').textContent = '👁️ زائر (للقراءة فقط)';
      } else if (state.activeUser) {
        const badgeText = state.activeUser.protected
          ? '👤 الأدمن الرئيسي'
          : `👤 ${state.activeUser.fullName} (${state.activeUser.role})`;
        document.getElementById('activeUserBadge').textContent = badgeText;
      }

      // License details card
      if (state.license) {
        document.getElementById('licenseDetailsGrid').innerHTML = `
          <div><strong>المفتاح المفعّل:</strong> <code dir="ltr">${state.license.maskedKey}</code></div>
          <div><strong>بصمة الجهاز المرتبطة:</strong> <code dir="ltr">${state.license.boundDevice || state.deviceFingerprint || '—'}</code></div>
          <div><strong>تاريخ التفعيل:</strong> ${state.license.activatedAt}</div>
        `;
        document.getElementById('deactivateBtn').style.display =
          (state.activeUser && state.activeUser.protected) ? 'inline-flex' : 'none';
      }
    }

    function openClubSettingsModal() {
      document.getElementById('inputClubName').value = state.club.name;
      document.getElementById('inputClubTagline').value = state.club.tagline;
      const fileInp = document.getElementById('inputClubLogoFile');
      if (fileInp) fileInp.value = '';
      document.getElementById('clubSettingsModal').classList.add('open');
    }

    async function saveClubBrand() {
      if (state.isGuestPreview) return showToast('⛔ وضع الزائر للمعاينة فقط');
      const name = document.getElementById('inputClubName').value.trim();
      const tagline = document.getElementById('inputClubTagline').value.trim();
      if (!name) return showToast('يرجى إدخال اسم النادي');
      state.club.name = name;
      state.club.tagline = tagline || DEFAULT_CLUB.tagline;

      const fileInp = document.getElementById('inputClubLogoFile');
      const file = fileInp && fileInp.files && fileInp.files[0];
      if (file) {
        try {
          state.club.logoDataUrl = await compressImageFile(file, 256, 0.85);
        } catch (_) {
          showToast('⚠️ تعذر قراءة صورة الشعار، تم حفظ الاسم فقط');
        }
      }

      persist();
      cloudSaveClub(state.club)
        .then((res) => {
          if (res && res.logoUrl && res.logoUrl !== state.club.logoDataUrl) {
            state.club.logoDataUrl = res.logoUrl;
            persist();
            renderClubUI();
            renderPublicHome();
          }
        })
        .catch(() => {});
      renderClubUI();
      renderPublicHome();
      closeModal('clubSettingsModal');
      logVisitorAction('تحديث اسم النادي وشعاره إلى: ' + name);
      showToast('✅ تم تحديث اسم النادي وشعاره بنجاح');
    }

    function resetClubLogoToDefault() {
      state.club.logoDataUrl = '';
      persist();
      renderClubUI();
      renderPublicHome();
      showToast('🔄 تم استعادة الشعار الافتراضي للنادي');
    }

    function saveClubLocation() {
      if (state.isGuestPreview) return showToast('⛔ وضع الزائر للمعاينة فقط');
      state.club.address = document.getElementById('clubAddressInput').value.trim() || 'سبها، ليبيا';
      state.club.mapUrl = document.getElementById('clubMapUrlInput').value.trim();
      persist();
      cloudSaveClub(state.club).catch(() => {});
      renderClubUI();
      logVisitorAction('تحديث عنوان النادي والخريطة');
      showToast('تم تحديث العنوان والباركود والخريطة بنجاح');
    }

    function saveAppUrl() {
      if (state.isGuestPreview) return showToast('⛔ وضع الزائر للمعاينة فقط');
      const url = document.getElementById('appUrlInput').value.trim();
      if (!url) return showToast('يرجى إدخال رابط التطبيق');
      state.club.appUrl = url;
      persist();
      cloudSaveClub(state.club).catch(() => {});
      renderClubUI();
      logVisitorAction('تحديث رابط تثبيت التطبيق');
      showToast('تم تحديث باركود تثبيت التطبيق');
    }

    // ==================== REGISTRATION & MEMBERS ====================
    function calcBMI() {
      const { value, status } = calculateBMI(
        document.getElementById('mWeight').value,
        document.getElementById('mHeight').value
      );
      const out = document.getElementById('mBmiDisplay');
      out.value = value !== null ? `${value.toFixed(1)} (${status})` : '';
    }

    function calcRemaining() {
      const rem = calculateRemaining(
        document.getElementById('mTotalFee').value,
        document.getElementById('mPaidAmount').value
      );
      document.getElementById('mRemaining').value = rem.toFixed(2);
    }

    function toggleDiseaseFields() {
      document.getElementById('diseaseBox').style.display =
        document.getElementById('mHasDisease').value === 'نعم' ? 'block' : 'none';
    }

    function toggleInjuryFields() {
      document.getElementById('injuryBox').style.display =
        document.getElementById('mHasInjury').value === 'نعم' ? 'block' : 'none';
    }

    function resetRegistrationForm() {
      document.getElementById('memberForm').reset();
      document.getElementById('editMemberId').value = '';
      document.getElementById('regFormTitle').textContent = '📝 استمارة تسجيل مشترك جديد';
      const todayIso = new Date().toISOString().split('T')[0];
      document.getElementById('mPayDate').value = todayIso;
      const pkgEl = document.getElementById('mPackageType');
      if (pkgEl) pkgEl.value = 'شهري (30 يوم)';
      const stEl = document.getElementById('mStartDate');
      if (stEl) stEl.value = todayIso;
      recalcSubscriptionEndDate();
      const finDateEl = document.getElementById('finTxDate');
      if (finDateEl) finDateEl.value = todayIso;
      document.getElementById('mBmiDisplay').value = '';
      toggleDiseaseFields();
      toggleInjuryFields();
    }

    async function saveMember(e) {
      e.preventDefault();
      if (state.isGuestPreview) return showToast('⛔ وضع الزائر للمعاينة فقط — لا يمكن الكتابة أو الحفظ');
      const editId = document.getElementById('editMemberId').value;
      const checkedDiseases = Array.from(document.querySelectorAll('input[name="diseases"]:checked')).map(c => c.value);
      const otherDisease = document.getElementById('mOtherDisease').value.trim();
      if (otherDisease) checkedDiseases.push(otherDisease);

      const totalFee = parseFloat(document.getElementById('mTotalFee').value) || 0;
      const paidAmount = parseFloat(document.getElementById('mPaidAmount').value) || 0;

      const memberData = {
        id: editId || ('CLUB-' + (1000 + state.members.length + 1) + '-' + Math.floor(10 + Math.random() * 89)),
        name: document.getElementById('mName').value.trim(),
        age: document.getElementById('mAge').value,
        phone: normalizeDigits(document.getElementById('mPhone').value).trim(),
        weight: document.getElementById('mWeight').value,
        height: document.getElementById('mHeight').value,
        bmi: document.getElementById('mBmiDisplay').value,
        hasDisease: document.getElementById('mHasDisease').value,
        diseases: document.getElementById('mHasDisease').value === 'نعم' ? checkedDiseases : [],
        hasInjury: document.getElementById('mHasInjury').value,
        injuryLocation: document.getElementById('mHasInjury').value === 'نعم' ? document.getElementById('mInjuryLocation').value.trim() : '',
        measurements: {
          armRight: document.getElementById('mArmRight').value || '-',
          armLeft: document.getElementById('mArmLeft').value || '-',
          thighRight: document.getElementById('mThighRight').value || '-',
          thighLeft: document.getElementById('mThighLeft').value || '-',
          glutes: document.getElementById('mGlutes').value || '-',
          waist: document.getElementById('mWaist').value || '-',
          upperAbdomen: document.getElementById('mUpperAbdomen').value || '-',
          lowerAbdomen: document.getElementById('mLowerAbdomen').value || '-',
          chest: document.getElementById('mChest').value || '-',
          shoulders: document.getElementById('mShoulders').value || '-',
          calfRight: document.getElementById('mCalfRight').value || '-',
          calfLeft: document.getElementById('mCalfLeft').value || '-'
        },
        shift: document.getElementById('mShift').value,
        coach: document.getElementById('mCoach').value.trim(),
        packageType: document.getElementById('mPackageType')?.value || 'شهري (30 يوم)',
        startDate:
          document.getElementById('mStartDate')?.value ||
          document.getElementById('mPayDate').value ||
          new Date().toISOString().split('T')[0],
        endDate:
          document.getElementById('mEndDate')?.value ||
          addDaysToIsoDate(
            document.getElementById('mStartDate')?.value || new Date().toISOString().split('T')[0],
            30
          ),
        sessionsTotal: Number(document.getElementById('mSessionsTotal')?.value) || 0,
        sessionsUsed: 0,
        frozenDays: 0,
        frozenUntil: '',
        totalFee,
        paidAmount,
        remaining: Math.max(0, totalFee - paidAmount),
        paymentMethod: document.getElementById('mPaymentMethod').value,
        payDate: document.getElementById('mPayDate').value || new Date().toISOString().split('T')[0],
        notes: document.getElementById('mNotes').value.trim(),
        accountUsername: normalizeDigits(document.getElementById('mAccountUsername').value.trim() || document.getElementById('mPhone').value.trim()).trim(),
        accountPassword: normalizeDigits(document.getElementById('mAccountPassword').value.trim() || '1234').trim(),
        createdAt: new Date().toISOString()
      };

      const histSnap = {
        id: 'HIST-' + Date.now(),
        recordedAt: new Date().toISOString().split('T')[0],
        weight: memberData.weight,
        height: memberData.height,
        bmi: memberData.bmi,
        measurements: { ...memberData.measurements }
      };

      if (editId) {
        const idx = state.members.findIndex(m => m.id === editId);
        if (idx !== -1) {
          const prev = state.members[idx];
          memberData.plan = prev.plan || null;
          memberData.sharedImages = prev.sharedImages || [];
          memberData.sessionsUsed = prev.sessionsUsed || 0;
          memberData.frozenDays = prev.frozenDays || 0;
          memberData.frozenUntil = prev.frozenUntil || '';
          const prevHist = Array.isArray(prev.measurementsHistory) ? [...prev.measurementsHistory] : [];
          prevHist.push(histSnap);
          memberData.measurementsHistory = prevHist;
          state.members[idx] = memberData;
        }
        logVisitorAction('تعديل بيانات مشترك وتسجيل قياس جديد: ' + memberData.name);
        showToast('تم تحديث بيانات المشترك وأرشفة القياسات الجديدة');
      } else {
        memberData.measurementsHistory = [histSnap];
        state.members.unshift(memberData);
        logVisitorAction('تسجيل مشترك جديد: ' + memberData.name);
        showToast('تم تسجيل المشترك وإصدار الباركود: ' + memberData.id);
      }

      persist();
      const cloudRes = await cloudUpsertMember(memberData);
      cloudAddMeasurementHistory(memberData.id, histSnap).catch(() => {});
      if (isCloudEnabled()) {
        if (cloudRes.ok) {
          showToast('☁️ تم حفظ بيانات المشترك ومزامنتها مع السحابة: ' + memberData.id);
        } else {
          showToast('⚠️ تم الحفظ محلياً فقط (تعذر الرفع للسحابة: ' + (cloudRes.error || 'خطأ شبكة') + ')');
        }
      }
      renderAll();
      resetRegistrationForm();

      if (paidAmount > 0) {
        const receipt = buildMemberPaymentReceipt(
          memberData,
          paidAmount,
          editId ? 'تجديد / دفعة اشتراك نادي رياضي' : 'اشتراك جديد في النادي الرياضي'
        );
        showPaymentReceiptModal(receipt);
      } else {
        openMemberProfile(memberData.id);
      }
    }

    function editMember(id) {
      const m = state.members.find(x => x.id === id);
      if (!m) return;
      document.getElementById('editMemberId').value = m.id;
      document.getElementById('regFormTitle').textContent = '✏️ تعديل بيانات المشترك: ' + m.name;
      document.getElementById('mName').value = m.name;
      document.getElementById('mAge').value = m.age;
      document.getElementById('mPhone').value = m.phone;
      document.getElementById('mWeight').value = m.weight;
      document.getElementById('mHeight').value = m.height;
      calcBMI();
      document.getElementById('mHasDisease').value = m.hasDisease || 'لا';
      toggleDiseaseFields();
      document.querySelectorAll('input[name="diseases"]').forEach(c => {
        c.checked = (m.diseases || []).includes(c.value);
      });
      document.getElementById('mHasInjury').value = m.hasInjury || 'لا';
      toggleInjuryFields();
      document.getElementById('mInjuryLocation').value = m.injuryLocation || '';
      const ms = m.measurements || {};
      document.getElementById('mArmRight').value = ms.armRight !== '-' ? ms.armRight : '';
      document.getElementById('mArmLeft').value = ms.armLeft !== '-' ? ms.armLeft : '';
      document.getElementById('mThighRight').value = ms.thighRight !== '-' ? ms.thighRight : '';
      document.getElementById('mThighLeft').value = ms.thighLeft !== '-' ? ms.thighLeft : '';
      document.getElementById('mGlutes').value = ms.glutes !== '-' ? ms.glutes : '';
      document.getElementById('mWaist').value = ms.waist !== '-' ? ms.waist : '';
      document.getElementById('mUpperAbdomen').value = ms.upperAbdomen && ms.upperAbdomen !== '-' ? ms.upperAbdomen : '';
      document.getElementById('mLowerAbdomen').value = ms.lowerAbdomen && ms.lowerAbdomen !== '-' ? ms.lowerAbdomen : '';
      document.getElementById('mChest').value = ms.chest !== '-' ? ms.chest : '';
      document.getElementById('mShoulders').value = ms.shoulders !== '-' ? ms.shoulders : '';
      document.getElementById('mCalfRight').value = ms.calfRight && ms.calfRight !== '-' ? ms.calfRight : '';
      document.getElementById('mCalfLeft').value = ms.calfLeft && ms.calfLeft !== '-' ? ms.calfLeft : '';
      document.getElementById('mShift').value = m.shift;
      document.getElementById('mCoach').value = m.coach;
      if (document.getElementById('mPackageType')) {
        document.getElementById('mPackageType').value = m.packageType || 'شهري (30 يوم)';
      }
      if (document.getElementById('mStartDate')) {
        document.getElementById('mStartDate').value = m.startDate || m.payDate || '';
      }
      if (document.getElementById('mEndDate')) {
        document.getElementById('mEndDate').value = m.endDate || '';
      }
      if (document.getElementById('mSessionsTotal')) {
        document.getElementById('mSessionsTotal').value = m.sessionsTotal || 12;
      }
      const sessGrp = document.getElementById('mSessionsGroup');
      if (sessGrp) {
        sessGrp.style.display = (m.packageType === 'باقة حصص محددة') ? 'flex' : 'none';
      }
      document.getElementById('mTotalFee').value = m.totalFee;
      document.getElementById('mPaidAmount').value = m.paidAmount;
      calcRemaining();
      document.getElementById('mPaymentMethod').value = m.paymentMethod;
      document.getElementById('mPayDate').value = m.payDate;
      document.getElementById('mNotes').value = m.notes || '';
      document.getElementById('mAccountUsername').value = m.accountUsername || m.phone || '';
      document.getElementById('mAccountPassword').value = m.accountPassword || '1234';
      switchTab('register', document.querySelector('[data-tab=register]'));
    }

    function deleteMember(id) {
      if (!confirm('هل أنت متأكد من حذف هذا المشترك نهائياً؟')) return;
      const m = state.members.find(x => x.id === id);
      state.members = state.members.filter(x => x.id !== id);
      persist();
      cloudDeleteMember(id).catch(() => {});
      renderAll();
      logVisitorAction('حذف مشترك: ' + (m ? m.name : id));
      showToast('تم حذف المشترك');
    }

    function renderMembersTable() {
      const q = (document.getElementById('searchMember').value || '').toLowerCase();
      const subFilter = document.getElementById('filterSubStatus')?.value || '';
      const pay = document.getElementById('filterPayment').value;
      const coachScope = (document.getElementById('filterCoachScope')?.value) || 'all';

      // Update Expiring / Expired Alert Strip count
      let expSoonCount = 0;
      let expiredCount = 0;
      state.members.forEach((m) => {
        const st = computeSubscriptionStatus(m);
        if (st.code === 'expiring_soon') expSoonCount++;
        if (st.code === 'expired') expiredCount++;
      });
      const strip = document.getElementById('expiringMembersStrip');
      const stripTxt = document.getElementById('expiringMembersStripText');
      if (strip && stripTxt) {
        if (expSoonCount > 0 || expiredCount > 0) {
          stripTxt.textContent = `🔔 تنبيه الاشتراكات: يوجد (${expiredCount}) اشتراك منتهي و (${expSoonCount}) اشتراك ينتهي خلال 3 أيام.`;
          strip.classList.add('show');
        } else {
          strip.classList.remove('show');
        }
      }

      const filtered = state.members.filter((m) => {
        const st = computeSubscriptionStatus(m);
        const matchQ =
          m.name.toLowerCase().includes(q) ||
          m.phone.includes(q) ||
          m.id.toLowerCase().includes(q);
        const matchSub =
          !subFilter ||
          (subFilter === 'expiring' ? st.code === 'expiring_soon' : st.code === subFilter);
        const matchPay = !pay || (pay === 'paid' ? m.remaining <= 0 : m.remaining > 0);
        const matchCoach =
          coachScope !== 'mine' ||
          !state.activeUser ||
          (m.coach || '').toLowerCase().includes((state.activeUser.fullName || '').toLowerCase());
        return matchQ && matchSub && matchPay && matchCoach;
      });

      const tbody = document.getElementById('membersTbody');
      if (!filtered.length) {
        tbody.innerHTML =
          '<tr><td colspan="8" style="text-align:center;color:#64748b;padding:24px;">لا يوجد مشتركون مطابقون للبحث حالياً.</td></tr>';
        return;
      }

      tbody.innerHTML = filtered
        .map((m) => {
          const st = computeSubscriptionStatus(m);
          return `
        <tr>
          <td><strong>${m.id}</strong></td>
          <td><strong>${m.name}</strong><div style="font-size:0.75rem;color:var(--muted);">${m.age} سنة</div></td>
          <td>${m.phone}</td>
          <td><span class="badge badge-teal">${m.shift}</span><div style="font-size:0.76rem;color:var(--muted);margin-top:2px;">${m.coach}</div></td>
          <td><div style="font-weight:700;font-size:0.82rem;">${m.packageType || 'شهري (30 يوم)'}</div><div style="font-size:0.75rem;color:var(--muted);">ينتهي: ${st.endDate}</div></td>
          <td><span class="badge ${st.badgeClass}">${st.label}</span></td>
          <td>
            <div>${m.paidAmount} / ${m.totalFee} د.ل</div>
            ${
              m.remaining <= 0
                ? '<span class="badge badge-green">خالص</span>'
                : `<span class="badge badge-amber">متبقي ${m.remaining} د.ل</span>`
            }
          </td>
          <td>
            <button class="btn btn-primary btn-sm" title="الملف الكامل" onclick="openMemberProfile('${m.id}')">👁️</button>
            <button class="btn btn-success btn-sm" title="تجديد سريع للاشتراك + إيصال" onclick="quickRenewMemberSubscription('${m.id}')">🔄</button>
            <button class="btn btn-secondary btn-sm" title="تجميد الاشتراك مؤقتاً" onclick="freezeMemberSubscription('${m.id}')">❄️</button>
            <button class="btn btn-secondary btn-sm" title="تذكير تجديد عبر واتساب" onclick="sendWhatsAppRenewalReminder('${m.id}')">💬</button>
            <button class="btn btn-secondary btn-sm" title="منحنى تطور الوزن والقياسات" onclick="openMemberProgressHistory('${m.id}')">📈</button>
            <button class="btn btn-secondary btn-sm" title="إيصال مالي / تسجيل دفعة" onclick="openMemberReceiptOrPayment('${m.id}')">🧾</button>
            <button class="btn btn-secondary btn-sm" title="جدول التمرين والغذاء والصور" onclick="openMemberPlansTab('${m.id}')">🥗</button>
            <button class="btn btn-secondary btn-sm" title="تعديل" onclick="editMember('${m.id}')">✏️</button>
            <button class="btn btn-danger btn-sm" title="حذف" onclick="deleteMember('${m.id}')">🗑️</button>
          </td>
        </tr>
      `;
        })
        .join('');
    }

    function openMemberProfile(id) {
      const m = state.members.find(x => x.id === id);
      if (!m) return;
      const ms = m.measurements || {};
      const body = document.getElementById('memberProfileBody');
      body.innerHTML = `
        <div class="grid-2" style="align-items:center;">
          <div>
            <h3 style="margin:0 0 8px;color:#0f766e;">${m.name}</h3>
            <p style="margin:4px 0;"><strong>الباركود:</strong> ${m.id}</p>
            <p style="margin:4px 0;"><strong>العمر:</strong> ${m.age} سنة | <strong>الهاتف:</strong> ${m.phone}</p>
            <p style="margin:4px 0;"><strong>الوزن:</strong> ${m.weight} كجم | <strong>الطول:</strong> ${m.height} سم | <strong>BMI:</strong> ${m.bmi}</p>
            <p style="margin:4px 0;"><strong>الفترة:</strong> ${m.shift} | <strong>المدربة:</strong> ${m.coach}</p>
            <p style="margin:4px 0;"><strong>الأمراض:</strong> ${m.hasDisease === 'نعم' ? (m.diseases.join('، ') || 'نعم') : 'لا يوجد'}</p>
            <p style="margin:4px 0;"><strong>الإصابات:</strong> ${m.hasInjury === 'نعم' ? (m.injuryLocation || 'نعم') : 'لا يوجد'}</p>
          </div>
          <div class="qr-box">
            <div id="profileMemberQr"></div>
            <small style="margin-top:6px;font-weight:700;">${m.id}</small>
          </div>
        </div>
        <div class="form-section-title">قياسات الجسم (سم)</div>
        <div class="grid-4" style="font-size:0.88rem;">
          <div>الذراع اليمنى: <strong>${ms.armRight || '-'}</strong></div>
          <div>الذراع اليسرى: <strong>${ms.armLeft || '-'}</strong></div>
          <div>الفخذ الأيمن: <strong>${ms.thighRight || '-'}</strong></div>
          <div>الفخذ الأيسر: <strong>${ms.thighLeft || '-'}</strong></div>
          <div>المؤخرة: <strong>${ms.glutes || '-'}</strong></div>
          <div>الخصر: <strong>${ms.waist || '-'}</strong></div>
          <div>البطن العلوية: <strong>${ms.upperAbdomen || '-'}</strong></div>
          <div>البطن السفلية: <strong>${ms.lowerAbdomen || '-'}</strong></div>
          <div>الصدر: <strong>${ms.chest || '-'}</strong></div>
          <div>الأكتاف: <strong>${ms.shoulders || '-'}</strong></div>
          <div>السمانة اليمنى: <strong>${ms.calfRight || '-'}</strong></div>
          <div>السمانة اليسرى: <strong>${ms.calfLeft || '-'}</strong></div>
        </div>
        <div class="form-section-title">بيانات الدخول لحساب المشترك</div>
        <p style="margin:6px 0;">اسم المستخدم: <strong>${m.accountUsername || m.phone}</strong> | كلمة المرور: <strong>${m.accountPassword || '1234'}</strong></p>
        <div class="form-section-title">البيانات المالية</div>
        <p style="margin:6px 0;">الإجمالي: <strong>${m.totalFee} د.ل</strong> | المدفوع: <strong>${m.paidAmount} د.ل</strong> | المتبقي: <strong>${m.remaining} د.ل</strong> | طريقة الدفع: <strong>${m.paymentMethod}</strong> (${m.payDate})</p>
        <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap;">
          <button class="btn btn-success" onclick="closeModal('memberProfileModal'); openMemberReceiptOrPayment('${m.id}')">🧾 إصدار إيصال مالي / تسجيل دفعة</button>
          <button class="btn btn-primary" onclick="closeModal('memberProfileModal'); openMemberPlansTab('${m.id}')">🥗 جدول التمرين والتغذية والصور</button>
          <button class="btn btn-secondary" onclick="printMemberCard('${m.id}')">🖨️ طباعة بطاقة العضوية (A4)</button>
          <button class="btn btn-secondary" onclick="closeModal('memberProfileModal')">إغلاق</button>
        </div>
      `;
      document.getElementById('memberProfileModal').classList.add('open');
      setTimeout(() => renderQR('profileMemberQr', m.id, 130), 60);
    }

    // ==================== PRINT A4 CARD & POSTER ====================
    function printMemberCard(id) {
      const m = state.members.find(x => x.id === id);
      if (!m) return;
      const area = document.getElementById('printArea');
      area.innerHTML = `
        <div style="border:3px solid #0f766e;border-radius:18px;padding:24px;max-width:650px;margin:0 auto;font-family:Cairo,sans-serif;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #ccfbf1;padding-bottom:14px;margin-bottom:16px;">
            <div>
              <h1 style="margin:0;color:#0f766e;">${state.club.name}</h1>
              <p style="margin:4px 0 0;color:#475569;">بطاقة عضوية رسمية</p>
            </div>
            <div id="printCardQr"></div>
          </div>
          <p><strong>الاسم:</strong> ${m.name}</p>
          <p><strong>رقم العضوية:</strong> ${m.id}</p>
          <p><strong>الهاتف:</strong> ${m.phone} | <strong>العمر:</strong> ${m.age} سنة</p>
          <p><strong>فترة التمارين:</strong> ${m.shift} | <strong>المدربة:</strong> ${m.coach}</p>
          <p><strong>تاريخ التسجيل:</strong> ${m.payDate} | <strong>المدفوع:</strong> ${m.paidAmount} د.ل (المتبقي: ${m.remaining} د.ل)</p>
          <hr style="margin:18px 0;border:none;border-top:1px dashed #cbd5e1;" />
          <p style="font-size:0.85rem;color:#475569;margin:0;">العنوان: ${state.club.address} | إدارة النظام: عمر الطابوني (0923482662)</p>
        </div>
      `;
      renderQR('printCardQr', m.id, 110);
      setTimeout(() => window.print(), 250);
    }

    function printInstallPoster() {
      const appUrl = state.club.appUrl || window.location.href;
      const area = document.getElementById('printArea');
      area.innerHTML = `
        <div style="text-align:center;border:4px solid #0f766e;border-radius:24px;padding:40px 28px;font-family:Cairo,sans-serif;">
          <h1 style="color:#0f766e;font-size:2.2rem;margin:0 0 10px;">${state.club.name}</h1>
          <p style="font-size:1.2rem;color:#334155;margin:0 0 28px;">امسح الباركود بكاميرا هاتفك لتثبيت التطبيق الرسمي للنادي</p>
          <div id="printPosterQr" style="display:inline-block;padding:18px;border:2px dashed #14b8a6;border-radius:16px;"></div>
          <p style="margin-top:22px;font-size:1rem;color:#0f766e;font-weight:700;word-break:break-all;">${appUrl}</p>
          <hr style="margin:28px 0;border:none;border-top:1px solid #cbd5e1;" />
          <p style="font-size:1rem;color:#1e293b;"><strong>العنوان:</strong> ${state.club.address}</p>
          <p style="font-size:0.95rem;color:#475569;">تطوير وإدارة النظام: عمر الطابوني | الهاتف: 0923482662 | tabnet2020@gmail.com</p>
        </div>
      `;
      renderQR('printPosterQr', appUrl, 240);
      setTimeout(() => window.print(), 250);
    }

    // ==================== BARCODE CHECK-IN & ATTENDANCE ====================
    function playScanBeep(isOk = true) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = isOk ? 'sine' : 'sawtooth';
        osc.frequency.setValueAtTime(isOk ? 880 : 260, ctx.currentTime);
        if (isOk) {
          osc.frequency.setValueAtTime(1175, ctx.currentTime + 0.11);
        } else {
          osc.frequency.setValueAtTime(190, ctx.currentTime + 0.14);
        }
        gain.gain.setValueAtTime(0.14, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.29);
      } catch (_) {}
    }

    function checkInByBarcode(codeOverride) {
      if (state.isGuestPreview) return showToast('⛔ وضع الزائر للمعاينة فقط');
      const code = normalizeDigits(codeOverride || document.getElementById('manualBarcodeInput').value || '').trim();
      if (!code) return showToast('يرجى إدخال أو مسح رمز الباركود');
      const m = state.members.find((x) => x.id.toLowerCase() === code.toLowerCase());
      const box = document.getElementById('scanResultBox');
      if (!m) {
        playScanBeep(false);
        box.innerHTML = `<div style="color:#dc2626;font-weight:800;">❌ لم يتم العثور على مشترك بهذا الباركود: ${code}</div>`;
        return;
      }

      const subStatus = computeSubscriptionStatus(m);
      const isBlocked = subStatus.code === 'expired' || subStatus.code === 'frozen';

      if (isBlocked) {
        playScanBeep(false);
        box.innerHTML = `
          <div style="text-align:right;background:#fef2f2;padding:16px;border-radius:12px;border:2px solid #f87171;">
            <h3 style="margin:0 0 8px;color:#dc2626;">⛔ تنبيه: لا يمكن تسجيل الدخول — ${subStatus.label}</h3>
            <p style="margin:4px 0;"><strong>الاسم:</strong> ${m.name} (${m.id})</p>
            <p style="margin:4px 0;"><strong>الباقة:</strong> ${m.packageType || 'شهري'} | <strong>تاريخ الانتهاء:</strong> ${subStatus.endDate}</p>
            <p style="margin:4px 0;"><strong>الحالة المالية:</strong> ${m.remaining <= 0 ? 'خالص الدفع' : 'متبقي ' + m.remaining + ' د.ل'}</p>
            <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-success btn-sm" onclick="quickRenewMemberSubscription('${m.id}')">🔄 تجديد الاشتراك الآن + إيصال</button>
              <button class="btn btn-secondary btn-sm" onclick="sendWhatsAppRenewalReminder('${m.id}')">💬 إرسال تذكير واتساب</button>
              <button class="btn btn-primary btn-sm" onclick="openMemberProfile('${m.id}')">👁️ الملف الكامل</button>
            </div>
          </div>
        `;
        document.getElementById('manualBarcodeInput').value = '';
        showToast('⛔ اشتراك المشترك منتهي أو مجمّد!');
        return;
      }

      if (m.packageType === 'باقة حصص محددة' && Number(m.sessionsTotal) > 0) {
        m.sessionsUsed = (Number(m.sessionsUsed) || 0) + 1;
        cloudUpsertMember(m).catch(() => {});
      }

      const updatedStatus = computeSubscriptionStatus(m);
      const record = {
        time: new Date().toLocaleString('ar-LY'),
        dateKey: new Date().toISOString().split('T')[0],
        memberId: m.id,
        memberName: m.name,
        shift: m.shift,
        coach: m.coach
      };
      state.attendance.unshift(record);
      persist();
      cloudAddAttendance(record).catch(() => {});
      playScanBeep(true);
      renderStats();
      renderMembersTable();
      renderAttendanceTable();
      logVisitorAction('تسجيل حضور بالباركود: ' + m.name);

      box.innerHTML = `
        <div style="text-align:right;background:#f0fdfa;padding:16px;border-radius:12px;border:1.5px solid #99f6e4;">
          <h3 style="margin:0 0 8px;color:#059669;">✅ تم تسجيل الحضور بنجاح</h3>
          <p style="margin:4px 0;"><strong>الاسم:</strong> ${m.name} (${m.id})</p>
          <p style="margin:4px 0;"><strong>حالة الاشتراك:</strong> <span class="badge ${updatedStatus.badgeClass}">${updatedStatus.label}</span> (ينتهي: ${updatedStatus.endDate})</p>
          <p style="margin:4px 0;"><strong>الفترة:</strong> ${m.shift} | <strong>المدربة:</strong> ${m.coach}</p>
          <p style="margin:4px 0;"><strong>الحالة المالية:</strong> ${m.remaining <= 0 ? 'خالص الدفع' : 'متبقي ' + m.remaining + ' د.ل'}</p>
          <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" onclick="openMemberProfile('${m.id}')">عرض الملف الكامل</button>
            <button class="btn btn-success btn-sm" onclick="quickRenewMemberSubscription('${m.id}')">🔄 تجديد الاشتراك</button>
          </div>
        </div>
      `;
      document.getElementById('manualBarcodeInput').value = '';
      showToast('تم تسجيل حضور: ' + m.name);
    }

    function startCameraScanner() {
      if (typeof Html5Qrcode === 'undefined') return showToast('مكتبة الكاميرا غير متوفرة حالياً');
      stopCameraScanner();
      state.scanner = new Html5Qrcode('qrReader');
      state.scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          stopCameraScanner();
          checkInByBarcode(decodedText);
        }
      ).catch(() => showToast('تعذر فتح الكاميرا — تأكد من منح الإذن وتشغيل الموقع عبر HTTPS'));
    }

    function stopCameraScanner() {
      if (state.scanner) {
        state.scanner.stop().catch(() => {}).finally(() => { state.scanner = null; });
      }
    }

    function renderAttendanceTable() {
      const tbody = document.getElementById('attendanceTbody');
      if (!state.attendance.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:18px;">لا توجد سجلات حضور بعد.</td></tr>';
        return;
      }
      tbody.innerHTML = state.attendance.slice(0, 100).map(a => `
        <tr>
          <td>${a.time}</td>
          <td><strong>${a.memberId}</strong></td>
          <td>${a.memberName}</td>
          <td><span class="badge badge-teal">${a.shift}</span></td>
          <td>${a.coach}</td>
        </tr>
      `).join('');
    }

    // ==================== USERS MANAGEMENT ====================
    async function addUser(e) {
      e.preventDefault();
      const username = normalizeDigits(document.getElementById('uUsername').value).trim();
      if (state.users.some(u => normalizeDigits(u.username).trim().toLowerCase() === username.toLowerCase())) {
        return showToast('اسم المستخدم موجود مسبقاً');
      }
      const user = {
        id: 'USR-' + Date.now(),
        fullName: document.getElementById('uFullName').value.trim(),
        username,
        password: normalizeDigits(document.getElementById('uPassword').value).trim(),
        role: document.getElementById('uRole').value,
        active: true,
        protected: false
      };
      state.users.push(user);
      persist();
      const cloudRes = await cloudUpsertUser(user);
      renderUsersTable();
      renderCoachesDatalist();
      document.getElementById('userForm').reset();
      logVisitorAction('إضافة مستخدم جديد: ' + user.fullName);
      if (isCloudEnabled()) {
        if (cloudRes.ok) {
          showToast('☁️ تمت إضافة المستخدم ومزامنته مع السحابة بنجاح');
        } else {
          showToast('⚠️ تمت إضافة المستخدم محلياً فقط (خطأ سحابة: ' + (cloudRes.error || 'غير معروف') + ')');
        }
      } else {
        showToast('تمت إضافة المستخدم محلياً بنجاح');
      }
    }

    function toggleUserStatus(id) {
      const u = state.users.find(x => x.id === id);
      if (!u || u.protected) return;
      u.active = !u.active;
      persist();
      cloudUpsertUser(u).catch(() => {});
      renderUsersTable();
    }

    function deleteUser(id) {
      const u = state.users.find(x => x.id === id);
      if (!u || u.protected) return showToast('لا يمكن حذف الأدمن الرئيسي للنظام');
      if (!confirm('حذف المستخدم ' + u.fullName + '؟')) return;
      state.users = state.users.filter(x => x.id !== id);
      persist();
      cloudDeleteUser(id).catch(() => {});
      renderUsersTable();
      logVisitorAction('حذف مستخدم: ' + u.fullName);
    }

    function renderUsersTable() {
      const tbody = document.getElementById('usersTbody');
      tbody.innerHTML = state.users.map(u => `
        <tr>
          <td><strong>${u.protected ? 'الأدمن الرئيسي' : u.fullName}</strong> ${u.protected ? '<span class="badge badge-teal">مسؤول النظام</span>' : ''}</td>
          <td>${u.protected ? '••••••••' : u.username}</td>
          <td>${u.role}</td>
          <td>${u.active ? '<span class="badge badge-green">نشط</span>' : '<span class="badge badge-red">معطل</span>'}</td>
          <td>
            ${u.protected ? '<span style="color:#64748b;font-size:0.8rem;">محمي</span>' : `
              <button class="btn btn-secondary btn-sm" onclick="toggleUserStatus('${u.id}')">${u.active ? 'تعطيل' : 'تفعيل'}</button>
              <button class="btn btn-danger btn-sm" onclick="deleteUser('${u.id}')">حذف</button>
            `}
          </td>
        </tr>
      `).join('');
    }

    function openLoginModal() {
      document.getElementById('loginUsername').value = '';
      document.getElementById('loginPassword').value = '';
      document.getElementById('loginModal').classList.add('open');
    }

    function findAccountByCredentials(un, pw) {
      const normUn = normalizeDigits(un).trim().toLowerCase();
      const normPw = normalizeDigits(pw).trim();

      const staff = state.users.find(
        (u) =>
          normalizeDigits(u.username).trim().toLowerCase() === normUn &&
          verifyPasswordMatch(u.password, normPw)
      );
      if (staff) return staff;

      const member = state.members.find(
        (m) =>
          (normalizeDigits(m.accountUsername).trim().toLowerCase() === normUn ||
            normalizeDigits(m.phone).trim().toLowerCase() === normUn) &&
          verifyPasswordMatch(m.accountPassword || '1234', normPw)
      );
      if (member) {
        return {
          id: member.id,
          fullName: member.name,
          username: member.accountUsername || member.phone,
          role: 'مشترك',
          memberId: member.id,
          active: true,
          protected: false
        };
      }
      return null;
    }

    function applyRoleVisibility() {
      const u = state.activeUser;
      const navGrid = document.querySelector('.nav-grid');
      const usersBtn = document.getElementById('usersNavBtn');

      if (state.isGuestPreview) {
        if (navGrid) navGrid.style.display = 'grid';
        const guestTabs = new Set(['dashboard', 'register', 'plans', 'location']);
        document.querySelectorAll('.sport-btn').forEach((btn) => {
          const tab = btn.dataset.tab;
          btn.style.display = guestTabs.has(tab) ? 'flex' : 'none';
          if (tab === 'register') {
            const lbl = btn.querySelector('span:last-child');
            if (lbl) lbl.textContent = 'خيارات التسجيل';
          }
        });
        applyGuestReadOnlyLock(true);
        return;
      }

      // Restore normal tab visibility & register tab label when logged in
      document.querySelectorAll('.sport-btn').forEach((btn) => {
        btn.style.display = 'flex';
        if (btn.dataset.tab === 'register') {
          const lbl = btn.querySelector('span:last-child');
          if (lbl) lbl.textContent = 'تسجيل مشترك';
        }
      });
      applyGuestReadOnlyLock(false);

      if (!u) return;

      if (u.role === 'مشترك') {
        // Hide staff navigation and show Member Personal Portal
        if (navGrid) navGrid.style.display = 'none';
        document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
        const portal = document.getElementById('tab-member-portal');
        if (portal) portal.classList.add('active');
        renderMemberPortal(u.memberId);
      } else {
        if (navGrid) navGrid.style.display = 'grid';
        const isDirectorAdmin = u.protected || u.role === 'الأدمن الرئيسي' || u.role === 'أدمن';
        const hasFullPermissions = isDirectorAdmin || u.role === 'مدرب' || u.role === 'مدربة';
        const financeBtn = document.getElementById('financeNavBtn');
        if (financeBtn) financeBtn.style.display = isDirectorAdmin ? 'flex' : 'none';
        if (usersBtn) usersBtn.style.display = hasFullPermissions ? 'flex' : 'none';
        // Ensure a valid tab is active
        const portal = document.getElementById('tab-member-portal');
        if (portal && portal.classList.contains('active')) {
          switchTab('dashboard', document.querySelector('[data-tab=dashboard]'));
        }
      }
    }

    function renderMemberPortal(memberId) {
      const m = state.members.find(x => x.id === memberId);
      const body = document.getElementById('memberPortalBody');
      const attBody = document.getElementById('memberPortalAttendanceTbody');
      const printBtn = document.getElementById('portalPrintCardBtn');
      if (!m || !body) return;
      const ms = m.measurements || {};
      if (printBtn) printBtn.onclick = () => printMemberCard(m.id);

      body.innerHTML = `
        <div class="grid-2" style="align-items:center;">
          <div>
            <h3 style="margin:0 0 8px;color:#0f766e;">مرحباً، ${m.name}</h3>
            <p style="margin:4px 0;"><strong>رقم العضوية (الباركود):</strong> ${m.id}</p>
            <p style="margin:4px 0;"><strong>العمر:</strong> ${m.age} سنة | <strong>الهاتف:</strong> ${m.phone}</p>
            <p style="margin:4px 0;"><strong>الوزن:</strong> ${m.weight} كجم | <strong>الطول:</strong> ${m.height} سم | <strong>BMI:</strong> ${m.bmi}</p>
            <p style="margin:4px 0;"><strong>فترة التمارين:</strong> ${m.shift} | <strong>المدرب/المدربة:</strong> ${m.coach}</p>
          </div>
          <div class="qr-box">
            <div id="portalMemberQr"></div>
            <small style="margin-top:6px;font-weight:700;">${m.id}</small>
          </div>
        </div>
        <div class="form-section-title">قياسات الجسم (سم)</div>
        <div class="grid-4" style="font-size:0.88rem;">
          <div>الذراع اليمنى: <strong>${ms.armRight || '-'}</strong></div>
          <div>الذراع اليسرى: <strong>${ms.armLeft || '-'}</strong></div>
          <div>الفخذ الأيمن: <strong>${ms.thighRight || '-'}</strong></div>
          <div>الفخذ الأيسر: <strong>${ms.thighLeft || '-'}</strong></div>
          <div>المؤخرة: <strong>${ms.glutes || '-'}</strong></div>
          <div>الخصر: <strong>${ms.waist || '-'}</strong></div>
          <div>البطن العلوية: <strong>${ms.upperAbdomen || '-'}</strong></div>
          <div>البطن السفلية: <strong>${ms.lowerAbdomen || '-'}</strong></div>
          <div>الصدر: <strong>${ms.chest || '-'}</strong></div>
          <div>الأكتاف: <strong>${ms.shoulders || '-'}</strong></div>
          <div>السمانة اليمنى: <strong>${ms.calfRight || '-'}</strong></div>
          <div>السمانة اليسرى: <strong>${ms.calfLeft || '-'}</strong></div>
        </div>
        <div class="form-section-title">الحالة المالية</div>
        <p style="margin:6px 0;">الاشتراك: <strong>${m.totalFee} د.ل</strong> | المدفوع: <strong>${m.paidAmount} د.ل</strong> | المتبقي: <strong>${m.remaining} د.ل</strong></p>
      `;
      setTimeout(() => renderQR('portalMemberQr', m.id, 135), 60);
      const progBox = document.getElementById('memberPortalProgressBox');
      if (progBox) {
        const hist = Array.isArray(m.measurementsHistory) ? m.measurementsHistory : [];
        progBox.innerHTML = `
          <div class="form-section-title">📈 تطور وزني وقياسات جسمي (${hist.length} قياس مسجّل)</div>
          <div class="progress-chart-wrap">${buildProgressChartSvg(hist, 'weight')}</div>
        `;
      }

      // Render Member Workout & Diet Plan in Portal
      const planBody = document.getElementById('memberPortalPlanBody');
      const printPlanBtn = document.getElementById('portalPrintPlanBtn');
      if (printPlanBtn) printPlanBtn.onclick = () => printSelectedMemberPlan(m.id);
      const p = m.plan;
      if (planBody) {
        if (!p) {
          planBody.innerHTML = '<p style="color:#64748b;text-align:center;padding:14px;">لم يقم المدرب بإضافة جدول التمرين والنظام الغذائي بعد.</p>';
        } else {
          planBody.innerHTML = `
            <p style="margin:0 0 10px;font-size:0.82rem;color:#64748b;">آخر تحديث: ${p.updatedAt || ''} • بواسطة: <strong>${p.updatedBy || m.coach}</strong></p>
            <div class="form-section-title">🏋️ جدول التمرين الأسبوعي</div>
            <div class="plan-grid">
              <div class="plan-box"><h4>السبت</h4><p>${p.sat || '—'}</p></div>
              <div class="plan-box"><h4>الأحد</h4><p>${p.sun || '—'}</p></div>
              <div class="plan-box"><h4>الإثنين</h4><p>${p.mon || '—'}</p></div>
              <div class="plan-box"><h4>الثلاثاء</h4><p>${p.tue || '—'}</p></div>
              <div class="plan-box"><h4>الأربعاء</h4><p>${p.wed || '—'}</p></div>
              <div class="plan-box"><h4>الخميس</h4><p>${p.thu || '—'}</p></div>
              <div class="plan-box"><h4>الجمعة</h4><p>${p.fri || '—'}</p></div>
              <div class="plan-box"><h4>ملاحظات التمرين</h4><p>${p.workoutNotes || '—'}</p></div>
            </div>
            <div class="form-section-title">🥗 النظام الغذائي اليومي</div>
            <div class="plan-grid">
              <div class="plan-box"><h4>الإفطار</h4><p>${p.breakfast || '—'}</p></div>
              <div class="plan-box"><h4>وجبة خفيفة 1</h4><p>${p.snack1 || '—'}</p></div>
              <div class="plan-box"><h4>الغداء</h4><p>${p.lunch || '—'}</p></div>
              <div class="plan-box"><h4>وجبة خفيفة 2</h4><p>${p.snack2 || '—'}</p></div>
              <div class="plan-box"><h4>العشاء</h4><p>${p.dinner || '—'}</p></div>
              <div class="plan-box"><h4>السوائل والمكملات</h4><p>${p.supplements || '—'}</p></div>
            </div>
          `;
        }
      }

      // Render Member Shared Images Gallery
      renderSharedImagesGallery(m.id, 'memberPortalImagesGallery', false);

      const myAtt = state.attendance.filter(a => a.memberId === m.id);
      if (!myAtt.length) {
        attBody.innerHTML = '<tr><td colspan="3" style="text-align:center;color:#64748b;padding:16px;">لا توجد سجلات حضور مسجلة بعد.</td></tr>';
      } else {
        attBody.innerHTML = myAtt.map(a => `
          <tr><td>${a.time}</td><td><span class="badge badge-teal">${a.shift}</span></td><td>${a.coach}</td></tr>
        `).join('');
      }
    }

    function renderCoachesDatalist() {
      const dl = document.getElementById('coachesDatalist');
      if (!dl) return;
      const coaches = state.users.filter(u => (u.role === 'مدرب' || u.role === 'مدربة') && u.active);
      dl.innerHTML = coaches.map(c => `<option value="${c.fullName}"></option>`).join('');
    }

    async function performModalLogin() {
      state.isGuestPreview = false;
      const btn = document.getElementById('modalLoginSubmitBtn');
      const un = normalizeDigits(document.getElementById('loginUsername').value).trim();
      const pw = normalizeDigits(document.getElementById('loginPassword').value).trim();
      if (!un || !pw) return showToast('يرجى إدخال اسم المستخدم وكلمة المرور');

      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ جاري التحقق والمزامنة...';
      }
      try {
        if (isCloudEnabled()) await syncFromCloud(false);
        let found = findAccountByCredentials(un, pw);
        if (!found && isCloudEnabled()) {
          found = await cloudAuthenticateDirect(un, pw);
          if (found) await syncFromCloud(false);
        }
        if (!found) {
          return showToast('❌ اسم المستخدم أو كلمة المرور غير صحيحة');
        }
        if (!found.active) return showToast('⛔ هذا الحساب معطّل حالياً');

        state.activeUser = found;
        persist();
        document.getElementById('activationGate').classList.remove('active');
        document.getElementById('loginGate').classList.remove('active');
        document.getElementById('publicHomeView').classList.remove('active');
        document.getElementById('appShell').classList.add('unlocked');
        renderAll();
        showMobileInstallSheetIfNeeded();
        closeModal('loginModal');
        logVisitorAction(
          'تسجيل دخول / تبديل حساب: ' +
            (found.protected ? 'الأدمن الرئيسي' : `${found.fullName} (${found.role})`)
        );
        showToast('مرحباً بك، ' + (found.protected ? 'الأدمن الرئيسي' : found.fullName));
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = '🔐 دخول';
        }
      }
    }


    // ==================== WORKOUT, DIET PLANS & SHARED LAB IMAGES ====================
    function openMemberPlansTab(memberId) {
      switchTab('plans', document.querySelector('[data-tab=plans]'));
      renderPlanMemberSelect(memberId);
      loadSelectedMemberPlan();
    }

    function renderPlanMemberSelect(preselectId) {
      const sel = document.getElementById('planMemberSelect');
      if (!sel) return;
      const currentVal = preselectId || sel.value;
      if (!state.members.length) {
        sel.innerHTML = '<option value="">لا يوجد مشتركون مسجلون بعد</option>';
        return;
      }
      sel.innerHTML = state.members.map(m =>
        `<option value="${m.id}">${m.name} (${m.id}) — المدرب: ${m.coach || 'غير محدد'}</option>`
      ).join('');
      if (currentVal && state.members.some(m => m.id === currentVal)) {
        sel.value = currentVal;
      }
    }

    function loadSelectedMemberPlan() {
      const sel = document.getElementById('planMemberSelect');
      const healthBox = document.getElementById('planMemberHealthSummary');
      const meta = document.getElementById('planUpdatedMeta');
      const gallery = document.getElementById('staffSharedImagesGallery');
      const m = state.members.find(x => x.id === (sel ? sel.value : ''));

      const fields = ['planSat','planSun','planMon','planTue','planWed','planThu','planFri','planWorkoutNotes',
                      'dietBreakfast','dietSnack1','dietLunch','dietSnack2','dietDinner','dietSupplements'];
      if (!m) {
        fields.forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        if (healthBox) healthBox.style.display = 'none';
        if (meta) meta.textContent = '';
        if (gallery) gallery.innerHTML = '<p style="color:#64748b;">اختر مشتركاً لعرض صوره المشتركة.</p>';
        return;
      }

      if (healthBox) {
        const dis = m.hasDisease === 'نعم' ? (m.diseases?.join('، ') || 'نعم') : 'لا يوجد';
        const inj = m.hasInjury === 'نعم' ? (m.injuryLocation || 'نعم') : 'لا يوجد';
        healthBox.style.display = 'block';
        healthBox.innerHTML = `<strong>ملخص صحي للمشترك (${m.name}):</strong> الوزن: ${m.weight} كجم | الطول: ${m.height} سم | BMI: ${m.bmi || '-'} | <strong>الأمراض:</strong> ${dis} | <strong>الإصابات:</strong> ${inj}`;
      }

      const p = m.plan || {};
      document.getElementById('planSat').value = p.sat || '';
      document.getElementById('planSun').value = p.sun || '';
      document.getElementById('planMon').value = p.mon || '';
      document.getElementById('planTue').value = p.tue || '';
      document.getElementById('planWed').value = p.wed || '';
      document.getElementById('planThu').value = p.thu || '';
      document.getElementById('planFri').value = p.fri || '';
      document.getElementById('planWorkoutNotes').value = p.workoutNotes || '';
      document.getElementById('dietBreakfast').value = p.breakfast || '';
      document.getElementById('dietSnack1').value = p.snack1 || '';
      document.getElementById('dietLunch').value = p.lunch || '';
      document.getElementById('dietSnack2').value = p.snack2 || '';
      document.getElementById('dietDinner').value = p.dinner || '';
      document.getElementById('dietSupplements').value = p.supplements || '';

      if (meta) {
        meta.textContent = p.updatedAt ? `آخر تحديث: ${p.updatedAt} بواسطة ${p.updatedBy || 'المدرب'}` : 'لم يتم إعداد برنامج لهذا المشترك بعد.';
      }

      renderSharedImagesGallery(m.id, 'staffSharedImagesGallery', true);
    }

    function saveMemberPlan(e) {
      e.preventDefault();
      if (state.isGuestPreview) return showToast('⛔ وضع الزائر للمعاينة فقط — لا يمكن التعديل');
      const memberId = document.getElementById('planMemberSelect').value;
      const m = state.members.find(x => x.id === memberId);
      if (!m) return showToast('يرجى اختيار مشترك أولاً');

      m.plan = {
        sat: document.getElementById('planSat').value.trim(),
        sun: document.getElementById('planSun').value.trim(),
        mon: document.getElementById('planMon').value.trim(),
        tue: document.getElementById('planTue').value.trim(),
        wed: document.getElementById('planWed').value.trim(),
        thu: document.getElementById('planThu').value.trim(),
        fri: document.getElementById('planFri').value.trim(),
        workoutNotes: document.getElementById('planWorkoutNotes').value.trim(),
        breakfast: document.getElementById('dietBreakfast').value.trim(),
        snack1: document.getElementById('dietSnack1').value.trim(),
        lunch: document.getElementById('dietLunch').value.trim(),
        snack2: document.getElementById('dietSnack2').value.trim(),
        dinner: document.getElementById('dietDinner').value.trim(),
        supplements: document.getElementById('dietSupplements').value.trim(),
        updatedAt: new Date().toLocaleString('ar-LY'),
        updatedBy: state.activeUser ? (state.activeUser.protected ? 'الأدمن الرئيسي' : state.activeUser.fullName) : 'المدرب'
      };
      persist();
      cloudSavePlan(m.id, m.plan).catch(() => {});
      loadSelectedMemberPlan();
      logVisitorAction('تحديث جدول التمرين والغذاء للمشترك: ' + m.name);
      showToast('✅ تم حفظ جدول التمرين والنظام الغذائي بنجاح');
    }

    function compressImageFile(file, maxDim = 1024, quality = 0.72) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const img = new Image();
          img.onload = () => {
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', quality));
          };
          img.onerror = reject;
          img.src = ev.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }

    async function uploadMemberImage(e, sourceMode) {
      e.preventDefault();
      if (state.isGuestPreview) return showToast('⛔ وضع الزائر للمعاينة فقط — لا يمكن رفع ملفات');
      const memberId = sourceMode === 'member'
        ? (state.activeUser && state.activeUser.memberId)
        : document.getElementById('planMemberSelect').value;

      const m = state.members.find(x => x.id === memberId);
      if (!m) return showToast('يرجى اختيار مشترك أولاً');

      const fileInput = document.getElementById(sourceMode === 'member' ? 'memberImgFile' : 'staffImgFile');
      const catEl = document.getElementById(sourceMode === 'member' ? 'memberImgCategory' : 'staffImgCategory');
      const noteEl = document.getElementById(sourceMode === 'member' ? 'memberImgNote' : 'staffImgNote');

      const file = fileInput && fileInput.files && fileInput.files[0];
      if (!file) return showToast('يرجى اختيار صورة');

      try {
        const dataUrl = await compressImageFile(file, 1024, 0.72);
        if (!Array.isArray(m.sharedImages)) m.sharedImages = [];
        m.sharedImages.unshift({
          id: 'IMG-' + Date.now(),
          dataUrl,
          category: catEl.value,
          note: noteEl.value.trim(),
          sharedWithCoach: m.coach || 'المدرب',
          uploadedBy: state.activeUser ? (state.activeUser.protected ? 'الأدمن الرئيسي' : state.activeUser.fullName) : m.name,
          uploadedAt: new Date().toLocaleString('ar-LY'),
          coachReply: ''
        });
        try {
          persist();
        } catch (quotaErr) {
          m.sharedImages.shift();
          return showToast('⚠️ مساحة التخزين ممتلئة — احذف بعض الصور القديمة أولاً');
        }

        fileInput.value = '';
        noteEl.value = '';
        if (sourceMode === 'member') {
          renderSharedImagesGallery(m.id, 'memberPortalImagesGallery', false);
        } else {
          renderSharedImagesGallery(m.id, 'staffSharedImagesGallery', true);
        }
        cloudAddImage(m.id, m.sharedImages[0])
          .then((res) => {
            if (res && res.url && res.url !== m.sharedImages[0].dataUrl) {
              m.sharedImages[0].dataUrl = res.url;
              persist();
            }
          })
          .catch(() => {});
        logVisitorAction(`رفع صورة (${catEl.value}) للمشترك: ${m.name}`);
        showToast('✅ تم رفع الصورة ومشاركتها مع المدرب بنجاح');
      } catch (err) {
        showToast('❌ تعذر معالجة الصورة، يرجى تجربة صورة أخرى');
      }
    }

    function saveCoachImageReply(memberId, imgId) {
      const m = state.members.find(x => x.id === memberId);
      if (!m || !m.sharedImages) return;
      const img = m.sharedImages.find(i => i.id === imgId);
      if (!img) return;
      const input = document.getElementById('reply-' + imgId);
      if (!input) return;
      img.coachReply = input.value.trim();
      img.repliedBy = state.activeUser ? (state.activeUser.protected ? 'الأدمن الرئيسي' : state.activeUser.fullName) : 'المدرب';
      img.repliedAt = new Date().toLocaleString('ar-LY');
      persist();
      cloudAddImage(memberId, img).catch(() => {});
      renderSharedImagesGallery(memberId, 'staffSharedImagesGallery', true);
      logVisitorAction('إضافة رد المدرب على صورة تحليل للمشترك: ' + m.name);
      showToast('✅ تم حفظ رد المدرب على الصورة');
    }

    function deleteSharedImage(memberId, imgId, galleryContainerId, canReply) {
      if (!confirm('هل تريد حذف هذه الصورة؟')) return;
      const m = state.members.find(x => x.id === memberId);
      if (!m || !m.sharedImages) return;
      m.sharedImages = m.sharedImages.filter(i => i.id !== imgId);
      persist();
      cloudDeleteImage(imgId).catch(() => {});
      renderSharedImagesGallery(memberId, galleryContainerId, canReply);
      showToast('تم حذف الصورة');
    }

    function openImageLightbox(memberId, imgId) {
      const m = state.members.find(x => x.id === memberId);
      if (!m || !m.sharedImages) return;
      const img = m.sharedImages.find(i => i.id === imgId);
      if (!img) return;
      document.getElementById('lightboxTitle').textContent = `🖼️ ${img.category} — ${m.name}`;
      document.getElementById('lightboxImgEl').src = img.dataUrl;
      document.getElementById('lightboxMeta').innerHTML = `<strong>الملاحظة:</strong> ${img.note || 'لا توجد ملاحظة'} | <strong>بواسطة:</strong> ${img.uploadedBy} (${img.uploadedAt})`;
      const rep = document.getElementById('lightboxReply');
      if (img.coachReply) {
        rep.style.display = 'block';
        rep.innerHTML = `<strong>رد المدرب (${img.repliedBy || ''}):</strong> ${img.coachReply}`;
      } else {
        rep.style.display = 'none';
      }
      const dl = document.getElementById('lightboxDownloadBtn');
      dl.href = img.dataUrl;
      dl.download = `${m.name}_${img.category}.jpg`;
      document.getElementById('imageLightboxModal').classList.add('open');
    }

    function renderSharedImagesGallery(memberId, containerId, canReply) {
      const el = document.getElementById(containerId);
      if (!el) return;
      const m = state.members.find(x => x.id === memberId);
      const imgs = (m && Array.isArray(m.sharedImages)) ? m.sharedImages : [];
      if (!imgs.length) {
        el.innerHTML = '<p style="color:#64748b;grid-column:1/-1;text-align:center;padding:14px;">لا توجد صور تحاليل أو مرفقات مشتركة بعد.</p>';
        return;
      }
      el.innerHTML = imgs.map(img => `
        <div class="shared-img-card">
          <img src="${img.dataUrl}" class="shared-img-thumb" alt="${img.category}" onclick="openImageLightbox('${memberId}', '${img.id}')" />
          <div class="shared-img-body">
            <div><span class="badge badge-teal">${img.category}</span></div>
            <div style="font-weight:700;color:#1e293b;">${img.note || 'بدون ملاحظة'}</div>
            <div style="font-size:0.76rem;color:#64748b;">📅 ${img.uploadedAt} • مشترك مع: ${img.sharedWithCoach || 'المدرب'}</div>
            ${img.coachReply ? `<div class="coach-reply-box"><strong>💬 رد المدرب:</strong> ${img.coachReply}</div>` : ''}
            ${canReply ? `
              <div style="display:flex;gap:6px;margin-top:4px;">
                <input type="text" id="reply-${img.id}" value="${(img.coachReply || '').replace(/"/g, '&quot;')}" placeholder="اكتب رد/ملاحظة المدرب..." style="padding:6px 8px;font-size:0.8rem;" />
                <button class="btn btn-primary btn-sm" onclick="saveCoachImageReply('${memberId}', '${img.id}')">حفظ</button>
              </div>
            ` : ''}
            <div style="display:flex;gap:6px;margin-top:auto;padding-top:6px;">
              <button class="btn btn-secondary btn-sm" style="flex:1;" onclick="openImageLightbox('${memberId}', '${img.id}')">🔍 تكبير</button>
              <button class="btn btn-danger btn-sm" onclick="deleteSharedImage('${memberId}', '${img.id}', '${containerId}', ${canReply})">🗑️</button>
            </div>
          </div>
        </div>
      `).join('');
    }

    function printSelectedMemberPlan(memberIdOverride) {
      const memberId = memberIdOverride || document.getElementById('planMemberSelect')?.value;
      const m = state.members.find(x => x.id === memberId);
      if (!m) return showToast('يرجى اختيار مشترك أولاً');
      const p = m.plan || {};
      const area = document.getElementById('printArea');
      area.innerHTML = `
        <div style="font-family:Cairo,sans-serif;border:3px solid #0f766e;border-radius:16px;padding:22px;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #ccfbf1;padding-bottom:10px;margin-bottom:14px;">
            <div>
              <h1 style="margin:0;color:#0f766e;font-size:1.5rem;">${state.club.name}</h1>
              <p style="margin:2px 0 0;color:#475569;">برنامج التمرين والنظام الغذائي</p>
            </div>
            <div style="text-align:left;font-size:0.88rem;">
              <div><strong>المشترك:</strong> ${m.name} (${m.id})</div>
              <div><strong>المدرب/المدربة:</strong> ${m.coach || '-'} | <strong>BMI:</strong> ${m.bmi || '-'}</div>
            </div>
          </div>
          <h3 style="background:#f0fdfa;padding:6px 10px;color:#0f766e;border-right:4px solid #0f766e;">🏋️ جدول التمرين الأسبوعي</h3>
          <table style="width:100%;border-collapse:collapse;font-size:0.86rem;margin-bottom:14px;">
            <tr><th style="border:1px solid #cbd5e1;padding:6px;width:90px;">السبت</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.sat || '—'}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:6px;">الأحد</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.sun || '—'}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:6px;">الإثنين</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.mon || '—'}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:6px;">الثلاثاء</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.tue || '—'}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:6px;">الأربعاء</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.wed || '—'}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:6px;">الخميس</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.thu || '—'}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:6px;">الجمعة</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.fri || '—'}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:6px;">ملاحظات</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.workoutNotes || '—'}</td></tr>
          </table>
          <h3 style="background:#f0fdfa;padding:6px 10px;color:#0f766e;border-right:4px solid #0f766e;">🥗 النظام الغذائي اليومي</h3>
          <table style="width:100%;border-collapse:collapse;font-size:0.86rem;">
            <tr><th style="border:1px solid #cbd5e1;padding:6px;width:130px;">الإفطار</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.breakfast || '—'}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:6px;">سناك 1</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.snack1 || '—'}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:6px;">الغداء</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.lunch || '—'}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:6px;">سناك 2</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.snack2 || '—'}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:6px;">العشاء</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.dinner || '—'}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:6px;">السوائل والمكملات</th><td style="border:1px solid #cbd5e1;padding:6px;">${p.supplements || '—'}</td></tr>
          </table>
          <p style="margin-top:16px;font-size:0.8rem;color:#475569;">العنوان: ${state.club.address} | إدارة النظام: عمر الطابوني (0923482662)</p>
        </div>
      `;
      setTimeout(() => window.print(), 200);
    }

    // ==================== EXPORT EXCEL & CSV ====================
    function buildMemberExportRows() {
      return state.members.map(m => ({
        'اسم النادي': state.club.name,
        'الباركود': m.id,
        'الاسم الكامل': m.name,
        'العمر': m.age,
        'الهاتف': m.phone,
        'الوزن (كجم)': m.weight,
        'الطول (سم)': m.height,
        'BMI': m.bmi,
        'يعاني من أمراض': m.hasDisease,
        'تفاصيل الأمراض': (m.diseases || []).join('، '),
        'إصابات سابقة': m.hasInjury,
        'مكان الإصابة': m.injuryLocation || '',
        'الذراع اليمنى': m.measurements?.armRight || '',
        'الذراع اليسرى': m.measurements?.armLeft || '',
        'الفخذ الأيمن': m.measurements?.thighRight || '',
        'الفخذ الأيسر': m.measurements?.thighLeft || '',
        'المؤخرة': m.measurements?.glutes || '',
        'الخصر': m.measurements?.waist || '',
        'البطن العلوية': m.measurements?.upperAbdomen || '',
        'البطن السفلية': m.measurements?.lowerAbdomen || '',
        'الصدر': m.measurements?.chest || '',
        'الأكتاف': m.measurements?.shoulders || '',
        'السمانة اليمنى': m.measurements?.calfRight || '',
        'السمانة اليسرى': m.measurements?.calfLeft || '',
        'فترة التمارين': m.shift,
        'اسم المدربة': m.coach,
        'قيمة الاشتراك': m.totalFee,
        'المدفوع': m.paidAmount,
        'المتبقي': m.remaining,
        'طريقة الدفع': m.paymentMethod,
        'تاريخ الدفع': m.payDate,
        'ملاحظات': m.notes || ''
      }));
    }

    async function exportMembersExcel() {
      if (!state.members.length) return showToast('لا يوجد مشتركون للتصدير');
      const ok = await exportMembersExcelA4(state.club, state.members);
      if (ok) {
        logVisitorAction('تصدير سجل المشتركين المنسق (A4 + شعار النادي) إلى Excel');
        showToast('📊 تم تصدير ملف Excel المنسق على ورق A4 مع شعار النادي بنجاح');
        return;
      }
      const rows = buildMemberExportRows();
      if (typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'المشتركون');
        XLSX.writeFile(wb, `سجل_المشتركين_${new Date().toISOString().split('T')[0]}.xlsx`);
        logVisitorAction('تصدير سجل المشتركين إلى Excel');
        showToast('تم تصدير ملف Excel بنجاح');
      } else {
        exportMembersCSV();
      }
    }

    function exportMembersCSV() {
      if (!state.members.length) return showToast('لا يوجد مشتركون للتصدير');
      const rows = buildMemberExportRows();
      const headers = Object.keys(rows[0]);
      const csv = [headers.join(','), ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `سجل_المشتركين_${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      logVisitorAction('تصدير سجل المشتركين إلى CSV');
    }

    // ==================== VISITOR LOG MODAL ====================
    function openVisitorLogPrompt() {
      document.getElementById('visitorPasswordInput').value = '';
      document.getElementById('visitorAuthGate').style.display = 'block';
      document.getElementById('visitorLogContent').style.display = 'none';
      document.getElementById('visitorModal').classList.add('open');
    }

    function unlockVisitorLog() {
      const val = document.getElementById('visitorPasswordInput').value;
      if (val !== VISITOR_PASS) return showToast('❌ كلمة المرور غير صحيحة');
      document.getElementById('visitorAuthGate').style.display = 'none';
      document.getElementById('visitorLogContent').style.display = 'block';
      renderVisitorTable();
    }

    function closeVisitorLog() {
      document.getElementById('visitorAuthGate').style.display = 'block';
      document.getElementById('visitorLogContent').style.display = 'none';
      closeModal('visitorModal');
    }

    function renderVisitorTable() {
      const q = (document.getElementById('visitorSearch').value || '').toLowerCase();
      const filtered = state.visitors.filter(v =>
        (v.action || '').toLowerCase().includes(q) ||
        (v.user || '').toLowerCase().includes(q) ||
        (v.device || '').toLowerCase().includes(q) ||
        (v.ip || '').toLowerCase().includes(q) ||
        (v.sessionId || '').toLowerCase().includes(q)
      );
      document.getElementById('vTotalEvents').textContent = state.visitors.length;
      document.getElementById('vTotalSessions').textContent = new Set(state.visitors.map(v => v.sessionId)).size;
      document.getElementById('visitorTbody').innerHTML = filtered.map(v => `
        <tr>
          <td>${v.time}</td>
          <td><code>${v.sessionId}</code></td>
          <td><code>${v.ip || '—'}</code></td>
          <td>${v.action}</td>
          <td>${v.user}</td>
          <td>${v.device}</td>
        </tr>
      `).join('');
    }

    async function exportVisitorLogExcel() {
      if (!state.visitors.length) return showToast('السجل فارغ');
      const ok = await exportVisitorLogExcelA4(state.club, state.visitors);
      if (ok) {
        showToast('📊 تم تصدير سجل الزوار المنسق (A4 + شعار النادي)');
        return;
      }
      if (typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.json_to_sheet(state.visitors);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'سجل_الزوار');
        XLSX.writeFile(wb, `سجل_الزوار_${new Date().toISOString().split('T')[0]}.xlsx`);
      }
    }

    function clearVisitorLog() {
      if (!confirm('هل تريد مسح سجل الزوار بالكامل؟')) return;
      state.visitors = [];
      persist();
      cloudClearVisitors().catch(() => {});
      renderVisitorTable();
      showToast('تم مسح سجل الزوار');
    }

    // ==================== STATS & HELPERS ====================
    function renderStats() {
      const todayKey = new Date().toISOString().split('T')[0];
      const todayCount = state.attendance.filter(a => a.dateKey === todayKey).length;
      const totalPaid = state.members.reduce((s, m) => s + (Number(m.paidAmount) || 0), 0);
      const totalRem = state.members.reduce((s, m) => s + (Number(m.remaining) || 0), 0);

      if (state.isGuestPreview) {
        document.getElementById('statTotalMembers').textContent = state.members.length;
        document.getElementById('statTodayAttendance').textContent = todayCount;
        document.getElementById('statTotalPaid').textContent = 'للمشتركين';
        document.getElementById('statTotalRemaining').textContent = 'للمعاينة';
      } else {
        document.getElementById('statTotalMembers').textContent = state.members.length;
        document.getElementById('statTodayAttendance').textContent = todayCount;
        document.getElementById('statTotalPaid').textContent = totalPaid.toFixed(0) + ' د.ل';
        document.getElementById('statTotalRemaining').textContent = totalRem.toFixed(0) + ' د.ل';
      }
    }

    function closeModal(id) {
      document.getElementById(id).classList.remove('open');
    }

    function renderAll() {
      renderClubUI();
      renderTip();
      renderStats();
      renderMembersTable();
      renderAttendanceTable();
      renderUsersTable();
      renderCoachesDatalist();
      renderPlanMemberSelect();
      loadSelectedMemberPlan();
      renderFinanceSection();
      applyRoleVisibility();
      checkWeeklyBackupReminder();
      saveCurrentClubToMultiRegistry(false);
    }

    // ==================== PWA INSTALL & SERVICE WORKER ====================
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredPrompt = e;
      const topBtn = document.getElementById('installPwaBtn');
      if (topBtn) topBtn.style.display = 'inline-flex';
      const btn = document.getElementById('smartInstallBtn');
      if (btn) btn.textContent = '⬇️ تثبيت التطبيق الآن (ضغطة واحدة)';
      showMobileInstallSheetIfNeeded();
    });

    window.addEventListener('appinstalled', () => {
      state.deferredPrompt = null;
      const topBtn = document.getElementById('installPwaBtn');
      if (topBtn) topBtn.style.display = 'none';
      const banner = document.getElementById('smartInstallBanner');
      if (banner) banner.style.display = 'none';
      const sheet = document.getElementById('mobileInstallSheet');
      if (sheet) sheet.classList.remove('show');
      showToast('🎉 تم تثبيت تطبيق النادي بنجاح على جهازك!');
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && isCloudEnabled()) {
        syncFromCloud(false).then((ok) => {
          if (ok && document.getElementById('appShell')?.classList.contains('unlocked')) {
            renderAll();
          }
        });
      }
    });

    function triggerPwaInstall() {
      if (!state.deferredPrompt) return showToast('يمكنك التثبيت من قائمة المتصفح (إضافة إلى الشاشة الرئيسية)');
      state.deferredPrompt.prompt();
      state.deferredPrompt.userChoice.then(() => {
        state.deferredPrompt = null;
        document.getElementById('installPwaBtn').style.display = 'none';
      });
    }

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      });
    }



    // ==================== OFFLINE HEALTHY FOOD & RECIPES CATALOG ====================
    let foodCatalogInsertMode = false;

    function openFoodCatalogModal(allowInsert = true) {
      foodCatalogInsertMode = Boolean(allowInsert);
      document.getElementById('foodSearchInput').value = '';
      document.getElementById('foodMealFilter').value = '';
      document.getElementById('foodGoalFilter').value = '';
      renderFoodCatalog();
      document.getElementById('foodCatalogModal').classList.add('open');
    }

    function renderFoodCatalog() {
      const q = (document.getElementById('foodSearchInput')?.value || '').trim().toLowerCase();
      const meal = document.getElementById('foodMealFilter')?.value || '';
      const goal = document.getElementById('foodGoalFilter')?.value || '';
      const grid = document.getElementById('foodCatalogGrid');
      if (!grid) return;

      const filtered = HEALTHY_FOODS_CATALOG.filter((item) => {
        const matchQ =
          !q ||
          item.name.toLowerCase().includes(q) ||
          item.recipe.toLowerCase().includes(q) ||
          item.goal.toLowerCase().includes(q);
        const matchMeal = !meal || item.meal === meal;
        const matchGoal = !goal || item.goal === goal;
        return matchQ && matchMeal && matchGoal;
      });

      if (!filtered.length) {
        grid.innerHTML = '<p style="color:var(--muted);grid-column:1/-1;text-align:center;padding:20px;">لا توجد وجبات مطابقة للبحث.</p>';
        return;
      }

      grid.innerHTML = filtered
        .map(
          (item) => `
        <div class="food-card">
          <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;">
            <span class="badge badge-teal">${item.meal}</span>
            <span class="badge badge-amber">${item.goal}</span>
          </div>
          <h4>${item.name}</h4>
          <div class="food-macros">
            <span class="macro-pill">🔥 ${item.calories} سعرة</span>
            <span class="macro-pill">🥩 بروتين ${item.protein}ج</span>
            <span class="macro-pill">🌾 كارب ${item.carbs}ج</span>
            <span class="macro-pill">🥑 دهون ${item.fat}ج</span>
          </div>
          <p class="food-recipe">${item.recipe}</p>
          ${
            foodCatalogInsertMode
              ? `<button type="button" class="btn btn-success btn-sm" onclick="insertFoodIntoPlan('${item.id}')">➕ إدراج تلقائي في النظام الغذائي</button>`
              : ''
          }
        </div>
      `
        )
        .join('');
    }

    function insertFoodIntoPlan(foodId) {
      const item = HEALTHY_FOODS_CATALOG.find((x) => x.id === foodId);
      if (!item) return;
      const targetEl = document.getElementById(item.targetField);
      if (!targetEl) return showToast('افتح قسم التمرين والتغذية أولاً لإدراج الوجبة');
      const line = `${item.name} (${item.calories} سعرة | بروتين ${item.protein}ج): ${item.recipe}`;
      targetEl.value = targetEl.value.trim() ? `${targetEl.value.trim()}\n• ${line}` : `• ${line}`;
      showToast(`✅ تم إدراج "${item.name}" في خانة ${item.meal}`);
    }

    // ==================== COLOR THEMES ENGINE ====================
    const THEME_KEY = 'sfc_ui_theme_v1';
    const THEME_PRESETS = {
      teal: {
        primary: '#0f766e', primaryDark: '#115e59', accent: '#14b8a6',
        softBg: '#f0fdfa', softBorder: '#99f6e4',
        bgStart: '#f0fdfa', bgMid: '#f8fafc', bgEnd: '#ecfeff'
      },
      rose: {
        primary: '#be185d', primaryDark: '#9d174d', accent: '#f43f5e',
        softBg: '#fff1f2', softBorder: '#fecdd3',
        bgStart: '#fff1f2', bgMid: '#fdf2f8', bgEnd: '#fff5f7'
      },
      purple: {
        primary: '#6d28d9', primaryDark: '#5b21b6', accent: '#8b5cf6',
        softBg: '#f5f3ff', softBorder: '#ddd6fe',
        bgStart: '#f5f3ff', bgMid: '#faf5ff', bgEnd: '#eef2ff'
      },
      blue: {
        primary: '#1d4ed8', primaryDark: '#1e40af', accent: '#3b82f6',
        softBg: '#eff6ff', softBorder: '#bfdbfe',
        bgStart: '#eff6ff', bgMid: '#f8fafc', bgEnd: '#e0f2fe'
      },
      orange: {
        primary: '#c2410c', primaryDark: '#9a3412', accent: '#f97316',
        softBg: '#fff7ed', softBorder: '#fed7aa',
        bgStart: '#fff7ed', bgMid: '#fffbeb', bgEnd: '#fef3c7'
      }
    };

    function shadeHex(hex, percent) {
      const num = parseInt(hex.replace('#', ''), 16);
      const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) + Math.round(2.55 * percent)));
      const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + Math.round(2.55 * percent)));
      const b = Math.min(255, Math.max(0, (num & 0xff) + Math.round(2.55 * percent)));
      return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
    }

    function setCssVars(vars) {
      const root = document.documentElement;
      const map = {
        '--primary': vars.primary,
        '--primary-dark': vars.primaryDark,
        '--accent': vars.accent,
        '--soft-bg': vars.softBg,
        '--soft-border': vars.softBorder,
        '--bg-grad-start': vars.bgStart,
        '--bg-grad-mid': vars.bgMid,
        '--bg-grad-end': vars.bgEnd
      };
      Object.entries(map).forEach(([k, v]) => {
        if (v) root.style.setProperty(k, v);
        else root.style.removeProperty(k);
      });
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme && vars.primary) metaTheme.setAttribute('content', vars.primary);
    }

    function updateThemeSelectionUI(activeId) {
      document.querySelectorAll('.theme-option').forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.themeId === activeId);
      });
    }

    function applyTheme(themeId, silent = false) {
      if (themeId === 'dark') {
        document.body.setAttribute('data-theme', 'dark');
        setCssVars({});
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) metaTheme.setAttribute('content', '#0f172a');
      } else {
        document.body.removeAttribute('data-theme');
        const preset = THEME_PRESETS[themeId] || THEME_PRESETS.teal;
        setCssVars(preset);
      }
      localStorage.setItem(THEME_KEY, JSON.stringify({ type: 'preset', id: themeId }));
      updateThemeSelectionUI(themeId);
      if (!silent) showToast('🎨 تم تغيير ستايل الواجهة بنجاح');
    }

    function applyCustomColor(hex, silent = false) {
      if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
      document.body.removeAttribute('data-theme');
      setCssVars({
        primary: hex,
        primaryDark: shadeHex(hex, -14),
        accent: shadeHex(hex, 14),
        softBg: shadeHex(hex, 82),
        softBorder: shadeHex(hex, 55),
        bgStart: shadeHex(hex, 85),
        bgMid: '#f8fafc',
        bgEnd: shadeHex(hex, 80)
      });
      localStorage.setItem(THEME_KEY, JSON.stringify({ type: 'custom', hex }));
      updateThemeSelectionUI('custom');
      const picker = document.getElementById('customThemeColor');
      if (picker) picker.value = hex;
      if (!silent) showToast('🎨 تم تطبيق اللون المخصص بنجاح');
    }

    function loadSavedTheme() {
      try {
        const saved = JSON.parse(localStorage.getItem(THEME_KEY) || 'null');
        if (!saved) return;
        if (saved.type === 'custom' && saved.hex) applyCustomColor(saved.hex, true);
        else if (saved.id) applyTheme(saved.id, true);
      } catch (_) {}
    }

    function openThemeModal() {
      document.getElementById('themeModal').classList.add('open');
    }


    // ==================== HIDDEN PRIVATE MASTER CONTROL PANEL ====================
    const MASTER_PASS_HASHES = [
      hashSerial('tabzed6699@#'),
      hashSerial('tabzed6699')
    ];

    let _secretTapCount = 0;
    let _secretTapTimer = null;

    function handleSecretTap() {
      _secretTapCount++;
      clearTimeout(_secretTapTimer);
      if (_secretTapCount >= 5) {
        _secretTapCount = 0;
        openHiddenMasterPanel();
        return;
      }
      _secretTapTimer = setTimeout(() => {
        _secretTapCount = 0;
      }, 2800);
    }

    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'M' || e.key === 'm' || e.key === 'L' || e.key === 'l')) {
        e.preventDefault();
        openHiddenMasterPanel();
      }
    });

    window.addEventListener('hashchange', () => {
      if (window.location.hash === '#master-panel') {
        openHiddenMasterPanel();
      }
    });

    function openHiddenMasterPanel() {
      const inp = document.getElementById('masterPanelPassword');
      if (inp) inp.value = '';
      document.getElementById('masterAuthGate').style.display = 'block';
      document.getElementById('masterPanelContent').style.display = 'none';
      document.getElementById('hiddenMasterModal').classList.add('open');
      setTimeout(() => inp && inp.focus(), 80);
    }

    function closeHiddenMasterPanel() {
      document.getElementById('masterAuthGate').style.display = 'block';
      document.getElementById('masterPanelContent').style.display = 'none';
      closeModal('hiddenMasterModal');
      if (window.location.hash === '#master-panel') {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }

    async function unlockHiddenMasterPanel() {
      const pw = normalizeDigits(document.getElementById('masterPanelPassword').value).trim();
      if (!MASTER_PASS_HASHES.includes(hashSerial(pw))) {
        return showToast('❌ كلمة المرور السرية غير صحيحة');
      }
      document.getElementById('masterAuthGate').style.display = 'none';
      document.getElementById('masterPanelContent').style.display = 'block';
      if (isCloudEnabled()) await syncFromCloud(false);
      renderMasterPanelOverview();
      loadMasterLicensesTable();
      renderMasterAccountsTable();
      renderMasterVisitorTable();
      logVisitorAction('فتح لوحة التحكم الخاصة المخفية');
    }

    function switchMasterTab(paneId, btnEl) {
      document.querySelectorAll('.master-pane').forEach((p) => p.classList.remove('active'));
      document.querySelectorAll('.master-tab-btn').forEach((b) => b.classList.remove('active'));
      const pane = document.getElementById('mpane-' + paneId);
      if (pane) pane.classList.add('active');
      if (btnEl) btnEl.classList.add('active');
      if (paneId === 'licenses') loadMasterLicensesTable();
      if (paneId === 'accounts') renderMasterAccountsTable();
      if (paneId === 'visitors') renderMasterVisitorTable();
      if (paneId === 'overview') renderMasterPanelOverview();
    }

    function renderMasterPanelOverview() {
      document.getElementById('mStatUsers').textContent = state.users.length;
      document.getElementById('mStatMembers').textContent = state.members.length;
      document.getElementById('mStatAttendance').textContent = state.attendance.length;
      document.getElementById('mStatVisitors').textContent = state.visitors.length;

      const cfg = getCloudConfigSummary();
      const diag = document.getElementById('masterCloudDiagnostics');
      if (diag) {
        diag.innerHTML = `
          <div>• <strong>حالة السحابة (Supabase):</strong> ${cfg.configured ? '<span class="badge badge-green">مضبوطة وجاهزة</span>' : '<span class="badge badge-red">غير مضبوطة (وضع محلي)</span>'}</div>
          <div>• <strong>رابط المشروع:</strong> <code dir="ltr">${cfg.url}</code></div>
          <div>• <strong>مفتاح API:</strong> <code dir="ltr">${cfg.keyPreview}</code></div>
          <div>• <strong>البصمة الإلكترونية لهذا الجهاز:</strong> <code dir="ltr">${state.deviceFingerprint || '—'}</code></div>
          <div>• <strong>آخر IP مرصود (للسجل فقط):</strong> <code dir="ltr">${state.currentIp || '—'}</code></div>
          <div>• <strong>وضع التثبيت (PWA):</strong> ${isStandaloneMode() ? 'مثبّت كتطبيق مستقل' : 'يعمل من المتصفح'}</div>
        `;
      }
    }

    async function testCloudFromMaster() {
      const res = await cloudTestConnection();
      if (res.ok) {
        showToast(`✅ اتصال Supabase سليم وسريع (${res.ms} ms)`);
      } else {
        showToast('❌ فشل الاتصال بـ Supabase: ' + res.error);
      }
      renderMasterPanelOverview();
    }

    async function pushAllLocalToCloud() {
      if (!isCloudEnabled()) return showToast('⚠️ يجب ضبط Supabase أولاً قبل الرفع');
      if (!confirm('هل تريد رفع جميع بيانات الجهاز الحالي (المستخدمون، المشتركون، البرامج، الصور) إلى سحابة Supabase؟')) return;
      showToast('⏳ جاري رفع البيانات المحلية للسحابة...');
      const res = await cloudPushAllLocalData(state);
      if (res.ok) {
        showToast('☁️ تم رفع جميع البيانات المحلية إلى Supabase بنجاح!');
        await syncFromCloud(false);
        renderAll();
        renderMasterPanelOverview();
      } else {
        showToast('❌ تعذر الرفع: ' + res.error);
      }
    }

    async function saveMasterSupabaseConfig() {
      const url = document.getElementById('masterSbUrl').value.trim();
      const key = document.getElementById('masterSbKey').value.trim();
      if (!url || !key) return showToast('يرجى إدخال رابط المشروع ومفتاح Anon Key');
      saveRuntimeSupabaseConfig(url, key);
      const test = await cloudTestConnection();
      if (test.ok) {
        showToast('✅ تم الاتصال بـ Supabase بنجاح! جاري المزامنة...');
        await syncFromCloud(false);
        renderAll();
        renderMasterPanelOverview();
        loadMasterLicensesTable();
      } else {
        showToast('❌ تم الحفظ ولكن فشل الاتصال: ' + test.error);
      }
    }

    function clearMasterSupabaseConfig() {
      saveRuntimeSupabaseConfig('', '');
      document.getElementById('masterSbUrl').value = '';
      document.getElementById('masterSbKey').value = '';
      renderMasterPanelOverview();
      showToast('تم مسح الإعداد المحلي لـ Supabase');
    }

    async function loadMasterLicensesTable() {
      const tbody = document.getElementById('masterLicensesTbody');
      if (!tbody) return;
      if (!isCloudEnabled()) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:18px;">اتصل بسحابة Supabase لإدارة المفاتيح والأجهزة المفعّلة عن بُعد.</td></tr>';
        return;
      }
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:18px;">⏳ جاري تحميل المفاتيح...</td></tr>';
      const res = await cloudListLicenses();
      if (!res.ok) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#f87171;padding:18px;">تعذر جلب المفاتيح: ${res.error || ''}</td></tr>`;
        return;
      }
      if (!res.data.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:18px;">لا توجد مفاتيح مسجلة بعد.</td></tr>';
        return;
      }
      tbody.innerHTML = res.data
        .map(
          (lic) => `
        <tr>
          <td><code dir="ltr">${lic.masked_key || lic.serial_hash}</code></td>
          <td>${lic.bound_device_fp ? `<code dir="ltr" style="color:#5eead4;">${lic.bound_device_fp}</code>` : '<span class="badge badge-amber">غير مرتبط بجهاز</span>'}</td>
          <td>${lic.activated_at ? new Date(lic.activated_at).toLocaleString('ar-LY') : '—'}</td>
          <td>${lic.is_active ? '<span class="badge badge-green">فعّال</span>' : '<span class="badge badge-red">موقوف</span>'}</td>
          <td>
            ${lic.bound_device_fp ? `<button class="btn btn-secondary btn-sm" onclick="masterUnbindLicense('${lic.serial_hash}')">🔓 فك الجهاز</button>` : ''}
            <button class="btn ${lic.is_active ? 'btn-danger' : 'btn-success'} btn-sm" onclick="masterToggleLicense('${lic.serial_hash}', ${!lic.is_active})">${lic.is_active ? '⛔ إيقاف' : '✅ تفعيل'}</button>
          </td>
        </tr>
      `
        )
        .join('');
    }

    async function generateNewCloudLicense() {
      const plainKey = generateSerialKey();
      const hashed = hashSerial(plainKey);
      const masked = plainKey.slice(0, 8) + '-****-' + plainKey.slice(-4);
      if (isCloudEnabled()) {
        const res = await cloudCreateLicense(hashed, masked);
        if (!res.ok) return showToast('❌ تعذر حفظ المفتاح في السحابة: ' + res.error);
      }
      if (!VALID_KEY_HASHES.includes(hashed)) VALID_KEY_HASHES.push(hashed);
      document.getElementById('newlyGeneratedKeyText').textContent = plainKey;
      document.getElementById('newlyGeneratedKeyBox').classList.add('show');
      loadMasterLicensesTable();
      showToast('✅ تم توليد مفتاح تفعيل جديد بنجاح');
    }

    function copyNewlyGeneratedKey() {
      const text = document.getElementById('newlyGeneratedKeyText')?.textContent || '';
      if (!text) return;
      navigator.clipboard?.writeText(text).then(
        () => showToast('📋 تم نسخ المفتاح: ' + text),
        () => showToast('انسخ المفتاح يدوياً: ' + text)
      );
    }

    async function masterUnbindLicense(serialHash) {
      if (!confirm('فك ربط هذا المفتاح من جهازه الحالي ليتمكن العميل من التفعيل على جهاز جديد؟')) return;
      const res = await cloudUnbindLicense(serialHash);
      if (res.ok) {
        showToast('🔓 تم فك ربط المفتاح بنجاح');
        loadMasterLicensesTable();
      } else {
        showToast('❌ خطأ: ' + res.error);
      }
    }

    async function masterToggleLicense(serialHash, nextState) {
      const res = await cloudToggleLicenseActive(serialHash, nextState);
      if (res.ok) {
        showToast(nextState ? '✅ تم تفعيل المفتاح' : '⛔ تم إيقاف المفتاح');
        loadMasterLicensesTable();
      } else {
        showToast('❌ خطأ: ' + res.error);
      }
    }

    function renderMasterAccountsTable() {
      const tbody = document.getElementById('masterAccountsTbody');
      if (!tbody) return;
      const q = (document.getElementById('masterAccountSearch')?.value || '').trim().toLowerCase();

      const staffRows = state.users.map((u) => ({
        kind: 'staff',
        id: u.id,
        role: u.role,
        name: u.protected ? 'الأدمن الرئيسي' : u.fullName,
        username: u.username,
        password: u.protected ? '••••••••' : u.password,
        active: u.active,
        protected: Boolean(u.protected)
      }));

      const memberRows = state.members.map((m) => ({
        kind: 'member',
        id: m.id,
        role: 'مشترك',
        name: m.name,
        username: m.accountUsername || m.phone,
        password: m.accountPassword || '1234',
        active: true,
        protected: false
      }));

      const all = [...staffRows, ...memberRows].filter(
        (r) =>
          !q ||
          String(r.name).toLowerCase().includes(q) ||
          String(r.username).toLowerCase().includes(q) ||
          String(r.role).toLowerCase().includes(q)
      );

      if (!all.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:18px;">لا توجد حسابات مطابقة.</td></tr>';
        return;
      }

      tbody.innerHTML = all
        .map(
          (r) => `
        <tr>
          <td><span class="badge ${r.kind === 'staff' ? 'badge-teal' : 'badge-amber'}">${r.role}</span></td>
          <td><strong>${r.name}</strong></td>
          <td><code dir="ltr">${r.username}</code></td>
          <td><code dir="ltr">${r.password}</code></td>
          <td>${r.active ? '<span class="badge badge-green">نشط</span>' : '<span class="badge badge-red">معطل</span>'}</td>
          <td>
            ${
              r.protected
                ? '<span style="color:#94a3b8;font-size:0.78rem;">محمي</span>'
                : `<button class="btn btn-primary btn-sm" onclick="masterResetAccountPassword('${r.kind}', '${r.id}')">🔑 تغيير كلمة المرور</button>`
            }
          </td>
        </tr>
      `
        )
        .join('');
    }

    async function masterResetAccountPassword(kind, id) {
      const newPw = prompt('أدخل كلمة المرور الجديدة لهذا الحساب:');
      if (!newPw || !newPw.trim()) return;
      const cleanPw = normalizeDigits(newPw).trim();
      if (kind === 'staff') {
        const u = state.users.find((x) => x.id === id);
        if (!u || u.protected) return;
        u.password = cleanPw;
        persist();
        await cloudUpsertUser(u);
      } else {
        const m = state.members.find((x) => x.id === id);
        if (!m) return;
        m.accountPassword = cleanPw;
        persist();
        await cloudUpsertMember(m);
      }
      renderMasterAccountsTable();
      showToast('✅ تم تحديث كلمة المرور ومزامنتها');
    }

    function renderMasterVisitorTable() {
      const tbody = document.getElementById('masterVisitorTbody');
      if (!tbody) return;
      const q = (document.getElementById('masterVisitorSearch')?.value || '').toLowerCase();
      const filtered = state.visitors.filter(
        (v) =>
          (v.action || '').toLowerCase().includes(q) ||
          (v.user || '').toLowerCase().includes(q) ||
          (v.device || '').toLowerCase().includes(q) ||
          (v.ip || '').toLowerCase().includes(q) ||
          (v.sessionId || '').toLowerCase().includes(q)
      );
      tbody.innerHTML = filtered
        .slice(0, 250)
        .map(
          (v) => `
        <tr>
          <td>${v.time}</td>
          <td><code>${v.sessionId}</code></td>
          <td><code>${v.ip || '—'}</code></td>
          <td>${v.action}</td>
          <td>${v.user}</td>
          <td>${v.device}</td>
        </tr>
      `
        )
        .join('');
    }

    function exportFullBackupJson() {
      const payload = {
        exportedAt: new Date().toISOString(),
        version: 'v7',
        club: state.club,
        users: state.users,
        members: state.members,
        attendance: state.attendance,
        visitors: state.visitors
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `sports_club_backup_${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      showToast('💾 تم تنزيل النسخة الاحتياطية بنجاح');
    }

    function importFullBackupJson(e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result);
          if (!parsed || !Array.isArray(parsed.members)) {
            return showToast('❌ ملف النسخة الاحتياطية غير صالح');
          }
          if (!confirm('سيتم استبدال البيانات الحالية بمحتوى النسخة الاحتياطية. هل تريد المتابعة؟')) return;
          if (parsed.club) state.club = parsed.club;
          if (Array.isArray(parsed.users)) {
            const hasMain = parsed.users.some((u) => u.id === 'ADMIN-MAIN');
            state.users = hasMain ? parsed.users : [DEFAULT_ADMIN, ...parsed.users];
          }
          state.members = parsed.members || [];
          state.financeTx = parsed.financeTx || [];
          state.coachRates = parsed.coachRates || {};
          state.attendance = parsed.attendance || [];
          state.visitors = parsed.visitors || [];
          persist();
          if (isCloudEnabled()) await cloudPushAllLocalData(state);
          renderAll();
          renderMasterPanelOverview();
          renderMasterAccountsTable();
          showToast('✅ تمت استعادة النسخة الاحتياطية بنجاح');
        } catch (_) {
          showToast('❌ تعذر قراءة ملف JSON');
        } finally {
          e.target.value = '';
        }
      };
      reader.readAsText(file);
    }


    // ==================== ABOUT & CONTACT MODAL ====================
    function openAboutModal() {
      const aa = document.getElementById('aboutModalAddress');
      const ac = document.getElementById('aboutClubTitle');
      if (aa) aa.textContent = state.club.address || 'سبها، ليبيا';
      if (ac) ac.textContent = state.club.name || 'نادي اللياقة الذكي';
      document.getElementById('aboutModal').classList.add('open');
    }

    // ==================== MANAGER FINANCE, PURCHASES, EXPENSES, SALES & COACH COMMISSIONS ====================
    function calcFinanceTxTotal() {
      const qty = parseFloat(normalizeDigits(document.getElementById('finTxQty')?.value)) || 0;
      const price = parseFloat(normalizeDigits(document.getElementById('finTxUnitPrice')?.value)) || 0;
      const totalEl = document.getElementById('finTxTotal');
      if (totalEl) totalEl.value = (qty * price).toFixed(2);
    }

    async function saveFinanceTransaction(e) {
      e.preventDefault();
      const isDirectorAdmin =
        state.activeUser &&
        (state.activeUser.protected ||
          state.activeUser.role === 'الأدمن الرئيسي' ||
          state.activeUser.role === 'أدمن');
      if (!isDirectorAdmin) return showToast('هذه الصلاحية مخصصة للمدير فقط');

      const qty = parseFloat(normalizeDigits(document.getElementById('finTxQty').value)) || 1;
      const unitPrice = parseFloat(normalizeDigits(document.getElementById('finTxUnitPrice').value)) || 0;
      const totalAmount = Number((qty * unitPrice).toFixed(2));

      const tx = {
        id: 'FIN-' + Date.now() + '-' + Math.floor(10 + Math.random() * 89),
        clubName: state.club.name,
        type: document.getElementById('finTxType').value,
        title: document.getElementById('finTxTitle').value.trim(),
        category: document.getElementById('finTxCategory').value,
        quantity: qty,
        unitPrice,
        totalAmount,
        paymentMethod: document.getElementById('finTxPayment').value,
        date: document.getElementById('finTxDate').value || new Date().toISOString().split('T')[0],
        notes: document.getElementById('finTxNotes').value.trim(),
        createdBy: state.activeUser.protected ? 'الأدمن الرئيسي' : state.activeUser.fullName
      };

      const invId = document.getElementById('finInventorySelect')?.value || '';
      if (invId) {
        const invItem = state.inventory.find((x) => x.id === invId);
        if (invItem) {
          if (tx.type === 'مبيعات') {
            invItem.stockQty = Math.max(0, Number(invItem.stockQty) - qty);
          } else if (tx.type === 'مشتريات') {
            invItem.stockQty = Number(invItem.stockQty) + qty;
          }
          cloudUpsertInventoryItem(invItem).catch(() => {});
        }
      }

      state.financeTx.unshift(tx);
      persist();
      const cloudRes = await cloudUpsertFinanceTx(tx);
      document.getElementById('financeTxForm').reset();
      document.getElementById('finTxQty').value = '1';
      document.getElementById('finTxDate').value = new Date().toISOString().split('T')[0];
      document.getElementById('finTxTotal').value = '';
      renderFinanceSection();
      logVisitorAction(`تسجيل حركة مالية (${tx.type}): ${tx.title} - ${tx.totalAmount} د.ل`);
      if (isCloudEnabled()) {
        showToast(
          cloudRes.ok
            ? '☁️ تم حفظ الحركة المالية ومزامنتها مع قاعدة البيانات'
            : '⚠️ تم الحفظ محلياً فقط (تعذر الرفع للسحابة)'
        );
      } else {
        showToast('✅ تم حفظ الحركة المالية بنجاح');
      }
      showPaymentReceiptModal(buildFinanceTxReceipt(tx));
    }

    async function deleteFinanceTransaction(id) {
      if (!confirm('هل تريد حذف هذه الحركة المالية؟')) return;
      state.financeTx = state.financeTx.filter((x) => x.id !== id);
      persist();
      await cloudDeleteFinanceTx(id);
      renderFinanceSection();
      showToast('تم حذف الحركة المالية');
    }

    function computeCoachCommissionSummary() {
      const coachNamesSet = new Set();
      state.users
        .filter((u) => u.role === 'مدرب' || u.role === 'مدربة')
        .forEach((u) => {
          if (u.fullName) coachNamesSet.add(u.fullName.trim());
        });
      state.members.forEach((m) => {
        if (m.coach && m.coach.trim()) coachNamesSet.add(m.coach.trim());
      });

      return Array.from(coachNamesSet).map((coachName) => {
        const trainees = state.members.filter(
          (m) => (m.coach || '').trim().toLowerCase() === coachName.toLowerCase()
        );
        const totalPaidFees = trainees.reduce((sum, m) => sum + (Number(m.paidAmount) || 0), 0);
        const percent =
          state.coachRates[coachName] !== undefined ? Number(state.coachRates[coachName]) : 30;
        const earned = Number(((totalPaidFees * percent) / 100).toFixed(2));
        const paidOut = state.financeTx
          .filter(
            (tx) =>
              tx.type === 'صرف نسبة مدرب' &&
              (tx.title || '').trim().toLowerCase().includes(coachName.toLowerCase())
          )
          .reduce((sum, tx) => sum + (Number(tx.totalAmount) || 0), 0);
        const remaining = Number(Math.max(0, earned - paidOut).toFixed(2));
        return {
          coachName,
          traineesCount: trainees.length,
          totalPaidFees,
          percent,
          earned,
          paidOut,
          remaining
        };
      });
    }

    async function updateCoachCommissionRate(coachName, rawVal) {
      const pct = Math.min(100, Math.max(0, parseFloat(normalizeDigits(rawVal)) || 0));
      state.coachRates[coachName] = pct;
      persist();
      await cloudSaveCoachRate(coachName, pct);
      renderFinanceSection();
      showToast(`✅ تم تحديث نسبة "${coachName}" إلى ${pct}%`);
    }

    async function payoutCoachCommission(coachName, suggestedAmount) {
      const raw = prompt(
        `أدخل المبلغ المراد صرفه للمدرب/المدربة (${coachName}) بالدينار الليبي:`,
        String(suggestedAmount || 0)
      );
      if (raw === null) return;
      const amount = parseFloat(normalizeDigits(raw)) || 0;
      if (amount <= 0) return showToast('يرجى إدخال مبلغ صحيح أكبر من صفر');

      const tx = {
        id: 'FIN-COMM-' + Date.now(),
        clubName: state.club.name,
        type: 'صرف نسبة مدرب',
        title: `صرف نسبة المدرب: ${coachName}`,
        category: 'نسب وعمولات المدربين',
        quantity: 1,
        unitPrice: amount,
        totalAmount: amount,
        paymentMethod: 'نقدي',
        date: new Date().toISOString().split('T')[0],
        notes: `صرف مستحقات تدريب لـ ${coachName}`,
        createdBy: state.activeUser?.protected ? 'الأدمن الرئيسي' : state.activeUser?.fullName || 'المدير'
      };
      state.financeTx.unshift(tx);
      persist();
      await cloudUpsertFinanceTx(tx);
      renderFinanceSection();
      logVisitorAction(`صرف نسبة مدرب (${coachName}): ${amount} د.ل`);
      showToast(`💸 تم تسجيل صرف ${amount} د.ل للمدرب ${coachName}`);
      showPaymentReceiptModal(buildFinanceTxReceipt(tx));
    }

    function renderFinanceSection() {
      const subRevenue = state.members.reduce((s, m) => s + (Number(m.paidAmount) || 0), 0);
      const salesRevenue = state.financeTx
        .filter((tx) => tx.type === 'مبيعات')
        .reduce((s, tx) => s + (Number(tx.totalAmount) || 0), 0);
      const totalRevenue = subRevenue + salesRevenue;

      const purchasesAndExpenses = state.financeTx
        .filter((tx) => tx.type === 'مشتريات' || tx.type === 'مصروفات')
        .reduce((s, tx) => s + (Number(tx.totalAmount) || 0), 0);

      const paidCommissions = state.financeTx
        .filter((tx) => tx.type === 'صرف نسبة مدرب')
        .reduce((s, tx) => s + (Number(tx.totalAmount) || 0), 0);

      const commissionsList = computeCoachCommissionSummary();
      const totalEarnedCommissions = commissionsList.reduce((s, c) => s + c.earned, 0);

      const totalOutflow = purchasesAndExpenses + paidCommissions;
      const netProfit = totalRevenue - totalOutflow;

      const elRev = document.getElementById('finTotalRevenue');
      const elOut = document.getElementById('finTotalOutflow');
      const elCom = document.getElementById('finTotalCommissions');
      const elNet = document.getElementById('finNetProfit');

      if (elRev) elRev.textContent = totalRevenue.toFixed(1) + ' د.ل';
      if (elOut) elOut.textContent = totalOutflow.toFixed(1) + ' د.ل';
      if (elCom) elCom.textContent = totalEarnedCommissions.toFixed(1) + ' د.ل';
      if (elNet) {
        elNet.textContent = netProfit.toFixed(1) + ' د.ل';
        elNet.style.color = netProfit >= 0 ? '#059669' : '#dc2626';
      }

      // Render Coach Commissions Table
      const commBody = document.getElementById('coachCommissionsTbody');
      if (commBody) {
        if (!commissionsList.length) {
          commBody.innerHTML =
            '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:18px;">لا يوجد مدربون مسجلون بعد.</td></tr>';
        } else {
          commBody.innerHTML = commissionsList
            .map(
              (c) => `
            <tr>
              <td><strong>${c.coachName}</strong></td>
              <td>${c.traineesCount}</td>
              <td>${c.totalPaidFees.toFixed(1)} د.ل</td>
              <td style="width:110px;">
                <input type="number" min="0" max="100" step="1" value="${c.percent}"
                  onchange="updateCoachCommissionRate('${c.coachName.replace(/'/g, "\\'")}', this.value)"
                  style="padding:5px 8px;width:82px;text-align:center;font-weight:700;" />
              </td>
              <td><strong>${c.earned.toFixed(1)} د.ل</strong></td>
              <td>${c.paidOut.toFixed(1)} د.ل</td>
              <td>${
                c.remaining > 0
                  ? `<span class="badge badge-amber">${c.remaining.toFixed(1)} د.ل</span>`
                  : '<span class="badge badge-green">خالص</span>'
              }</td>
              <td>
                <button type="button" class="btn btn-primary btn-sm"
                  onclick="openCoachAccountStatement('${c.coachName.replace(/'/g, "\\'")}')">
                  📄 كشف
                </button>
                <button type="button" class="btn btn-success btn-sm"
                  onclick="payoutCoachCommission('${c.coachName.replace(/'/g, "\\'")}', ${c.remaining})">
                  💸 صرف
                </button>
              </td>
            </tr>
          `
            )
            .join('');
        }
      }

      // Render Financial Transactions Table
      const finBody = document.getElementById('financeTbody');
      if (!finBody) return;
      const q = (document.getElementById('finSearchInput')?.value || '').trim().toLowerCase();
      const typeFilter = document.getElementById('finTypeFilter')?.value || '';
      const monthFilter = document.getElementById('finMonthFilter')?.value || '';

      const filteredTx = state.financeTx.filter((tx) => {
        const matchQ =
          !q ||
          (tx.title || '').toLowerCase().includes(q) ||
          (tx.category || '').toLowerCase().includes(q) ||
          (tx.notes || '').toLowerCase().includes(q);
        const matchType = !typeFilter || tx.type === typeFilter;
        const matchMonth = !monthFilter || (tx.date || '').startsWith(monthFilter);
        return matchQ && matchType && matchMonth;
      });

      renderInventorySelectAndTable();
      renderReceiptsArchiveTable();

      if (!filteredTx.length) {
        finBody.innerHTML =
          '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:20px;">لا توجد حركات مالية مسجلة مطابقة للبحث.</td></tr>';
        return;
      }

      finBody.innerHTML = filteredTx
        .map((tx) => {
          const badgeCls =
            tx.type === 'مبيعات'
              ? 'finance-type-sale'
              : tx.type === 'مشتريات'
              ? 'finance-type-purchase'
              : tx.type === 'صرف نسبة مدرب'
              ? 'finance-type-commission'
              : 'finance-type-expense';
          return `
          <tr>
            <td>${tx.date}</td>
            <td><span class="badge ${badgeCls}">${tx.type}</span></td>
            <td><strong>${tx.title}</strong></td>
            <td>${tx.category}</td>
            <td>${tx.quantity} × ${tx.unitPrice} د.ل</td>
            <td><strong>${Number(tx.totalAmount).toFixed(1)} د.ل</strong></td>
            <td>${tx.paymentMethod}</td>
            <td>${tx.notes || '—'}</td>
            <td>
              <button type="button" class="btn btn-primary btn-sm" title="إصدار إيصال مالي" onclick="openFinanceTxReceiptById('${tx.id}')">🧾</button>
              <button type="button" class="btn btn-danger btn-sm" title="حذف" onclick="deleteFinanceTransaction('${tx.id}')">🗑️</button>
            </td>
          </tr>
        `;
        })
        .join('');
    }

    function buildFinanceWorkbook() {
      if (typeof XLSX === 'undefined') return null;
      const wb = XLSX.utils.book_new();

      const subRevenue = state.members.reduce((s, m) => s + (Number(m.paidAmount) || 0), 0);
      const salesRevenue = state.financeTx
        .filter((tx) => tx.type === 'مبيعات')
        .reduce((s, tx) => s + (Number(tx.totalAmount) || 0), 0);
      const purchases = state.financeTx
        .filter((tx) => tx.type === 'مشتريات')
        .reduce((s, tx) => s + (Number(tx.totalAmount) || 0), 0);
      const expenses = state.financeTx
        .filter((tx) => tx.type === 'مصروفات')
        .reduce((s, tx) => s + (Number(tx.totalAmount) || 0), 0);
      const paidComm = state.financeTx
        .filter((tx) => tx.type === 'صرف نسبة مدرب')
        .reduce((s, tx) => s + (Number(tx.totalAmount) || 0), 0);

      const summaryRows = [
        { 'البند المالي': 'اسم النادي', 'القيمة': state.club.name },
        { 'البند المالي': 'تاريخ التقرير', 'القيمة': new Date().toLocaleString('ar-LY') },
        { 'البند المالي': 'إيرادات الاشتراكات المحصّلة (د.ل)', 'القيمة': subRevenue },
        { 'البند المالي': 'إيرادات المبيعات (د.ل)', 'القيمة': salesRevenue },
        { 'البند المالي': 'إجمالي الإيرادات (د.ل)', 'القيمة': subRevenue + salesRevenue },
        { 'البند المالي': 'إجمالي المشتريات (د.ل)', 'القيمة': purchases },
        { 'البند المالي': 'إجمالي المصروفات (د.ل)', 'القيمة': expenses },
        { 'البند المالي': 'إجمالي نسب المدربين المصروفة (د.ل)', 'القيمة': paidComm },
        {
          'البند المالي': 'صافي الربح الفعلي للنادي (د.ل)',
          'القيمة': subRevenue + salesRevenue - (purchases + expenses + paidComm)
        }
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'الملخص_المالي');

      const txRows = state.financeTx.map((tx) => ({
        'التاريخ': tx.date,
        'نوع الحركة': tx.type,
        'البيان': tx.title,
        'التصنيف': tx.category,
        'الكمية': tx.quantity,
        'سعر الوحدة': tx.unitPrice,
        'الإجمالي (د.ل)': tx.totalAmount,
        'طريقة الدفع': tx.paymentMethod,
        'ملاحظات': tx.notes || '',
        'بواسطة': tx.createdBy || ''
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(txRows.length ? txRows : [{ 'ملاحظة': 'لا توجد حركات مالية بعد' }]),
        'المبيعات_والمشتريات'
      );

      const commRows = computeCoachCommissionSummary().map((c) => ({
        'اسم المدرب': c.coachName,
        'عدد المتدربين': c.traineesCount,
        'إجمالي الاشتراكات المدفوعة (د.ل)': c.totalPaidFees,
        'نسبة المدرب (%)': c.percent,
        'إجمالي المستحق (د.ل)': c.earned,
        'المصروف له (د.ل)': c.paidOut,
        'المتبقي (د.ل)': c.remaining
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(commRows.length ? commRows : [{ 'ملاحظة': 'لا يوجد مدربون' }]),
        'نسب_المدربين'
      );

      return wb;
    }

    async function exportFinanceExcel() {
      const commissions = computeCoachCommissionSummary();
      const ok = await exportFinanceExcelA4(
        state.club,
        state.members,
        state.financeTx,
        commissions,
        false
      );
      if (ok) {
        logVisitorAction('تصدير التقرير المالي المنسق (A4 + شعار النادي + تصنيف البنود)');
        showToast('📊 تم تصدير التقرير المالي المنسق حسب التصنيف على ورق A4 مع شعار النادي');
        return;
      }
      const wb = buildFinanceWorkbook();
      if (!wb) return showToast('مكتبة Excel غير متوفرة حالياً');
      const safeName = (state.club.name || 'club').replace(/[^\w\u0600-\u06FF-]+/g, '_');
      const fileName = `التقرير_المالي_${safeName}_${new Date().toISOString().split('T')[0]}.xlsx`;
      XLSX.writeFile(wb, fileName);
      logVisitorAction('تصدير التقرير المالي ونسب المدربين (Excel)');
      showToast('📊 تم تصدير ملف Excel المالي بنجاح');
    }

    async function exportFinanceMobileOrDrive() {
      const commissions = computeCoachCommissionSummary();
      const resA4 = await exportFinanceExcelA4(
        state.club,
        state.members,
        state.financeTx,
        commissions,
        true
      );
      let blob;
      let fileName;
      if (resA4 && resA4.buffer) {
        fileName = resA4.fileName;
        blob = new Blob([resA4.buffer], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
      } else {
        const wb = buildFinanceWorkbook();
        if (!wb) return showToast('مكتبة التصدير غير متوفرة حالياً');
        const safeName = (state.club.name || 'club').replace(/[^\w\u0600-\u06FF-]+/g, '_');
        fileName = `التقرير_المالي_${safeName}_${new Date().toISOString().split('T')[0]}.xlsx`;
        const wbOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        blob = new Blob([wbOut], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
      }

      // 1. Try native mobile Web Share API with file so user can tap "Save to Drive" directly!
      try {
        const fileObj = new File([blob], fileName, { type: blob.type });
        if (navigator.canShare && navigator.canShare({ files: [fileObj] })) {
          await navigator.share({
            title: `التقرير المالي - ${state.club.name}`,
            text: 'ملف التقرير المالي ونسب المدربين (اختر حفظ في Google Drive أو الحفظ على الهاتف)',
            files: [fileObj]
          });
          logVisitorAction('مشاركة/حفظ التقرير المالي للهاتف و Google Drive');
          showToast('✅ تم فتح قائمة المشاركة — اختر Google Drive أو الحفظ على الهاتف');
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }

      // 2. Fallback: Direct download to phone storage
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      logVisitorAction('تنزيل التقرير المالي على الهاتف');
      showToast('📱 تم حفظ الملف على هاتفك — يمكنك رفعه مباشرة إلى Google Drive من الزر المجاور');
    }

    // ==================== PER-CLUB BACKUP REGISTRY & WEEKLY EMAIL SIGNAL ====================
    const ADMIN_BACKUP_EMAIL = 'tabnet2020@gmail.com';
    const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

    function getClubRegistry() {
      try {
        return JSON.parse(localStorage.getItem(KEYS.CLUB_REGISTRY) || '{}');
      } catch (_) {
        return {};
      }
    }

    function saveCurrentClubToMultiRegistry(notify = false) {
      const reg = getClubRegistry();
      const clubKey = (state.club.name || 'نادي_اللياقة').trim();
      reg[clubKey] = {
        clubKey,
        savedAt: new Date().toISOString(),
        club: { ...state.club },
        users: [...state.users],
        members: [...state.members],
        financeTx: [...state.financeTx],
        coachRates: { ...state.coachRates },
        attendance: [...state.attendance],
        visitors: [...state.visitors]
      };
      try {
        localStorage.setItem(KEYS.CLUB_REGISTRY, JSON.stringify(reg));
      } catch (_) {}
      if (notify) {
        renderMasterClubsBackupTable();
        showToast(`✅ تم حفظ نسخة النادي "${clubKey}" في سجل النسخ الاحتياطي`);
      }
    }

    function buildClubBackupPayload(snapshotObj) {
      return {
        exportedAt: new Date().toISOString(),
        version: 'v8-per-club',
        clubName: snapshotObj.club?.name || state.club.name,
        club: snapshotObj.club,
        users: snapshotObj.users || [],
        members: snapshotObj.members || [],
        financeTx: snapshotObj.financeTx || [],
        coachRates: snapshotObj.coachRates || {},
        attendance: snapshotObj.attendance || [],
        visitors: snapshotObj.visitors || []
      };
    }

    function downloadJsonFile(payload, filename) {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }

    function markWeeklyBackupCompleted() {
      localStorage.setItem(KEYS.LAST_BACKUP, String(Date.now()));
      const banner = document.getElementById('weeklyBackupAlertBanner');
      if (banner) banner.classList.remove('show');
      updateMasterWeeklyBackupStatus();
    }

    function exportCurrentClubBackupOnly() {
      saveCurrentClubToMultiRegistry(false);
      const payload = buildClubBackupPayload(state);
      const safeName = (state.club.name || 'club').replace(/[^\w\u0600-\u06FF-]+/g, '_');
      const fileName = `backup_${safeName}_${new Date().toISOString().split('T')[0]}.json`;
      downloadJsonFile(payload, fileName);
      markWeeklyBackupCompleted();
      logVisitorAction(`تصدير نسخة احتياطية مستقلة للنادي: ${state.club.name}`);
      showToast(`⬇️ تم تنزيل النسخة الاحتياطية الخاصة بنادي "${state.club.name}"`);
    }

    function exportSpecificClubFromRegistry(clubKey) {
      const reg = getClubRegistry();
      const entry = reg[clubKey];
      if (!entry) return showToast('لم يتم العثور على بيانات هذا النادي');
      const payload = buildClubBackupPayload(entry);
      const safeName = clubKey.replace(/[^\w\u0600-\u06FF-]+/g, '_');
      const fileName = `backup_${safeName}_${new Date().toISOString().split('T')[0]}.json`;
      downloadJsonFile(payload, fileName);
      markWeeklyBackupCompleted();
      showToast(`⬇️ تم تصدير نسخة نادي "${clubKey}" بنجاح`);
    }

    function deleteSpecificClubFromRegistry(clubKey) {
      if (!confirm(`حذف نسخة نادي "${clubKey}" من قائمة النسخ المحلية المحفوظة؟`)) return;
      const reg = getClubRegistry();
      delete reg[clubKey];
      localStorage.setItem(KEYS.CLUB_REGISTRY, JSON.stringify(reg));
      renderMasterClubsBackupTable();
      showToast('تم حذف سجل النادي من القائمة');
    }

    function renderMasterClubsBackupTable() {
      const tbody = document.getElementById('masterClubsBackupTbody');
      if (!tbody) return;
      const reg = getClubRegistry();
      const keys = Object.keys(reg);
      if (!keys.length) {
        tbody.innerHTML =
          '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:14px;">لا توجد أندية محفوظة بعد.</td></tr>';
        return;
      }
      tbody.innerHTML = keys
        .map((k) => {
          const item = reg[k];
          const mCount = (item.members || []).length;
          const fCount = (item.financeTx || []).length;
          const dt = item.savedAt ? new Date(item.savedAt).toLocaleString('ar-LY') : '—';
          return `
          <tr>
            <td><strong>${k}</strong></td>
            <td>${mCount}</td>
            <td>${fCount}</td>
            <td>${dt}</td>
            <td>
              <button type="button" class="btn btn-success btn-sm" onclick="exportSpecificClubFromRegistry('${k.replace(/'/g, "\\'")}')">⬇️ تصدير</button>
              <button type="button" class="btn btn-danger btn-sm" onclick="deleteSpecificClubFromRegistry('${k.replace(/'/g, "\\'")}')">🗑️</button>
            </td>
          </tr>
        `;
        })
        .join('');
    }

    function checkWeeklyBackupReminder() {
      const isDirectorAdmin =
        state.activeUser &&
        (state.activeUser.protected ||
          state.activeUser.role === 'الأدمن الرئيسي' ||
          state.activeUser.role === 'أدمن');
      const banner = document.getElementById('weeklyBackupAlertBanner');
      if (!banner || !isDirectorAdmin) return;

      const lastTs = Number(localStorage.getItem(KEYS.LAST_BACKUP) || 0);
      const now = Date.now();
      if (!lastTs) {
        // Initialize timer on very first run so it alerts every 7 days cleanly
        localStorage.setItem(KEYS.LAST_BACKUP, String(now));
        banner.classList.remove('show');
        return;
      }

      const elapsed = now - lastTs;
      if (elapsed >= SEVEN_DAYS_MS) {
        const days = Math.floor(elapsed / (24 * 60 * 60 * 1000));
        const txt = document.getElementById('weeklyBackupAlertText');
        if (txt) {
          txt.textContent = `مرّ ${days} أيام منذ آخر نسخة احتياطية لبيانات "${state.club.name}". اضغط لإرسال إشارة للبريد الإلكتروني وتنزيل النسخة الاحتياطية الآن.`;
        }
        banner.classList.add('show');
      } else {
        banner.classList.remove('show');
      }
    }

    function simulateWeeklyReminderAlert() {
      const banner = document.getElementById('weeklyBackupAlertBanner');
      const txt = document.getElementById('weeklyBackupAlertText');
      if (txt) {
        txt.textContent = `تنبيه أسبوعي تجريبي: حان موعد النسخ الاحتياطي الأسبوعي لنادي "${state.club.name}".`;
      }
      if (banner) banner.classList.add('show');
      closeHiddenMasterPanel();
      switchTab('dashboard', document.querySelector('[data-tab=dashboard]'));
      showToast('🔔 تم تفعيل معاينة التنبيه الأسبوعي في الرئيسية');
    }

    function triggerWeeklyBackupEmailAndExport() {
      // 1. Download current club backup JSON file
      exportCurrentClubBackupOnly();

      // 2. Compose pre-filled email signal to Omar Tabony's email
      const totalPaid = state.members.reduce((s, m) => s + (Number(m.paidAmount) || 0), 0);
      const subject = encodeURIComponent(
        `إشارة نسخ احتياطي أسبوعي - ${state.club.name} (${new Date().toISOString().split('T')[0]})`
      );
      const bodyLines = [
        `مرحباً،`,
        `هذه إشارة النسخ الاحتياطي الأسبوعي لنظام إدارة النادي الرياضي:`,
        `- اسم النادي: ${state.club.name}`,
        `- العنوان: ${state.club.address}`,
        `- التاريخ والوقت: ${new Date().toLocaleString('ar-LY')}`,
        `- البصمة الإلكترونية للجهاز: ${state.deviceFingerprint || '—'}`,
        `- إجمالي المشتركين: ${state.members.length}`,
        `- إجمالي المستخدمين/المدربين: ${state.users.length}`,
        `- إجمالي الحركات المالية: ${state.financeTx.length}`,
        `- إجمالي الاشتراكات المحصّلة: ${totalPaid.toFixed(1)} د.ل`,
        ``,
        `ملاحظة: تم تنزيل ملف النسخة الاحتياطية (.json) على الجهاز الآن، يمكنك إرفاقه في هذه الرسالة لحفظه في بريدك الإلكتروني.`
      ];
      const body = encodeURIComponent(bodyLines.join('\n'));
      window.location.href = `mailto:${ADMIN_BACKUP_EMAIL}?subject=${subject}&body=${body}`;
    }

    function updateMasterWeeklyBackupStatus() {
      const el = document.getElementById('masterWeeklyBackupStatus');
      if (!el) return;
      const lastTs = Number(localStorage.getItem(KEYS.LAST_BACKUP) || 0);
      if (!lastTs) {
        el.innerHTML = `البريد المستلم للإشارات: <code dir="ltr">${ADMIN_BACKUP_EMAIL}</code> • لم تُسجّل نسخة احتياطية بعد.`;
        return;
      }
      const nextDue = new Date(lastTs + SEVEN_DAYS_MS).toLocaleDateString('ar-LY');
      el.innerHTML = `البريد المستلم للإشارات: <code dir="ltr">${ADMIN_BACKUP_EMAIL}</code> • آخر نسخة: <strong>${new Date(lastTs).toLocaleString('ar-LY')}</strong> • التذكير الأسبوعي القادم: <strong>${nextDue}</strong>`;
    }


    // ==================== OFFICIAL FINANCIAL PAYMENT RECEIPT ENGINE ====================
    let _activePaymentReceipt = null;

    function generateReceiptNumber() {
      const d = new Date();
      const ymd =
        d.getFullYear() +
        String(d.getMonth() + 1).padStart(2, '0') +
        String(d.getDate()).padStart(2, '0');
      const rand = Math.floor(1000 + Math.random() * 9000);
      return `REC-${ymd}-${rand}`;
    }

    function buildMemberPaymentReceipt(member, paidNow, itemDescription = 'اشتراك نادي رياضي') {
      const total = Number(member.totalFee) || Number(paidNow) || 0;
      const paid = Number(paidNow) || 0;
      const remaining = Number(member.remaining) || 0;
      return {
        receiptNo: generateReceiptNumber(),
        dateTime: new Date().toLocaleString('ar-LY'),
        receiptKind: 'سند قبض مالي (إيصال اشتراك)',
        partyLabel: 'استلمنا من المشترك/ة',
        partyName: member.name,
        partyId: member.id,
        partyPhone: member.phone || '—',
        itemTitle: `${itemDescription} — الفترة: ${member.shift} | المدرب/ة: ${member.coach}`,
        totalAmount: total,
        paidAmount: paid,
        remainingAmount: remaining,
        paymentMethod: member.paymentMethod || 'نقدي',
        amountInWords: amountToArabicWords(paid),
        issuedBy: state.activeUser
          ? state.activeUser.protected
            ? 'الأدمن الرئيسي'
            : state.activeUser.fullName
          : 'الإدارة'
      };
    }

    function buildFinanceTxReceipt(tx) {
      const isIncome = tx.type === 'مبيعات';
      return {
        receiptNo: generateReceiptNumber(),
        dateTime: new Date().toLocaleString('ar-LY'),
        receiptKind: isIncome ? 'سند قبض مالي (مبيعات)' : `سند صرف مالي (${tx.type})`,
        partyLabel: isIncome ? 'البيان / العميل' : 'المستفيد / البيان',
        partyName: tx.title,
        partyId: tx.id,
        partyPhone: '—',
        itemTitle: `${tx.type} (${tx.category}) — الكمية: ${tx.quantity} × ${tx.unitPrice} د.ل${
          tx.notes ? ' | ' + tx.notes : ''
        }`,
        totalAmount: Number(tx.totalAmount) || 0,
        paidAmount: Number(tx.totalAmount) || 0,
        remainingAmount: 0,
        paymentMethod: tx.paymentMethod || 'نقدي',
        amountInWords: amountToArabicWords(tx.totalAmount),
        issuedBy:
          tx.createdBy ||
          (state.activeUser?.protected ? 'الأدمن الرئيسي' : state.activeUser?.fullName || 'الإدارة')
      };
    }

    function openFinanceTxReceiptById(txId) {
      const tx = state.financeTx.find((x) => x.id === txId);
      if (!tx) return showToast('لم يتم العثور على الحركة المالية');
      showPaymentReceiptModal(buildFinanceTxReceipt(tx));
    }

    async function openMemberReceiptOrPayment(memberId) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return;

      // If member has remaining balance, ask if user wants to record a new installment payment or just print current receipt
      if (Number(m.remaining) > 0) {
        const raw = prompt(
          `المشترك: ${m.name}\nالمبلغ المتبقي حالياً: ${m.remaining} د.ل\n\n• أدخل مبلغ الدفعة الجديدة لتسجيلها وإصدار إيصال مالي لها.\n• أو اترك المبلغ (0) لإصدار إيصال بالمبلغ المدفوع سابقاً (${m.paidAmount} د.ل):`,
          String(m.remaining)
        );
        if (raw === null) return;
        const addPay = parseFloat(normalizeDigits(raw)) || 0;
        if (addPay > 0) {
          m.paidAmount = Number(((Number(m.paidAmount) || 0) + addPay).toFixed(2));
          m.remaining = Number(Math.max(0, (Number(m.totalFee) || 0) - m.paidAmount).toFixed(2));
          m.payDate = new Date().toISOString().split('T')[0];
          persist();
          await cloudUpsertMember(m);
          renderAll();
          logVisitorAction(`تسجيل دفعة مالية (${addPay} د.ل) للمشترك: ${m.name}`);
          showToast(`✅ تم تسجيل دفعة ${addPay} د.ل وإصدار الإيصال المالي`);
          showPaymentReceiptModal(
            buildMemberPaymentReceipt(m, addPay, 'سداد دفعة من اشتراك النادي الرياضي')
          );
          return;
        }
      }

      showPaymentReceiptModal(
        buildMemberPaymentReceipt(m, Number(m.paidAmount) || 0, 'إيصال سداد اشتراك النادي الرياضي')
      );
    }

    async function showPaymentReceiptModal(receipt) {
      _activePaymentReceipt = receipt;
      if (!state.receipts.some((r) => r.receiptNo === receipt.receiptNo)) {
        state.receipts.unshift({ ...receipt, clubName: state.club.name });
        persist();
        cloudUpsertReceipt({ ...receipt, clubName: state.club.name }).catch(() => {});
        renderReceiptsArchiveTable();
      }
      const logoSrc = await getClubLogoDataUrl(state.club.logoDataUrl);
      const container = document.getElementById('paymentReceiptContent');
      if (!container) return;

      container.innerHTML = `
        <div class="receipt-paper" id="printableReceiptBox">
          <div class="receipt-header">
            <div class="receipt-brand">
              <img src="${logoSrc}" alt="شعار النادي" />
              <div>
                <h2 style="margin:0;color:#0f766e;font-size:1.25rem;">${state.club.name}</h2>
                <div style="font-size:0.82rem;color:#475569;">📍 ${state.club.address} | 📞 0923482662</div>
                <div style="margin-top:4px;"><span class="receipt-badge">${receipt.receiptKind}</span></div>
              </div>
            </div>
            <div style="text-align:center;">
              <div id="receiptQrBox"></div>
              <small style="display:block;margin-top:4px;font-weight:800;color:#0f766e;" dir="ltr">${receipt.receiptNo}</small>
            </div>
          </div>

          <table class="receipt-table">
            <tr>
              <th>رقم الإيصال</th>
              <td><strong dir="ltr">${receipt.receiptNo}</strong></td>
              <th>التاريخ والوقت</th>
              <td><strong>${receipt.dateTime}</strong></td>
            </tr>
            <tr>
              <th>${receipt.partyLabel}</th>
              <td><strong>${receipt.partyName}</strong></td>
              <th>الرقم المرجعي / الهاتف</th>
              <td>${receipt.partyId} ${receipt.partyPhone !== '—' ? ' | ' + receipt.partyPhone : ''}</td>
            </tr>
            <tr>
              <th>البند / البيان</th>
              <td colspan="3">${receipt.itemTitle}</td>
            </tr>
            <tr>
              <th>المبلغ الكلي</th>
              <td><strong>${Number(receipt.totalAmount).toFixed(2)} د.ل</strong></td>
              <th>طريقة الدفع</th>
              <td><strong>${receipt.paymentMethod}</strong></td>
            </tr>
            <tr>
              <th>المبلغ المدفوع</th>
              <td style="background:#d1fae5;color:#065f46;"><strong style="font-size:1.05rem;">${Number(receipt.paidAmount).toFixed(2)} د.ل</strong></td>
              <th>المبلغ المتبقي</th>
              <td style="background:${Number(receipt.remainingAmount) > 0 ? '#fef3c7' : '#f8fafc'};color:${Number(receipt.remainingAmount) > 0 ? '#92400e' : '#334155'};"><strong>${Number(receipt.remainingAmount).toFixed(2)} د.ل</strong></td>
            </tr>
          </table>

          <div class="receipt-words-box">${receipt.amountInWords}</div>

          <div class="receipt-signatures">
            <div><strong>الموظف المستلم / المُصدر:</strong> ${receipt.issuedBy}</div>
            <div><strong>التوقيع والختم:</strong> ........................................</div>
          </div>
        </div>
      `;

      document.getElementById('paymentReceiptModal').classList.add('open');
      setTimeout(() => {
        renderQR('receiptQrBox', `${receipt.receiptNo} | ${receipt.partyName} | ${receipt.paidAmount} LYD`, 84);
      }, 60);
    }

    function printCurrentReceipt() {
      const box = document.getElementById('printableReceiptBox');
      if (!box) return;
      const area = document.getElementById('printArea');
      area.innerHTML = `<div style="max-width:720px;margin:0 auto;">${box.outerHTML}</div>`;
      setTimeout(() => window.print(), 200);
    }

    async function exportCurrentReceiptExcel() {
      if (!_activePaymentReceipt) return;
      const ok = await exportPaymentReceiptExcelA4(state.club, _activePaymentReceipt);
      if (ok) {
        showToast('📊 تم تصدير الإيصال المالي كملف Excel منسق مع شعار النادي');
      }
    }

    function shareCurrentReceiptWhatsApp() {
      if (!_activePaymentReceipt) return;
      const r = _activePaymentReceipt;
      const lines = [
        `*${state.club.name}*`,
        `*${r.receiptKind}*`,
        `رقم الإيصال: ${r.receiptNo}`,
        `التاريخ والوقت: ${r.dateTime}`,
        `${r.partyLabel}: ${r.partyName}`,
        `البند: ${r.itemTitle}`,
        `المبلغ المدفوع: *${Number(r.paidAmount).toFixed(2)} د.ل* (${r.paymentMethod})`,
        `المتبقي: ${Number(r.remainingAmount).toFixed(2)} د.ل`,
        `${r.amountInWords}`
      ];
      const text = encodeURIComponent(lines.join('\n'));
      const cleanPhone = normalizeDigits(r.partyPhone).replace(/\D/g, '');
      const waPhone = cleanPhone.startsWith('09') ? '218' + cleanPhone.slice(1) : '';
      const url = waPhone ? `https://wa.me/${waPhone}?text=${text}` : `https://wa.me/?text=${text}`;
      window.open(url, '_blank', 'noopener');
    }


    // ==================== V10: SUBSCRIPTION PACKAGES, RENEW, FREEZE & WHATSAPP REMINDER ====================
    function recalcSubscriptionEndDate() {
      const pkg = document.getElementById('mPackageType')?.value || 'شهري (30 يوم)';
      const startStr =
        document.getElementById('mStartDate')?.value || new Date().toISOString().split('T')[0];
      const days = PACKAGE_DURATIONS[pkg] || 30;
      const endEl = document.getElementById('mEndDate');
      if (endEl) endEl.value = addDaysToIsoDate(startStr, days);
      const sessGrp = document.getElementById('mSessionsGroup');
      if (sessGrp) {
        sessGrp.style.display = pkg === 'باقة حصص محددة' ? 'flex' : 'none';
      }
    }

    async function quickRenewMemberSubscription(memberId) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return;

      const pkg = m.packageType || 'شهري (30 يوم)';
      const days = PACKAGE_DURATIONS[pkg] || 30;
      const rawFee = prompt(
        `تجديد اشتراك المشترك: ${m.name}\nالباقة الحالية: ${pkg} (${days} يوم)\n\nأدخل مبلغ التجديد المدفوع الآن (د.ل):`,
        String(m.totalFee || 150)
      );
      if (rawFee === null) return;
      const payNow = parseFloat(normalizeDigits(rawFee)) || 0;
      if (payNow <= 0) return showToast('يرجى إدخال مبلغ صحيح أكبر من صفر');

      const todayStr = new Date().toISOString().split('T')[0];
      const currentStatus = computeSubscriptionStatus(m, todayStr);
      const baseDate = currentStatus.code === 'expired' ? todayStr : currentStatus.endDate || todayStr;
      const newEndDate = addDaysToIsoDate(baseDate, days);

      m.startDate = todayStr;
      m.endDate = newEndDate;
      m.frozenUntil = '';
      if (m.packageType === 'باقة حصص محددة') {
        m.sessionsUsed = 0;
        if (!m.sessionsTotal) m.sessionsTotal = 12;
      }
      m.totalFee = Number(((Number(m.totalFee) || 0) + payNow).toFixed(2));
      m.paidAmount = Number(((Number(m.paidAmount) || 0) + payNow).toFixed(2));
      m.remaining = Number(Math.max(0, m.totalFee - m.paidAmount).toFixed(2));
      m.payDate = todayStr;

      persist();
      await cloudUpsertMember(m);
      renderAll();
      logVisitorAction(`تجديد اشتراك (${m.name}) حتى ${newEndDate} بمبلغ ${payNow} د.ل`);
      showToast(`✅ تم تجديد الاشتراك حتى ${newEndDate}`);
      showPaymentReceiptModal(
        buildMemberPaymentReceipt(m, payNow, `تجديد اشتراك (${pkg}) حتى ${newEndDate}`)
      );
    }

    async function freezeMemberSubscription(memberId) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return;
      const rawDays = prompt(
        `تجميد اشتراك المشترك: ${m.name}\nسيتم إيقاف الاشتراك مؤقتاً وترحيل أيام التجميد تلقائياً إلى تاريخ الانتهاء.\n\nأدخل عدد أيام التجميد (مثال: 7 أو 14):`,
        '7'
      );
      if (rawDays === null) return;
      const freezeDays = parseInt(normalizeDigits(rawDays), 10) || 0;
      if (freezeDays <= 0) return showToast('يرجى إدخال عدد أيام صحيح');

      const todayStr = new Date().toISOString().split('T')[0];
      m.frozenDays = (Number(m.frozenDays) || 0) + freezeDays;
      m.frozenUntil = addDaysToIsoDate(todayStr, freezeDays);
      const currentEnd = m.endDate || addDaysToIsoDate(m.startDate || todayStr, 30);
      m.endDate = addDaysToIsoDate(currentEnd, freezeDays);

      persist();
      await cloudUpsertMember(m);
      renderAll();
      logVisitorAction(`تجميد اشتراك (${m.name}) لمدة ${freezeDays} يوم`);
      showToast(`❄️ تم تجميد الاشتراك حتى ${m.frozenUntil} وترحيل تاريخ الانتهاء إلى ${m.endDate}`);
    }

    function sendWhatsAppRenewalReminder(memberId) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return;
      const st = computeSubscriptionStatus(m);
      const msgLines = [
        `مرحباً كابتن *${m.name}* 👋`,
        `تذكير من إدارة *${state.club.name}*:`,
        `حالة اشتراكك (${m.packageType || 'شهري'}): *${st.label}*`,
        `تاريخ انتهاء الاشتراك: *${st.endDate}*`,
        `نسعد دائماً بتواجدك معنا ونذكّرك بتجديد اشتراكك لمواصلة تمارينك بانتظام 💪`
      ];
      const text = encodeURIComponent(msgLines.join('\n'));
      const cleanPhone = normalizeDigits(m.phone || '').replace(/\D/g, '');
      const waPhone = cleanPhone.startsWith('09') ? '218' + cleanPhone.slice(1) : cleanPhone;
      const url = waPhone ? `https://wa.me/${waPhone}?text=${text}` : `https://wa.me/?text=${text}`;
      window.open(url, '_blank', 'noopener');
    }

    // ==================== V10: MEASUREMENTS & WEIGHT PROGRESS CHART ====================
    let _activeProgressMemberId = null;

    function openMemberProgressHistory(memberId) {
      const m = state.members.find((x) => x.id === memberId);
      if (!m) return;
      _activeProgressMemberId = memberId;
      document.getElementById('measHistoryTitle').textContent = `📈 تطور الوزن والقياسات — ${m.name}`;
      document.getElementById('progressMetricSelect').value = 'weight';
      renderActiveMemberProgressChart();
      document.getElementById('measurementsHistoryModal').classList.add('open');
    }

    function buildProgressChartSvg(historyList, metricKey) {
      const points = (historyList || [])
        .map((h) => {
          const raw =
            metricKey === 'weight'
              ? h.weight
              : (h.measurements && h.measurements[metricKey]) || '';
          const val = parseFloat(normalizeDigits(raw));
          return { date: h.recordedAt || '', val: isNaN(val) ? null : val };
        })
        .filter((p) => p.val !== null);

      if (!points.length) {
        return '<div style="text-align:center;padding:28px;color:var(--muted);">لا توجد قراءات رقمية مسجلة لهذا المؤشر بعد.</div>';
      }

      const w = 640;
      const h = 210;
      const padX = 44;
      const padY = 28;
      const vals = points.map((p) => p.val);
      const minV = Math.min(...vals);
      const maxV = Math.max(...vals);
      const span = maxV - minV || 1;

      const coords = points.map((p, idx) => {
        const x =
          points.length === 1
            ? w / 2
            : padX + (idx / (points.length - 1)) * (w - padX * 2);
        const y = h - padY - ((p.val - minV) / span) * (h - padY * 2);
        return { ...p, x, y };
      });

      const polyPts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
      const circles = coords
        .map(
          (c) => `
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="5.5" fill="#0f766e" stroke="#ffffff" stroke-width="2" />
        <text x="${c.x.toFixed(1)}" y="${(c.y - 10).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f766e">${c.val}</text>
        <text x="${c.x.toFixed(1)}" y="${h - 6}" text-anchor="middle" font-size="10" fill="#64748b">${c.date}</text>
      `
        )
        .join('');

      return `
        <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
          <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="#cbd5e1" stroke-dasharray="4" />
          <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="#cbd5e1" />
          ${
            coords.length > 1
              ? `<polyline fill="none" stroke="#14b8a6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${polyPts}" />`
              : ''
          }
          ${circles}
        </svg>
      `;
    }

    function renderActiveMemberProgressChart() {
      const m = state.members.find((x) => x.id === _activeProgressMemberId);
      if (!m) return;
      const metric = document.getElementById('progressMetricSelect')?.value || 'weight';
      const hist =
        Array.isArray(m.measurementsHistory) && m.measurementsHistory.length
          ? m.measurementsHistory
          : [
              {
                recordedAt: m.payDate || new Date().toISOString().split('T')[0],
                weight: m.weight,
                height: m.height,
                bmi: m.bmi,
                measurements: m.measurements || {}
              }
            ];

      document.getElementById('measHistoryChartContainer').innerHTML = buildProgressChartSvg(
        hist,
        metric
      );

      const tbody = document.getElementById('measHistoryTbody');
      tbody.innerHTML = [...hist]
        .reverse()
        .map((h) => {
          const ms = h.measurements || {};
          return `
          <tr>
            <td><strong>${h.recordedAt}</strong></td>
            <td><strong>${h.weight || '-'} كجم</strong></td>
            <td>${h.bmi || '-'}</td>
            <td>${ms.waist || '-'}</td>
            <td>${ms.upperAbdomen || '-'}</td>
            <td>${ms.lowerAbdomen || '-'}</td>
            <td>${ms.chest || '-'}</td>
            <td>${ms.armRight || '-'} / ${ms.armLeft || '-'}</td>
            <td>${ms.thighRight || '-'} / ${ms.thighLeft || '-'}</td>
            <td>${ms.calfRight || '-'} / ${ms.calfLeft || '-'}</td>
          </tr>
        `;
        })
        .join('');
    }

    // ==================== V10: INVENTORY / POS & RECEIPTS ARCHIVE & COACH STATEMENT ====================
    function renderInventorySelectAndTable() {
      const sel = document.getElementById('finInventorySelect');
      if (sel) {
        const prev = sel.value;
        sel.innerHTML =
          '<option value="">— إدخال يدوي حر —</option>' +
          state.inventory
            .map(
              (item) =>
                `<option value="${item.id}">${item.name} (متوفر: ${item.stockQty} | بيع: ${item.sellPrice} د.ل)</option>`
            )
            .join('');
        if (prev && state.inventory.some((x) => x.id === prev)) sel.value = prev;
      }

      const tbody = document.getElementById('inventoryTbody');
      if (!tbody) return;
      if (!state.inventory.length) {
        tbody.innerHTML =
          '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:16px;">لا توجد أصناف مسجلة في المخزون بعد.</td></tr>';
        return;
      }
      tbody.innerHTML = state.inventory
        .map((item) => {
          const isLow = Number(item.stockQty) <= Number(item.minAlert || 3);
          return `
          <tr>
            <td><strong>${item.name}</strong></td>
            <td>${item.category}</td>
            <td><strong>${item.stockQty}</strong></td>
            <td>${Number(item.buyPrice).toFixed(1)} د.ل</td>
            <td>${Number(item.sellPrice).toFixed(1)} د.ل</td>
            <td>${
              isLow
                ? '<span class="low-stock-pill">⚠️ كمية منخفضة</span>'
                : '<span class="badge badge-green">متوفر</span>'
            }</td>
            <td>
              <button type="button" class="btn btn-danger btn-sm" onclick="deleteInventoryItem('${item.id}')">🗑️</button>
            </td>
          </tr>
        `;
        })
        .join('');
    }

    function onFinanceItemSelectChange() {
      const invId = document.getElementById('finInventorySelect')?.value || '';
      if (!invId) return;
      const item = state.inventory.find((x) => x.id === invId);
      if (!item) return;
      const txType = document.getElementById('finTxType')?.value || 'مبيعات';
      document.getElementById('finTxTitle').value = item.name;
      document.getElementById('finTxCategory').value = item.category || 'مكملات ومشروبات';
      document.getElementById('finTxUnitPrice').value =
        txType === 'مشتريات' ? item.buyPrice : item.sellPrice;
      calcFinanceTxTotal();
    }

    async function saveInventoryItem(e) {
      e.preventDefault();
      const name = document.getElementById('invItemName').value.trim();
      if (!name) return showToast('يرجى إدخال اسم الصنف');
      const existing = state.inventory.find(
        (x) => x.name.trim().toLowerCase() === name.toLowerCase()
      );
      const item = {
        id: existing ? existing.id : 'INV-' + Date.now(),
        name,
        category: document.getElementById('invItemCategory').value,
        stockQty: Number(normalizeDigits(document.getElementById('invItemQty').value)) || 0,
        buyPrice: Number(normalizeDigits(document.getElementById('invItemBuyPrice').value)) || 0,
        sellPrice: Number(normalizeDigits(document.getElementById('invItemSellPrice').value)) || 0,
        minAlert: Number(normalizeDigits(document.getElementById('invItemMinAlert').value)) || 3
      };
      if (existing) {
        Object.assign(existing, item);
      } else {
        state.inventory.push(item);
      }
      persist();
      await cloudUpsertInventoryItem(item);
      document.getElementById('inventoryForm').reset();
      document.getElementById('invItemQty').value = '10';
      document.getElementById('invItemMinAlert').value = '3';
      renderInventorySelectAndTable();
      showToast(`✅ تم حفظ الصنف "${name}" في المخزون`);
    }

    async function deleteInventoryItem(id) {
      if (!confirm('هل تريد حذف هذا الصنف من المخزون؟')) return;
      state.inventory = state.inventory.filter((x) => x.id !== id);
      persist();
      await cloudDeleteInventoryItem(id);
      renderInventorySelectAndTable();
      showToast('تم حذف الصنف من المخزون');
    }

    function renderReceiptsArchiveTable() {
      const tbody = document.getElementById('receiptsArchiveTbody');
      if (!tbody) return;
      const q = (document.getElementById('receiptArchiveSearch')?.value || '').trim().toLowerCase();
      const filtered = state.receipts.filter(
        (r) =>
          !q ||
          (r.receiptNo || '').toLowerCase().includes(q) ||
          (r.partyName || '').toLowerCase().includes(q) ||
          (r.itemTitle || '').toLowerCase().includes(q)
      );
      if (!filtered.length) {
        tbody.innerHTML =
          '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:18px;">لا توجد إيصالات مالية محفوظة في الأرشيف بعد.</td></tr>';
        return;
      }
      tbody.innerHTML = filtered
        .slice(0, 150)
        .map(
          (r) => `
        <tr>
          <td><code dir="ltr">${r.receiptNo}</code></td>
          <td>${r.dateTime}</td>
          <td><span class="badge badge-teal">${r.receiptKind}</span></td>
          <td><strong>${r.partyName}</strong></td>
          <td><strong>${Number(r.paidAmount).toFixed(2)} د.ل</strong></td>
          <td>${Number(r.remainingAmount).toFixed(2)} د.ل</td>
          <td>
            <button type="button" class="btn btn-primary btn-sm" onclick="openArchivedReceiptByNo('${r.receiptNo}')">👁️ عرض وطباعة</button>
          </td>
        </tr>
      `
        )
        .join('');
    }

    function openArchivedReceiptByNo(receiptNo) {
      const rec = state.receipts.find((r) => r.receiptNo === receiptNo);
      if (!rec) return showToast('لم يتم العثور على الإيصال');
      showPaymentReceiptModal(rec);
    }

    function printCurrentReceiptThermal80mm() {
      if (!_activePaymentReceipt) return;
      const r = _activePaymentReceipt;
      const area = document.getElementById('printArea');
      area.innerHTML = `
        <div class="thermal-80mm-paper">
          <h3>${state.club.name}</h3>
          <div style="text-align:center;font-size:10px;">${state.club.address} | 0923482662</div>
          <hr />
          <div style="text-align:center;font-weight:800;">${r.receiptKind}</div>
          <div class="thermal-row"><span>رقم الإيصال:</span><strong dir="ltr">${r.receiptNo}</strong></div>
          <div class="thermal-row"><span>التاريخ:</span><span>${r.dateTime}</span></div>
          <hr />
          <div><strong>${r.partyLabel}:</strong> ${r.partyName}</div>
          <div><strong>البيان:</strong> ${r.itemTitle}</div>
          <hr />
          <div class="thermal-row"><span>المبلغ الكلي:</span><strong>${Number(r.totalAmount).toFixed(2)} د.ل</strong></div>
          <div class="thermal-row"><span>المدفوع الآن:</span><strong>${Number(r.paidAmount).toFixed(2)} د.ل</strong></div>
          <div class="thermal-row"><span>المتبقي:</span><strong>${Number(r.remainingAmount).toFixed(2)} د.ل</strong></div>
          <div class="thermal-row"><span>طريقة الدفع:</span><span>${r.paymentMethod}</span></div>
          <hr />
          <div style="text-align:center;font-weight:700;font-size:10px;">${r.amountInWords}</div>
          <div style="text-align:center;font-size:10px;margin-top:6px;">الموظف: ${r.issuedBy} — شكراً لاشتراككم</div>
        </div>
      `;
      setTimeout(() => window.print(), 200);
    }

    // Detailed Coach Statement Modal & Exports
    let _activeCoachStatementData = null;

    function openCoachAccountStatement(coachName) {
      const summary = computeCoachCommissionSummary().find((c) => c.coachName === coachName);
      if (!summary) return showToast('لم يتم العثور على بيانات المدرب');
      const trainees = state.members.filter(
        (m) => (m.coach || '').trim().toLowerCase() === coachName.toLowerCase()
      );
      const payouts = state.financeTx.filter(
        (tx) =>
          tx.type === 'صرف نسبة مدرب' &&
          (tx.title || '').trim().toLowerCase().includes(coachName.toLowerCase())
      );
      _activeCoachStatementData = { summary, trainees, payouts };

      document.getElementById('coachStatementTitle').textContent = `📄 كشف حساب تفصيلي للمدرب/ة: ${coachName}`;
      document.getElementById('coachStatementBody').innerHTML = `
        <div id="printableCoachStatementBox">
          <div class="stats-grid" style="margin-bottom:14px;">
            <div class="stat-card"><div><div class="stat-label">اشتراكات المتدربين</div><div class="stat-value">${summary.totalPaidFees.toFixed(1)} د.ل</div></div><div class="stat-icon">💳</div></div>
            <div class="stat-card"><div><div class="stat-label">المستحق (${summary.percent}%)</div><div class="stat-value">${summary.earned.toFixed(1)} د.ل</div></div><div class="stat-icon">🏅</div></div>
            <div class="stat-card"><div><div class="stat-label">المصروف للمدرب</div><div class="stat-value">${summary.paidOut.toFixed(1)} د.ل</div></div><div class="stat-icon">💸</div></div>
            <div class="stat-card"><div><div class="stat-label">المتبقي الصافي</div><div class="stat-value" style="color:#d97706;">${summary.remaining.toFixed(1)} د.ل</div></div><div class="stat-icon">⏳</div></div>
          </div>
          <div class="form-section-title">المتدربون التابعون للمدرب (${trainees.length})</div>
          <div class="table-wrap" style="margin-bottom:14px;">
            <table>
              <thead><tr><th>اسم المشترك</th><th>الباقة</th><th>الانتهاء</th><th>المدفوع</th><th>نصيب المدرب (${summary.percent}%)</th></tr></thead>
              <tbody>
                ${
                  trainees.length
                    ? trainees
                        .map(
                          (t) =>
                            `<tr><td><strong>${t.name}</strong></td><td>${t.packageType || 'شهري'}</td><td>${t.endDate || '—'}</td><td>${Number(t.paidAmount).toFixed(1)} د.ل</td><td><strong>${((Number(t.paidAmount) * summary.percent) / 100).toFixed(1)} د.ل</strong></td></tr>`
                        )
                        .join('')
                    : '<tr><td colspan="5" style="text-align:center;">لا يوجد متدربون</td></tr>'
                }
              </tbody>
            </table>
          </div>
          <div class="form-section-title">سجل الدفعات المصروفة للمدرب (${payouts.length})</div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>التاريخ</th><th>البيان</th><th>المبلغ المصروف</th><th>ملاحظات</th></tr></thead>
              <tbody>
                ${
                  payouts.length
                    ? payouts
                        .map(
                          (p) =>
                            `<tr><td>${p.date}</td><td>${p.title}</td><td><strong>${Number(p.totalAmount).toFixed(1)} د.ل</strong></td><td>${p.notes || '—'}</td></tr>`
                        )
                        .join('')
                    : '<tr><td colspan="4" style="text-align:center;">لا توجد دفعات مصروفة بعد</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
      `;
      document.getElementById('coachStatementModal').classList.add('open');
    }

    function printCoachStatementA4() {
      const box = document.getElementById('printableCoachStatementBox');
      if (!box || !_activeCoachStatementData) return;
      const area = document.getElementById('printArea');
      area.innerHTML = `
        <div style="font-family:Cairo,sans-serif;border:3px solid #0f766e;border-radius:16px;padding:20px;">
          <h2 style="margin:0 0 6px;color:#0f766e;">${state.club.name} — كشف حساب المدرب: ${_activeCoachStatementData.summary.coachName}</h2>
          <p style="margin:0 0 14px;font-size:0.85rem;color:#475569;">التاريخ: ${new Date().toLocaleString('ar-LY')} | العنوان: ${state.club.address}</p>
          ${box.innerHTML}
        </div>
      `;
      setTimeout(() => window.print(), 200);
    }

    async function exportActiveCoachStatementExcel() {
      if (!_activeCoachStatementData) return;
      const { summary, trainees, payouts } = _activeCoachStatementData;
      const ok = await exportCoachStatementExcelA4(state.club, summary, trainees, payouts);
      if (ok) {
        showToast('📊 تم تصدير كشف حساب المدرب المنسق (A4 + شعار النادي)');
      }
    }

    // ==================== INIT ====================
    loadSavedTheme();
    const _initToday = new Date().toISOString().split('T')[0];
    document.getElementById('mPayDate').value = _initToday;
    if (document.getElementById('mStartDate')) document.getElementById('mStartDate').value = _initToday;
    recalcSubscriptionEndDate();
    const fa = document.getElementById('footerAddress');
      if (fa) fa.textContent = state.club.address;
      const aa = document.getElementById('aboutModalAddress');
      if (aa) aa.textContent = state.club.address;
      const ac = document.getElementById('aboutClubTitle');
      if (ac) ac.textContent = state.club.name;
    enforceSecurityGates().then(() => {
      logVisitorAction('زيارة جديدة للتطبيق');
      if (window.location.hash === '#master-panel') openHiddenMasterPanel();
    });

// Expose handlers to global window scope for inline HTML event attributes
Object.assign(window, {
  activateLicense,
  addUser,
  applyCustomColor,
  applyGuestReadOnlyLock,
  applyRoleVisibility,
  applyTheme,
  applyUrlClubParamIfAny,
  buildClubBackupPayload,
  buildFinanceTxReceipt,
  buildFinanceWorkbook,
  buildMemberExportRows,
  buildMemberPaymentReceipt,
  buildProgressChartSvg,
  calcBMI,
  calcFinanceTxTotal,
  calcRemaining,
  checkInByBarcode,
  checkWeeklyBackupReminder,
  clearMasterSupabaseConfig,
  clearVisitorLog,
  closeHiddenMasterPanel,
  closeModal,
  closeVisitorLog,
  compressImageFile,
  computeCoachCommissionSummary,
  copyNewlyGeneratedKey,
  deactivateLicense,
  deleteFinanceTransaction,
  deleteInventoryItem,
  deleteMember,
  deleteSharedImage,
  deleteSpecificClubFromRegistry,
  deleteUser,
  dismissMobileInstallSheet,
  downloadJsonFile,
  editMember,
  enforceSecurityGates,
  enterGuestPreview,
  exitGuestToAuthGate,
  exitGuestToLogin,
  exportActiveCoachStatementExcel,
  exportCurrentClubBackupOnly,
  exportCurrentReceiptExcel,
  exportFinanceExcel,
  exportFinanceMobileOrDrive,
  exportFullBackupJson,
  exportMembersCSV,
  exportMembersExcel,
  exportSpecificClubFromRegistry,
  exportVisitorLogExcel,
  fetchPublicIp,
  findAccountByCredentials,
  freezeMemberSubscription,
  generateNewCloudLicense,
  generateReceiptNumber,
  getClubRegistry,
  getDeviceSummary,
  getEffectiveMapLink,
  getEmbedMapSrc,
  handleGateLogin,
  handleSecretTap,
  handleSmartInstall,
  importFullBackupJson,
  insertFoodIntoPlan,
  isIOSDevice,
  isMobileDevice,
  isStandaloneMode,
  loadMasterLicensesTable,
  loadSavedTheme,
  loadSelectedMemberPlan,
  loadUsersWithMigration,
  logVisitorAction,
  logoutCurrentUser,
  logoutUser,
  manualCloudSync,
  markWeeklyBackupCompleted,
  masterResetAccountPassword,
  masterToggleLicense,
  masterUnbindLicense,
  nextTip,
  onFinanceItemSelectChange,
  openAboutModal,
  openActivationFromPublic,
  openArchivedReceiptByNo,
  openClubSettingsModal,
  openCoachAccountStatement,
  openFinanceTxReceiptById,
  openFoodCatalogModal,
  openHiddenMasterPanel,
  openImageLightbox,
  openLoginModal,
  openMemberPlansTab,
  openMemberProfile,
  openMemberProgressHistory,
  openMemberReceiptOrPayment,
  openThemeModal,
  openVisitorLogPrompt,
  payoutCoachCommission,
  performMobileDirectLogin,
  performModalLogin,
  persist,
  playScanBeep,
  printCoachStatementA4,
  printCurrentReceipt,
  printCurrentReceiptThermal80mm,
  printInstallPoster,
  printMemberCard,
  printSelectedMemberPlan,
  proceedFromSplashToAuth,
  pushAllLocalToCloud,
  quickRenewMemberSubscription,
  recalcSubscriptionEndDate,
  renderActiveMemberProgressChart,
  renderAll,
  renderAttendanceTable,
  renderClubUI,
  renderCoachesDatalist,
  renderFinanceSection,
  renderFoodCatalog,
  renderInventorySelectAndTable,
  renderMasterAccountsTable,
  renderMasterClubsBackupTable,
  renderMasterPanelOverview,
  renderMasterVisitorTable,
  renderMemberPortal,
  renderMembersTable,
  renderPlanMemberSelect,
  renderPublicHome,
  renderQR,
  renderReceiptsArchiveTable,
  renderSharedImagesGallery,
  renderStats,
  renderTip,
  renderUsersTable,
  renderVisitorTable,
  resetClubLogoToDefault,
  resetRegistrationForm,
  saveAppUrl,
  saveClubBrand,
  saveClubLocation,
  saveCoachImageReply,
  saveCurrentClubToMultiRegistry,
  saveFinanceTransaction,
  saveInventoryItem,
  saveMasterSupabaseConfig,
  saveMember,
  saveMemberPlan,
  sendWhatsAppRenewalReminder,
  setCssVars,
  shadeHex,
  shareCurrentReceiptWhatsApp,
  showMobileClubSplash,
  showMobileInstallSheetIfNeeded,
  showPaymentReceiptModal,
  showToast,
  simulateWeeklyReminderAlert,
  startCameraScanner,
  stopCameraScanner,
  switchMasterTab,
  switchTab,
  syncAllClubBrandElements,
  syncFromCloud,
  testCloudFromMaster,
  toggleDiseaseFields,
  toggleInjuryFields,
  toggleTipPeriod,
  toggleUserStatus,
  triggerPwaInstall,
  triggerWeeklyBackupEmailAndExport,
  unlockHiddenMasterPanel,
  unlockVisitorLog,
  updateCoachCommissionRate,
  updateMasterWeeklyBackupStatus,
  updateThemeSelectionUI,
  uploadMemberImage
});
