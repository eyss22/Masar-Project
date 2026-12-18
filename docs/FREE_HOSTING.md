# دليل رفع وتشغيل منصة مسار (MASAR) على الاستضافات المجانية

تم تجهيز المشروع للعمل مباشرة في بيئة الإنتاج على **Node.js 22+** مع واجهة مبنية عبر Vite وقاعدة بيانات SQLite مدمجة دون الحاجة إلى تثبيت أي قواعد بيانات خارجية.

---

## الخيار الأول: Render.com (مجاني وسهل — عبر GitHub)
يحتوي المشروع على ملف `render.yaml` الجاهز للإعداد التلقائي:
1. احفظ المشروع في مستودع على **GitHub** (من زر الحفظ إلى GitHub في أعلى AI Studio).
2. سجّل الدخول إلى [Render](https://render.com) واختر **New → Blueprint** (أو **New → Web Service**).
3. اربط مستودع GitHub الخاص بك:
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
4. أضف متغيرات البيئة التالية في Render:
   - `NODE_ENV=production`
   - `MASAR_SESSION_SECRET` *(قيمة عشوائية طويلة، أو تُولد تلقائيًا عبر `render.yaml`)*
   - `ALLOW_DEMO_SEED=false` *(أو `true` إذا أردت تحميل الجامعات والكتب التجريبية تلقائيًا)*
   - *(اختياري لتفعيل البريد الإلكتروني في الإنتاج)* `MAIL_FROM` مع `RESEND_API_KEY` أو إعدادات SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`).
5. عند أول فتح للموقع بعد النشر، اضغط **تسجيل الدخول** واختر **أول تشغيل: إعداد حساب المشرف العام** لإنشاء حساب الأدمن الخاص بك.

> **ملاحظة مهمة للخطط المجانية:** الخطة المجانية في Render تعيد ضبط القرص المؤقت عند إعادة التشغيل أو الخمول؛ لحفظ قاعدة البيانات والملفات المرفوعة بشكل دائم على أي استضافة تدعم التخزين الدائم (Persistent Disk)، اربط القرص على مسار مثل `/data` واضبط متغير `MASAR_STORAGE_DIR=/data`.

---

## الخيار الثاني: Docker Compose / Koyeb / Fly.io / Railway
المشروع يحتوي على `Dockerfile` و`docker-compose.yml` جاهزين للتشغيل الفوري على `node:22-alpine`:
- **التشغيل بأمر واحد محليًا أو على أي خادم سحابي (VPS):**
  ```bash
  docker compose up -d --build
  ```
- **المنفذ (Port):** `3000` (أو متغير `PORT` الذي تمرّره الاستضافة تلقائيًا).
- **أمر البناء:** `npm install && npm run build`
- **أمر التشغيل:** `npm start` (`node server.ts`).
- **التخزين الدائم:** يربط `docker-compose.yml` مجلد `/data` تلقائيًا عبر `masar_data:/data` (`MASAR_STORAGE_DIR=/data`) لحفظ قاعدة البيانات وملفات الكتب المرفوعة.
- **نقاط فحص وانتشار API المفتوحة:**
  - فحص الحالة: `/api/health`
  - مستكشف الـ API التفاعلي: `/api/docs`
  - مواصفات OpenAPI 3.0: `/api/v1/openapi.json`
  - تصدير الكتالوج الفلسطيني الموثق (JSON/CSV): `/api/v1/catalog/export`

---

## الخيار الثالث: استضافة PHP + MySQL مجانية (مثل InfinityFree)
يتضمن المشروع أيضًا نسخة PHP كاملة في مجلد `php-xampp/` مع ملف قاعدة البيانات `database/MASAR_mysql.sql`:
1. ارفع محتويات مجلد `php-xampp/` إلى مجلد الاستضافة (`htdocs`) واجعل مجلد العرض الرئيسي يشير إلى `php-xampp/public/`.
2. أنشئ قاعدة بيانات MySQL واستورد إليها الملف `database/MASAR_mysql.sql` عبر `phpMyAdmin`.
3. عدّل بيانات الاتصال في `php-xampp/config/config.php` واضبط `'app_env' => 'production'` وغيّر `'app_key'` لمفتاح آمن.
