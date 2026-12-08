import { createClient } from '@supabase/supabase-js';
import { hashPassword, normalizeDigits, verifyPasswordMatch } from './core.js';

const RUNTIME_CFG_KEY = 'sfc_runtime_supabase_cfg_v1';
const STORAGE_BUCKET = 'club-media';

export function sanitizeSupabaseUrl(url) {
  return String(url || '')
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

function getEffectiveConfig() {
  let url = (import.meta.env && import.meta.env.VITE_SUPABASE_URL) || '';
  let key = (import.meta.env && import.meta.env.VITE_SUPABASE_ANON_KEY) || '';

  if (!url || !key || url.includes('YOUR_PROJECT_ID')) {
    try {
      const rt = JSON.parse(localStorage.getItem(RUNTIME_CFG_KEY) || 'null');
      if (rt && rt.url && rt.key) {
        url = rt.url;
        key = rt.key;
      }
    } catch (_) {}
  }

  return { url: sanitizeSupabaseUrl(url), key: String(key || '').trim() };
}

let _client = null;
let _clientSig = '';
let _realtimeChannel = null;

export function getSupabaseClient() {
  const { url, key } = getEffectiveConfig();
  if (!url || !key || url.includes('YOUR_PROJECT_ID')) return null;
  const sig = `${url}|${key}`;
  if (!_client || _clientSig !== sig) {
    _client = createClient(url, key, {
      auth: { persistSession: false },
      realtime: { params: { eventsPerSecond: 5 } }
    });
    _clientSig = sig;
  }
  return _client;
}

export function isCloudEnabled() {
  return Boolean(getSupabaseClient());
}

export function isRealtimeConnected() {
  return Boolean(_realtimeChannel);
}

export function getCloudConfigSummary() {
  const { url, key } = getEffectiveConfig();
  return {
    configured: Boolean(url && key && !url.includes('YOUR_PROJECT_ID')),
    url: url || 'غير مضبوط',
    keyPreview: key ? key.slice(0, 10) + '...' + key.slice(-6) : 'غير مضبوط',
    realtimeActive: Boolean(_realtimeChannel)
  };
}

export function saveRuntimeSupabaseConfig(url, key) {
  const cleanUrl = sanitizeSupabaseUrl(url);
  const cleanKey = String(key || '').trim();
  if (!cleanUrl || !cleanKey) {
    localStorage.removeItem(RUNTIME_CFG_KEY);
    _client = null;
    _clientSig = '';
    return;
  }
  localStorage.setItem(RUNTIME_CFG_KEY, JSON.stringify({ url: cleanUrl, key: cleanKey }));
  _client = null;
  _clientSig = '';
}

// ==================== SUPABASE REALTIME SUBSCRIPTION ====================
export function subscribeToCloudRealtime(onRemoteChange) {
  const sb = getSupabaseClient();
  if (!sb) return null;
  if (_realtimeChannel) return _realtimeChannel;

  let debounceTimer = null;
  const triggerSync = (tableName) => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (typeof onRemoteChange === 'function') {
        onRemoteChange(tableName);
      }
    }, 650);
  };

  try {
    _realtimeChannel = sb
      .channel('sfc-live-sync-v10')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, () =>
        triggerSync('members')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, () =>
        triggerSync('attendance')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, () =>
        triggerSync('users')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'club_finance_transactions' }, () =>
        triggerSync('club_finance_transactions')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shared_images' }, () =>
        triggerSync('shared_images')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payment_receipts' }, () =>
        triggerSync('payment_receipts')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'club_inventory' }, () =>
        triggerSync('club_inventory')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'member_measurements_history' }, () =>
        triggerSync('member_measurements_history')
      )
      .subscribe();
    return _realtimeChannel;
  } catch (_) {
    _realtimeChannel = null;
    return null;
  }
}

// ==================== SUPABASE STORAGE MEDIA UPLOAD ====================
function dataUrlToBlob(dataUrl) {
  const parts = String(dataUrl).split(',');
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(parts[1]);
  const len = binary.length;
  const u8 = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    u8[i] = binary.charCodeAt(i);
  }
  return new Blob([u8], { type: mime });
}

/**
 * Uploads compressed image to Supabase Storage bucket `club-media` and returns public URL.
 * Falls back gracefully to original dataUrl if offline or bucket is unavailable.
 */
