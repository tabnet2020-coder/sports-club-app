-- ============================================================
-- قاعدة بيانات نظام إدارة النادي الرياضي (نادي اللياقة الذكي) - v10
-- منصة: Supabase (PostgreSQL + Storage + Realtime + RPC)
-- آمن للتشغيل المتكرر (يحافظ على جميع البيانات السابقة ويضيف التحديثات)
-- ============================================================

-- 1. جدول إعدادات النادي
CREATE TABLE IF NOT EXISTS club_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  name TEXT NOT NULL DEFAULT 'نادي اللياقة الذكي',
  tagline TEXT DEFAULT 'صحتك ولياقتك تبدأ بخطوة ذكية كل يوم',
  address TEXT DEFAULT 'سبها، ليبيا',
  map_url TEXT DEFAULT '',
  app_url TEXT DEFAULT '',
  logo_url TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE club_settings ADD COLUMN IF NOT EXISTS logo_url TEXT DEFAULT '';

-- 2. جدول المستخدمين (الأدمن، المدربون، الاستقبال، المحاسبة)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL,
  active BOOLEAN DEFAULT TRUE,
  is_protected BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. جدول المشتركين (مع باقات الاشتراك وتاريخ البداية والانتهاء والتجميد)
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  age INTEGER,
  phone TEXT NOT NULL,
  weight TEXT,
  height TEXT,
  bmi TEXT,
  has_disease TEXT DEFAULT 'لا',
  diseases JSONB DEFAULT '[]'::jsonb,
  has_injury TEXT DEFAULT 'لا',
  injury_location TEXT DEFAULT '',
  measurements JSONB DEFAULT '{}'::jsonb,
  shift TEXT NOT NULL,
  coach TEXT NOT NULL,
  package_type TEXT DEFAULT 'شهري (30 يوم)',
  start_date TEXT,
  end_date TEXT,
  sessions_total INTEGER DEFAULT 0,
  sessions_used INTEGER DEFAULT 0,
  frozen_days INTEGER DEFAULT 0,
  frozen_until TEXT DEFAULT '',
  total_fee NUMERIC(10,2) DEFAULT 0,
  paid_amount NUMERIC(10,2) DEFAULT 0,
  remaining NUMERIC(10,2) DEFAULT 0,
  payment_method TEXT,
  pay_date TEXT,
  notes TEXT DEFAULT '',
  account_username TEXT,
  account_password TEXT DEFAULT '1234',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE members ADD COLUMN IF NOT EXISTS package_type TEXT DEFAULT 'شهري (30 يوم)';
ALTER TABLE members ADD COLUMN IF NOT EXISTS start_date TEXT;
ALTER TABLE members ADD COLUMN IF NOT EXISTS end_date TEXT;
ALTER TABLE members ADD COLUMN IF NOT EXISTS sessions_total INTEGER DEFAULT 0;
ALTER TABLE members ADD COLUMN IF NOT EXISTS sessions_used INTEGER DEFAULT 0;
ALTER TABLE members ADD COLUMN IF NOT EXISTS frozen_days INTEGER DEFAULT 0;
ALTER TABLE members ADD COLUMN IF NOT EXISTS frozen_until TEXT DEFAULT '';

