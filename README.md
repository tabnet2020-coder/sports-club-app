# نظام إدارة النادي الرياضي (نادي اللياقة الذكي) - v7 Vite + Supabase PWA 🏋️‍♀️

تطبيق ويب تقدمي (PWA) متكامل باللغة العربية (RTL) لإدارة الأندية الرياضية، مزوّد بمزامنة سحابية عبر **Supabase**، وبصمة إلكترونية دائمة للجهاز (لا تتأثر بتغيّر عنوان IP)، وتثبيت فوري على الهواتف (Android و iOS)، ولوحة تحكم خاصة مخفية للمالك.

## إعدادات النشر على Render (Static Site)
- **Build Command:** `npm install && npm run build`
- **Publish Directory:** `dist`
- **Environment Variables:**
  - `VITE_SUPABASE_URL` = رابط مشروع Supabase (مثال: `https://nooesumvjraychhpajdi.supabase.co`)
  - `VITE_SUPABASE_ANON_KEY` = مفتاح `anon public` من إعدادات API في Supabase

## إعداد قاعدة البيانات (Supabase)
انسخ محتوى `supabase/schema.sql` وشغّله مرة واحدة داخل **SQL Editor** في Supabase.

---
**تطوير وإدارة النظام:** عمر الطابوني  
**البريد الإلكتروني:** tabnet2020@gmail.com  
**الهاتف:** 0923482662