export async function cloudUploadMediaFile(folder, dataUrl) {
  const sb = getSupabaseClient();
  if (!sb || !dataUrl || !String(dataUrl).startsWith('data:image/')) {
    return { url: dataUrl, storedInBucket: false };
  }
  try {
    const blob = dataUrlToBlob(dataUrl);
    const ext = blob.type.includes('png') ? 'png' : 'jpg';
    const filePath = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: upErr } = await sb.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, blob, { contentType: blob.type, upsert: true });

    if (upErr) {
      return { url: dataUrl, storedInBucket: false, error: upErr.message };
    }
    const { data: pubData } = sb.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
    if (pubData && pubData.publicUrl) {
      return { url: pubData.publicUrl, storedInBucket: true };
    }
    return { url: dataUrl, storedInBucket: false };
  } catch (err) {
    return { url: dataUrl, storedInBucket: false, error: err.message };
  }
}

export async function cloudTestConnection() {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'لم يتم ضبط متغيرات Supabase (URL / ANON KEY)' };
  const t0 = performance.now();
  try {
    const { error } = await sb.from('club_settings').select('id').limit(1);
    const ms = Math.round(performance.now() - t0);
    if (error) return { ok: false, error: error.message, ms };
    return { ok: true, ms };
  } catch (err) {
    return { ok: false, error: err.message || 'خطأ في الشبكة' };
  }
}