-- 4. جدول سجل تطور القياسات والوزن للمشتركين
CREATE TABLE IF NOT EXISTS member_measurements_history (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  recorded_at TEXT NOT NULL,
  weight TEXT,
  height TEXT,
  bmi TEXT,
  measurements JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. جدول التمرين الأسبوعي والنظام الغذائي
CREATE TABLE IF NOT EXISTS member_plans (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  plan_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. جدول صور التحاليل والملفات المشتركة مع المدرب
CREATE TABLE IF NOT EXISTS shared_images (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  data_url TEXT NOT NULL,
  category TEXT NOT NULL,
  note TEXT DEFAULT '',
  shared_with_coach TEXT,
  uploaded_by TEXT,
  uploaded_at TEXT,
  coach_reply TEXT DEFAULT '',
  replied_by TEXT,
  replied_at TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. جدول الحضور اليومي عبر الباركود
CREATE TABLE IF NOT EXISTS attendance (
  id BIGSERIAL PRIMARY KEY,
  time_label TEXT NOT NULL,
  date_key TEXT NOT NULL,
  member_id TEXT NOT NULL,
  member_name TEXT NOT NULL,
  shift TEXT,
  coach TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. جدول مفاتيح التفعيل السحابية (مرتبطة بالبصمة الإلكترونية للجهاز)
CREATE TABLE IF NOT EXISTS licenses (
  serial_hash TEXT PRIMARY KEY,
  masked_key TEXT,
  bound_device_fp TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  activated_at TIMESTAMPTZ
);

-- 9. جدول سجل الزوار والأنشطة
CREATE TABLE IF NOT EXISTS visitor_logs (
  id BIGSERIAL PRIMARY KEY,
  time_label TEXT NOT NULL,
  session_id TEXT NOT NULL,
  ip TEXT,
  action TEXT NOT NULL,
  user_label TEXT,
  device TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. جدول الإدارة المالية للمدير (المبيعات، المشتريات، المصروفات، وصرف نسب المدربين)
CREATE TABLE IF NOT EXISTS club_finance_transactions (
  id TEXT PRIMARY KEY,
  club_name TEXT DEFAULT 'نادي اللياقة الذكي',
  tx_type TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT DEFAULT 'أخرى',
  quantity NUMERIC(10,2) DEFAULT 1,
  unit_price NUMERIC(10,2) DEFAULT 0,
  total_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  payment_method TEXT DEFAULT 'نقدي',
  tx_date TEXT NOT NULL,
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 11. جدول نسب المدربين المئوية
CREATE TABLE IF NOT EXISTS coach_commission_rates (
  coach_name TEXT PRIMARY KEY,
  commission_percent NUMERIC(5,2) NOT NULL DEFAULT 30,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 12. جدول أرشيف الإيصالات المالية الرسمية
CREATE TABLE IF NOT EXISTS payment_receipts (
  receipt_no TEXT PRIMARY KEY,
  club_name TEXT,
  date_time TEXT,
  receipt_kind TEXT,
  party_label TEXT,
  party_name TEXT,
  party_id TEXT,
  party_phone TEXT,
  item_title TEXT,
  total_amount NUMERIC(10,2) DEFAULT 0,
  paid_amount NUMERIC(10,2) DEFAULT 0,
  remaining_amount NUMERIC(10,2) DEFAULT 0,
  payment_method TEXT,
  amount_in_words TEXT,
  issued_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 13. جدول المخزون والأصناف (مرتبط بالمبيعات والمشتريات)
CREATE TABLE IF NOT EXISTS club_inventory (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT DEFAULT 'مكملات ومشروبات',
  stock_qty NUMERIC(10,2) DEFAULT 0,
  buy_price NUMERIC(10,2) DEFAULT 0,
  sell_price NUMERIC(10,2) DEFAULT 0,
  min_alert NUMERIC(10,2) DEFAULT 3,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- تعطيل RLS ومنح الصلاحيات لدور الواجهة (anon / authenticated)
ALTER TABLE club_settings DISABLE ROW LEVEL SECURITY;
ALTER TABLE users DISABLE ROW LEVEL SECURITY;
ALTER TABLE members DISABLE ROW LEVEL SECURITY;
ALTER TABLE member_measurements_history DISABLE ROW LEVEL SECURITY;
ALTER TABLE member_plans DISABLE ROW LEVEL SECURITY;
ALTER TABLE shared_images DISABLE ROW LEVEL SECURITY;
ALTER TABLE attendance DISABLE ROW LEVEL SECURITY;
ALTER TABLE licenses DISABLE ROW LEVEL SECURITY;
ALTER TABLE visitor_logs DISABLE ROW LEVEL SECURITY;
ALTER TABLE club_finance_transactions DISABLE ROW LEVEL SECURITY;
ALTER TABLE coach_commission_rates DISABLE ROW LEVEL SECURITY;
ALTER TABLE payment_receipts DISABLE ROW LEVEL SECURITY;
ALTER TABLE club_inventory DISABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;

-- 14. إنشاء حاوية تخزين الصور السحابية (Supabase Storage Bucket: club-media)
INSERT INTO storage.buckets (id, name, public)
VALUES ('club-media', 'club-media', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public Access club-media'
  ) THEN
    CREATE POLICY "Public Access club-media"
      ON storage.objects FOR ALL
      TO public
      USING (bucket_id = 'club-media')
      WITH CHECK (bucket_id = 'club-media');
  END IF;
END $$;

-- 15. دالة التحقق الآمن من تسجيل الدخول (RPC) لدعم كلمات المرور المشفرة والقديمة
CREATE OR REPLACE FUNCTION verify_club_login(
  p_username TEXT,
  p_password TEXT,
  p_password_hash TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user RECORD;
  v_member RECORD;
  v_un TEXT := LOWER(TRIM(COALESCE(p_username, '')));
  v_pw TEXT := TRIM(COALESCE(p_password, ''));
  v_hash TEXT := TRIM(COALESCE(p_password_hash, ''));
BEGIN
  SELECT * INTO v_user
  FROM users
  WHERE LOWER(TRIM(username)) = v_un
    AND (TRIM(password) = v_pw OR (v_hash <> '' AND TRIM(password) = v_hash))
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'found', TRUE,
      'id', v_user.id,
      'fullName', v_user.full_name,
      'username', v_user.username,
      'role', v_user.role,
      'active', v_user.active,
      'protected', COALESCE(v_user.is_protected, FALSE)
    );
  END IF;

  SELECT * INTO v_member
  FROM members
  WHERE (LOWER(TRIM(COALESCE(account_username, ''))) = v_un OR LOWER(TRIM(COALESCE(phone, ''))) = v_un)
    AND (
      TRIM(COALESCE(account_password, '1234')) = v_pw
      OR (v_hash <> '' AND TRIM(COALESCE(account_password, '')) = v_hash)
    )
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'found', TRUE,
      'id', v_member.id,
      'fullName', v_member.name,
      'username', COALESCE(NULLIF(v_member.account_username, ''), v_member.phone),
      'role', 'مشترك',
      'memberId', v_member.id,
      'active', TRUE,
      'protected', FALSE
    );
  END IF;

  RETURN jsonb_build_object('found', FALSE);
END;
$$;

GRANT EXECUTE ON FUNCTION verify_club_login(TEXT, TEXT, TEXT) TO anon, authenticated;

-- 16. تفعيل المزامنة اللحظية (Supabase Realtime) للجداول الرئيسية
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE members, attendance, users, club_finance_transactions, shared_images, payment_receipts, club_inventory, member_measurements_history;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
END $$;

-- إدخال الإعدادات الافتراضية
INSERT INTO club_settings (id, name, tagline, address)
VALUES (1, 'نادي اللياقة الذكي', 'صحتك ولياقتك تبدأ بخطوة ذكية كل يوم', 'سبها، ليبيا')
ON CONFLICT (id) DO NOTHING;

-- إدخال حساب الأدمن الرئيسي
INSERT INTO users (id, full_name, username, password, role, active, is_protected)
VALUES ('ADMIN-MAIN', 'الأدمن الرئيسي', 'mo7eb', 'tabzed6699@#', 'الأدمن الرئيسي', TRUE, TRUE)
ON CONFLICT (id) DO NOTHING;

-- إدخال مفاتيح التفعيل الـ 25 (مشفرة)
INSERT INTO licenses (serial_hash) VALUES
  ('878135ffd0a6d9c9'), ('52ebc4b70ff32091'), ('a8e475301de6337d'),
  ('e70d9445bc099ebf'), ('61d6a1ec8fcd00e9'), ('9db08e2af8608fd5'),
  ('27f52170a69f9ecd'), ('435b297f54909a01'), ('79fa4ae06cf11149'),
  ('f6ccf4da281f05c7'), ('2c77bb8113b6e609'), ('d6e92633bdddb9f5'),
  ('a0cbc55976913c51'), ('e823d0ef466af71b'), ('a18d1e9dfe8d1299'),
  ('5999a269293d1e6f'), ('25c88b2dd7617e51'), ('61699d6d4261b8c5'),
  ('1d2ebc264ba8bf17'), ('4427c1aa1e4dbb0d'), ('4882704b29fff4bb'),
  ('7fe905cf1707cd59'), ('617792a1504ca76d'), ('b3ae3eeb708afb43'),
  ('bf36f87182ddb687')
ON CONFLICT (serial_hash) DO NOTHING;