export async function cloudLoadAll() {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, data: null, error: 'not_configured' };
  try {
    const [
      clubRes,
      usersRes,
      membersRes,
      plansRes,
      imgsRes,
      attRes,
      visRes,
      finRes,
      commRes,
      histRes,
      recRes,
      invRes
    ] = await Promise.all([
      sb.from('club_settings').select('*').eq('id', 1).maybeSingle(),
      sb.from('users').select('*').order('created_at', { ascending: true }),
      sb.from('members').select('*').order('created_at', { ascending: false }),
      sb.from('member_plans').select('*'),
      sb.from('shared_images').select('*').order('created_at', { ascending: false }),
      sb.from('attendance').select('*').order('created_at', { ascending: false }).limit(250),
      sb.from('visitor_logs').select('*').order('created_at', { ascending: false }).limit(300),
      sb.from('club_finance_transactions').select('*').order('created_at', { ascending: false }),
      sb.from('coach_commission_rates').select('*'),
      sb.from('member_measurements_history').select('*').order('created_at', { ascending: true }),
      sb.from('payment_receipts').select('*').order('created_at', { ascending: false }).limit(300),
      sb.from('club_inventory').select('*').order('name', { ascending: true })
    ]);

    const firstError =
      clubRes.error ||
      usersRes.error ||
      membersRes.error ||
      plansRes.error ||
      imgsRes.error ||
      attRes.error ||
      visRes.error;
    if (firstError) {
      return { ok: false, data: null, error: firstError.message };
    }

    const plansMap = {};
    (plansRes.data || []).forEach((p) => {
      plansMap[p.member_id] = p.plan_data || null;
    });

    const imagesMap = {};
    (imgsRes.data || []).forEach((img) => {
      if (!imagesMap[img.member_id]) imagesMap[img.member_id] = [];
      imagesMap[img.member_id].push({
        id: img.id,
        dataUrl: img.data_url,
        category: img.category,
        note: img.note,
        sharedWithCoach: img.shared_with_coach,
        uploadedBy: img.uploaded_by,
        uploadedAt: img.uploaded_at,
        coachReply: img.coach_reply || '',
        repliedBy: img.replied_by || '',
        repliedAt: img.replied_at || ''
      });
    });

    const historyMap = {};
    (histRes?.data || []).forEach((h) => {
      if (!historyMap[h.member_id]) historyMap[h.member_id] = [];
      historyMap[h.member_id].push({
        id: h.id,
        recordedAt: h.recorded_at,
        weight: h.weight,
        height: h.height,
        bmi: h.bmi,
        measurements: h.measurements || {}
      });
    });

    const club = clubRes.data
      ? {
          name: clubRes.data.name,
          tagline: clubRes.data.tagline,
          address: clubRes.data.address,
          mapUrl: clubRes.data.map_url || '',
          appUrl: clubRes.data.app_url || window.location.href,
          logoDataUrl: clubRes.data.logo_url || ''
        }
      : null;

    const users = (usersRes.data || []).map((u) => ({
      id: u.id,
      fullName: u.full_name,
      username: u.username,
      password: u.password,
      role: u.role,
      active: u.active,
      protected: Boolean(u.is_protected)
    }));

    const members = (membersRes.data || []).map((m) => ({
      id: m.id,
      name: m.name,
      age: m.age,
      phone: m.phone,
      weight: m.weight,
      height: m.height,
      bmi: m.bmi,
      hasDisease: m.has_disease,
      diseases: m.diseases || [],
      hasInjury: m.has_injury,
      injuryLocation: m.injury_location || '',
      measurements: m.measurements || {},
      measurementsHistory: historyMap[m.id] || [],
      shift: m.shift,
      coach: m.coach,
      packageType: m.package_type || 'شهري (30 يوم)',
      startDate: m.start_date || m.pay_date || '',
      endDate: m.end_date || '',
      sessionsTotal: Number(m.sessions_total) || 0,
      sessionsUsed: Number(m.sessions_used) || 0,
      frozenDays: Number(m.frozen_days) || 0,
      frozenUntil: m.frozen_until || '',
      totalFee: Number(m.total_fee) || 0,
      paidAmount: Number(m.paid_amount) || 0,
      remaining: Number(m.remaining) || 0,
      paymentMethod: m.payment_method,
      payDate: m.pay_date,
      notes: m.notes || '',
      accountUsername: m.account_username || m.phone,
      accountPassword: m.account_password || '1234',
      plan: plansMap[m.id] || null,
      sharedImages: imagesMap[m.id] || [],
      createdAt: m.created_at
    }));

    const attendance = (attRes.data || []).map((a) => ({
      time: a.time_label,
      dateKey: a.date_key,
      memberId: a.member_id,
      memberName: a.member_name,
      shift: a.shift,
      coach: a.coach
    }));

    const visitors = (visRes.data || []).map((v) => ({
      time: v.time_label,
      sessionId: v.session_id,
      ip: v.ip || '—',
      action: v.action,
      user: v.user_label,
      device: v.device
    }));

    const financeTx = (finRes?.data || []).map((tx) => ({
      id: tx.id,
      clubName: tx.club_name || '',
      type: tx.tx_type,
      title: tx.title,
      category: tx.category || 'أخرى',
      quantity: Number(tx.quantity) || 1,
      unitPrice: Number(tx.unit_price) || 0,
      totalAmount: Number(tx.total_amount) || 0,
      paymentMethod: tx.payment_method || 'نقدي',
      date: tx.tx_date,
      notes: tx.notes || '',
      createdBy: tx.created_by || ''
    }));

    const coachRates = {};
    (commRes?.data || []).forEach((r) => {
      coachRates[r.coach_name] = Number(r.commission_percent) || 30;
    });

    const receipts = (recRes?.data || []).map((r) => ({
      receiptNo: r.receipt_no,
      clubName: r.club_name || '',
      dateTime: r.date_time || '',
      receiptKind: r.receipt_kind || '',
      partyLabel: r.party_label || '',
      partyName: r.party_name || '',
      partyId: r.party_id || '',
      partyPhone: r.party_phone || '—',
      itemTitle: r.item_title || '',
      totalAmount: Number(r.total_amount) || 0,
      paidAmount: Number(r.paid_amount) || 0,
      remainingAmount: Number(r.remaining_amount) || 0,
      paymentMethod: r.payment_method || 'نقدي',
      amountInWords: r.amount_in_words || '',
      issuedBy: r.issued_by || ''
    }));

    const inventory = (invRes?.data || []).map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category || 'مكملات ومشروبات',
      stockQty: Number(item.stock_qty) || 0,
      buyPrice: Number(item.buy_price) || 0,
      sellPrice: Number(item.sell_price) || 0,
      minAlert: Number(item.min_alert) || 3
    }));

    return {
      ok: true,
      data: { club, users, members, attendance, visitors, financeTx, coachRates, receipts, inventory },
      error: null
    };
  } catch (err) {
    return { ok: false, data: null, error: err.message || 'network_error' };
  }
}

export async function cloudAuthenticateDirect(un, pw) {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const normUn = normalizeDigits(un).trim().toLowerCase();
  const normPw = normalizeDigits(pw).trim();
  const hashedPw = hashPassword(normPw);

  // 1. Try secure PostgreSQL RPC `verify_club_login` first
  try {
    const { data: rpcData, error: rpcErr } = await sb.rpc('verify_club_login', {
      p_username: normUn,
      p_password: normPw,
      p_password_hash: hashedPw
    });
    if (!rpcErr && rpcData && rpcData.found) {
      return {
        id: rpcData.id,
        fullName: rpcData.fullName,
        username: rpcData.username,
        role: rpcData.role,
        memberId: rpcData.memberId || undefined,
        active: Boolean(rpcData.active),
        protected: Boolean(rpcData.protected)
      };
    }
  } catch (_) {}

  // 2. Fallback to direct table query supporting both hashed & legacy passwords
  try {
    const [{ data: usersData }, { data: membersData }] = await Promise.all([
      sb.from('users').select('*'),
      sb.from('members').select('*')
    ]);
    const staff = (usersData || []).find(
      (u) =>
        normalizeDigits(u.username).trim().toLowerCase() === normUn &&
        verifyPasswordMatch(u.password, normPw)
    );
    if (staff) {
      return {
        id: staff.id,
        fullName: staff.full_name,
        username: staff.username,
        password: staff.password,
        role: staff.role,
        active: staff.active,
        protected: Boolean(staff.is_protected)
      };
    }
    const member = (membersData || []).find(
      (m) =>
        (normalizeDigits(m.account_username).trim().toLowerCase() === normUn ||
          normalizeDigits(m.phone).trim().toLowerCase() === normUn) &&
        verifyPasswordMatch(m.account_password || '1234', normPw)
    );
    if (member) {
      return {
        id: member.id,
        fullName: member.name,
        username: member.account_username || member.phone,
        role: 'مشترك',
        memberId: member.id,
        active: true,
        protected: false
      };
    }
    return null;
  } catch (_) {
    return null;
  }
}

export async function cloudSaveClub(club) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  let logoUrl = club.logoDataUrl || '';
  if (logoUrl.startsWith('data:image/')) {
    const up = await cloudUploadMediaFile('logos', logoUrl);
    logoUrl = up.url;
  }
  const { error } = await sb.from('club_settings').upsert({
    id: 1,
    name: club.name,
    tagline: club.tagline,
    address: club.address,
    map_url: club.mapUrl || '',
    app_url: club.appUrl || '',
    logo_url: logoUrl,
    updated_at: new Date().toISOString()
  });
  return { ok: !error, error: error?.message, logoUrl };
}

export async function cloudUpsertUser(u) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const storedPw = u.protected
    ? normalizeDigits(u.password).trim()
    : hashPassword(normalizeDigits(u.password).trim());
  const { error } = await sb.from('users').upsert({
    id: u.id,
    full_name: u.fullName,
    username: normalizeDigits(u.username).trim(),
    password: storedPw,
    role: u.role,
    active: u.active,
    is_protected: Boolean(u.protected)
  });
  return { ok: !error, error: error?.message };
}

export async function cloudDeleteUser(id) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('users').delete().eq('id', id);
  return { ok: !error, error: error?.message };
}

export async function cloudUpsertMember(m) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const rawMemberPw = normalizeDigits(m.accountPassword || '1234').trim();
  const storedMemberPw = rawMemberPw.startsWith('PWD_H2:') ? rawMemberPw : hashPassword(rawMemberPw);
  const { error } = await sb.from('members').upsert({
    id: m.id,
    name: m.name,
    age: Number(m.age) || null,
    phone: normalizeDigits(m.phone).trim(),
    weight: String(m.weight || ''),
    height: String(m.height || ''),
    bmi: m.bmi || '',
    has_disease: m.hasDisease || 'لا',
    diseases: m.diseases || [],
    has_injury: m.hasInjury || 'لا',
    injury_location: m.injuryLocation || '',
    measurements: m.measurements || {},
    shift: m.shift,
    coach: m.coach,
    package_type: m.packageType || 'شهري (30 يوم)',
    start_date: m.startDate || m.payDate || '',
    end_date: m.endDate || '',
    sessions_total: Number(m.sessionsTotal) || 0,
    sessions_used: Number(m.sessionsUsed) || 0,
    frozen_days: Number(m.frozenDays) || 0,
    frozen_until: m.frozenUntil || '',
    total_fee: Number(m.totalFee) || 0,
    paid_amount: Number(m.paidAmount) || 0,
    remaining: Number(m.remaining) || 0,
    payment_method: m.paymentMethod,
    pay_date: m.payDate,
    notes: m.notes || '',
    account_username: normalizeDigits(m.accountUsername || m.phone).trim(),
    account_password: storedMemberPw
  });
  return { ok: !error, error: error?.message };
}

export async function cloudDeleteMember(id) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('members').delete().eq('id', id);
  return { ok: !error, error: error?.message };
}

export async function cloudAddMeasurementHistory(memberId, snap) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('member_measurements_history').upsert({
    id: snap.id,
    member_id: memberId,
    recorded_at: snap.recordedAt,
    weight: String(snap.weight || ''),
    height: String(snap.height || ''),
    bmi: snap.bmi || '',
    measurements: snap.measurements || {}
  });
  return { ok: !error, error: error?.message };
}

export async function cloudSavePlan(memberId, planData) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('member_plans').upsert({
    member_id: memberId,
    plan_data: planData,
    updated_at: new Date().toISOString()
  });
  return { ok: !error, error: error?.message };
}

export async function cloudAddImage(memberId, img) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  let finalUrl = img.dataUrl;
  if (finalUrl && finalUrl.startsWith('data:image/')) {
    const uploaded = await cloudUploadMediaFile(`members/${memberId}`, finalUrl);
    finalUrl = uploaded.url;
  }
  const { error } = await sb.from('shared_images').upsert({
    id: img.id,
    member_id: memberId,
    data_url: finalUrl,
    category: img.category,
    note: img.note || '',
    shared_with_coach: img.sharedWithCoach || '',
    uploaded_by: img.uploadedBy || '',
    uploaded_at: img.uploadedAt || '',
    coach_reply: img.coachReply || '',
    replied_by: img.repliedBy || '',
    replied_at: img.repliedAt || ''
  });
  return { ok: !error, error: error?.message, url: finalUrl };
}

export async function cloudDeleteImage(imgId) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('shared_images').delete().eq('id', imgId);
  return { ok: !error, error: error?.message };
}

export async function cloudAddAttendance(rec) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('attendance').insert({
    time_label: rec.time,
    date_key: rec.dateKey,
    member_id: rec.memberId,
    member_name: rec.memberName,
    shift: rec.shift,
    coach: rec.coach
  });
  return { ok: !error, error: error?.message };
}

export async function cloudLogVisitor(entry) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('visitor_logs').insert({
    time_label: entry.time,
    session_id: entry.sessionId,
    ip: entry.ip,
    action: entry.action,
    user_label: entry.user,
    device: entry.device
  });
  return { ok: !error, error: error?.message };
}

export async function cloudClearVisitors() {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('visitor_logs').delete().neq('id', 0);
  return { ok: !error, error: error?.message };
}

// ==================== RECEIPTS & INVENTORY CLOUD SYNC ====================
export async function cloudUpsertReceipt(rec) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('payment_receipts').upsert({
    receipt_no: rec.receiptNo,
    club_name: rec.clubName || '',
    date_time: rec.dateTime || '',
    receipt_kind: rec.receiptKind || '',
    party_label: rec.partyLabel || '',
    party_name: rec.partyName || '',
    party_id: rec.partyId || '',
    party_phone: rec.partyPhone || '—',
    item_title: rec.itemTitle || '',
    total_amount: Number(rec.totalAmount) || 0,
    paid_amount: Number(rec.paidAmount) || 0,
    remaining_amount: Number(rec.remainingAmount) || 0,
    payment_method: rec.paymentMethod || 'نقدي',
    amount_in_words: rec.amountInWords || '',
    issued_by: rec.issuedBy || ''
  });
  return { ok: !error, error: error?.message };
}

export async function cloudUpsertInventoryItem(item) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('club_inventory').upsert({
    id: item.id,
    name: item.name,
    category: item.category || 'مكملات ومشروبات',
    stock_qty: Number(item.stockQty) || 0,
    buy_price: Number(item.buyPrice) || 0,
    sell_price: Number(item.sellPrice) || 0,
    min_alert: Number(item.minAlert) || 3,
    updated_at: new Date().toISOString()
  });
  return { ok: !error, error: error?.message };
}

export async function cloudDeleteInventoryItem(id) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('club_inventory').delete().eq('id', id);
  return { ok: !error, error: error?.message };
}

// ==================== CLOUD LICENSE MANAGEMENT (FOR ACTIVATION & HIDDEN PANEL) ====================
export async function cloudVerifyAndBindLicense(serialHash, maskedKey, deviceFp) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: true, mode: 'local' };
  try {
    const { data, error } = await sb
      .from('licenses')
      .select('*')
      .eq('serial_hash', serialHash)
      .maybeSingle();

    if (error) return { ok: true, mode: 'local_fallback' };
    if (!data || !data.is_active) {
      return { ok: false, reason: 'invalid' };
    }
    if (data.bound_device_fp && data.bound_device_fp !== deviceFp) {
      return { ok: false, reason: 'used_elsewhere', boundTo: data.bound_device_fp };
    }
    if (!data.bound_device_fp) {
      await sb
        .from('licenses')
        .update({
          masked_key: maskedKey,
          bound_device_fp: deviceFp,
          activated_at: new Date().toISOString()
        })
        .eq('serial_hash', serialHash);
    }
    return { ok: true, mode: 'cloud' };
  } catch (_) {
    return { ok: true, mode: 'local_fallback' };
  }
}

export async function cloudCheckDeviceLicenseActive(serialHash, deviceFp) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: true, checked: false };
  try {
    const { data, error } = await sb
      .from('licenses')
      .select('*')
      .eq('serial_hash', serialHash)
      .maybeSingle();
    if (error || !data) return { ok: true, checked: false };
    if (!data.is_active) return { ok: false, reason: 'revoked' };
    if (data.bound_device_fp && data.bound_device_fp !== deviceFp) {
      return { ok: false, reason: 'rebound_elsewhere' };
    }
    return { ok: true, checked: true };
  } catch (_) {
    return { ok: true, checked: false };
  }
}

export async function cloudListLicenses() {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, data: [] };
  const { data, error } = await sb
    .from('licenses')
    .select('*')
    .order('activated_at', { ascending: false, nullsFirst: false });
  return { ok: !error, data: data || [], error: error?.message };
}

export async function cloudCreateLicense(serialHash, maskedKey) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'السحابة غير متصلة' };
  const { error } = await sb.from('licenses').upsert({
    serial_hash: serialHash,
    masked_key: maskedKey,
    bound_device_fp: null,
    is_active: true,
    activated_at: null
  });
  return { ok: !error, error: error?.message };
}

export async function cloudUnbindLicense(serialHash) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'السحابة غير متصلة' };
  const { error } = await sb
    .from('licenses')
    .update({ bound_device_fp: null, activated_at: null })
    .eq('serial_hash', serialHash);
  return { ok: !error, error: error?.message };
}

export async function cloudToggleLicenseActive(serialHash, isActive) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'السحابة غير متصلة' };
  const { error } = await sb
    .from('licenses')
    .update({ is_active: Boolean(isActive) })
    .eq('serial_hash', serialHash);
  return { ok: !error, error: error?.message };
}

export async function cloudPushAllLocalData(stateObj) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'السحابة غير مفعّلة' };
  try {
    await cloudSaveClub(stateObj.club);
    for (const u of stateObj.users || []) {
      await cloudUpsertUser(u);
    }
    for (const m of stateObj.members || []) {
      await cloudUpsertMember(m);
      if (m.plan) await cloudSavePlan(m.id, m.plan);
      for (const h of m.measurementsHistory || []) {
        await cloudAddMeasurementHistory(m.id, h);
      }
      for (const img of m.sharedImages || []) {
        await cloudAddImage(m.id, img);
      }
    }
    for (const tx of stateObj.financeTx || []) {
      await cloudUpsertFinanceTx(tx);
    }
    for (const [cName, pct] of Object.entries(stateObj.coachRates || {})) {
      await cloudSaveCoachRate(cName, pct);
    }
    for (const rec of stateObj.receipts || []) {
      await cloudUpsertReceipt(rec);
    }
    for (const item of stateObj.inventory || []) {
      await cloudUpsertInventoryItem(item);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// ==================== MANAGER FINANCE & COACH COMMISSIONS CLOUD SYNC ====================
export async function cloudUpsertFinanceTx(tx) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('club_finance_transactions').upsert({
    id: tx.id,
    club_name: tx.clubName || '',
    tx_type: tx.type,
    title: tx.title,
    category: tx.category || 'أخرى',
    quantity: Number(tx.quantity) || 1,
    unit_price: Number(tx.unitPrice) || 0,
    total_amount: Number(tx.totalAmount) || 0,
    payment_method: tx.paymentMethod || 'نقدي',
    tx_date: tx.date,
    notes: tx.notes || '',
    created_by: tx.createdBy || ''
  });
  return { ok: !error, error: error?.message };
}

export async function cloudDeleteFinanceTx(id) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('club_finance_transactions').delete().eq('id', id);
  return { ok: !error, error: error?.message };
}

export async function cloudSaveCoachRate(coachName, percent) {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, offline: true };
  const { error } = await sb.from('coach_commission_rates').upsert({
    coach_name: coachName,
    commission_percent: Number(percent) || 0,
    updated_at: new Date().toISOString()
  });
  return { ok: !error, error: error?.message };
}
