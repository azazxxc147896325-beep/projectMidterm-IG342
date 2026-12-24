# QuoteMate

## สัตว์เลี้ยง 3D ตามบัญชี

ไปที่ **ตั้งค่า > สัตว์เลี้ยง** เพื่ออัปโหลดไฟล์ `.glb` ไม่เกิน **20 MiB (20 × 1024 × 1024 ไบต์)** ซึ่งต้องรวม texture และข้อมูลทั้งหมดในไฟล์เดียว แอปเก็บไฟล์ใน **Supabase Storage** แบบส่วนตัว และเก็บตัวที่เลือกใน Firestore `pets/{uid}` เครื่องอื่นที่เข้าสู่ระบบด้วยบัญชี Firebase เดียวกันจะโหลดตัวที่เลือกให้อัตโนมัติ เครดิตใน metadata ของ Sketchfab จะถูกนำมาแสดงด้วย หากเลือกสัตว์เลี้ยงเริ่มต้น แอปจะคืนเป็น Bird Orange

ในช่อง **แอนิเมชัน** เลือกท่าของโมเดลที่อัปโหลดได้ แอปอ่านรายการท่าจากไฟล์ รวมถึงไฟล์ที่เคยอัปโหลดแล้ว และบันทึกชื่อท่าที่เลือกตามบัญชีโดยไม่อัปโหลดไฟล์ใหม่ หากโมเดลมีท่าเดียวหรือไม่มีท่า ช่องนี้จะปิดใช้งาน

เมื่อเลือกท่า แอปจะรีเฟรชตัวแสดงจากโมเดลที่โหลดไว้ทันทีโดยไม่รอคลาวด์ และบันทึกตามบัญชีเบื้องหลัง หากบันทึกไม่สำเร็จจะคืนท่าเดิมโดยไม่ทับโมเดลใหม่ที่อาจถูกเลือกจากอีกเครื่อง

### เปิดใช้งานคลาวด์ก่อนอัปโหลดจริง

ไม่ใช้ Firebase Storage, Cloud Functions หรือ Blaze โดยใช้ Supabase แผน Free ภายในโควตาของบริการ

1. ใน Supabase Dashboard เปิด **Authentication > Third-party Auth > Firebase** และใส่ Firebase Project ID `quotemate-7efa1`
2. เปิด **SQL Editor** แล้วรัน [supabase/pet-storage.sql](supabase/pet-storage.sql) สคริปต์จะสร้าง private bucket `pet-models` จำกัดขนาด 20 MiB และ MIME `model/gltf-binary` พร้อม owner policies
3. ใส่ Project URL และ **Publishable key หรือ legacy anon key** ใน `.env.local` ตาม `.env.example` ห้ามใช้ secret/service_role key หรือรหัสผ่านฐานข้อมูลในตัวแปร `VITE_*` แล้วเริ่ม dev server ใหม่
4. นำ `firestore.rules` ขึ้น Firebase ด้วย Firebase CLI หลังล็อกอิน (ไม่ต้อง deploy Storage):

   ```powershell
   firebase deploy --only firestore:rules
   ```

5. Build และ deploy เว็บตามขั้นตอนเดิม ต้องมีตัวแปร `VITE_SUPABASE_URL` และ `VITE_SUPABASE_PUBLISHABLE_KEY` ตอน build หากใช้ CI ให้ตั้งตัวแปรที่นั่นด้วย จากนั้นทดสอบอัปโหลดจากเครื่องแรกและเข้าสู่ระบบบัญชีเดียวกันจากเครื่องที่สอง

ไฟล์และข้อมูลสัตว์เลี้ยงอ่าน/เขียนได้เฉพาะเจ้าของบัญชี แอปส่ง Firebase ID token ให้ Supabase ตรวจสอบ และเก็บเพียง path ของไฟล์ในเอกสารส่วนตัว ตัวแสดงโหลดไฟล์ผ่าน SDK แล้วสร้าง blob URL ในเครื่องชั่วคราว จึงไม่มี public URL หรือ signed URL ที่หมดอายุระหว่างใช้งาน

Firebase ID token ปกติไม่มี role claim และใช้ database role `anon` นโยบายที่เตรียมไว้จึงรองรับทั้ง `anon` และ `authenticated` แต่บังคับตรวจ issuer, audience และ UID ของ token ที่ Supabase ตรวจลายเซ็นแล้ว เทียบกับ path ของเจ้าของเสมอ API key เพียงอย่างเดียวจึงเข้าไฟล์ไม่ได้ ไม่ต้องใช้ Admin SDK หรือ Functions เพิ่ม custom claim ต้องเปิด Third-party Auth ตามข้อ 1 ก่อน

Supabase Free มีพื้นที่ไฟล์และโควตารับส่งข้อมูลจำกัด และอาจพักโปรเจกต์เมื่อไม่มีการใช้งาน ให้ตรวจ usage และข้อกำหนดใน Dashboard ก่อนใช้งานจริง

### ตั้งค่าผ่าน Supabase CLI v3

ใช้ session ที่ล็อกอินด้วย `npx supabase@3.4.0 login` แล้วตรวจความต่างก่อนนำ config ที่ระบุเฉพาะ Firebase integration ขึ้นโปรเจกต์:

```powershell
npx supabase@3.4.0 config diff --remote=cnmfmxteuorzyfxogira
npx supabase@3.4.0 config push --remote=cnmfmxteuorzyfxogira --yes
npx supabase@3.4.0 db query --remote=cnmfmxteuorzyfxogira --file supabase/pet-storage.sql --yes
npx supabase@3.4.0 db query --remote=cnmfmxteuorzyfxogira --file supabase/check-pet-storage.sql --yes
```

ใช้ SQL โดยตรงเพราะโปรเจกต์มี migration history เดิมที่ไม่ได้อยู่ใน repository นี้ ไม่แก้หรือ reset ประวัติเดิม การตรวจด้านบนยืนยัน bucket และเงื่อนไขเจ้าของใน SQL แต่ยังต้องทดสอบผ่าน Firebase ID token จริงและข้ามเครื่อง

เมื่อเปลี่ยนโมเดล แอปจะอัปโหลดไฟล์ใหม่และบันทึกสำเร็จก่อนลบไฟล์เก่า หากขั้นตอนลบล้มเหลว จะแสดงข้อความแจ้งและอาจมีไฟล์ที่ไม่ได้ใช้งานค้างใน Storage การซ่อน/แสดงยังเป็นค่าของแต่ละอุปกรณ์

ข้อจำกัด: ขนาดไฟล์ไม่ได้รับประกันความลื่นบนมือถือ และโมเดลที่ไม่มีแอนิเมชันจะแสดงนิ่ง ต้องรักษาเครดิตและสิทธิ์ใช้งานของโมเดลที่อัปโหลด Standard upload แสดง progress แบบไม่ระบุเปอร์เซ็นต์จนส่งไฟล์เสร็จ จากนั้นแสดงสถานะกำลังบันทึก การตั้งค่า Supabase และ deploy กฎเป็นขั้นตอนแยกจากการแก้โค้ดนี้

การตรวจสอบปัจจุบัน: ชุดทดสอบใช้ Firebase/Supabase mocks ยังต้องตรวจ RLS และอัปโหลด/ซิงก์จริงหลังเปิด Third-party Auth รัน SQL และ deploy Firestore rules โดยทดสอบทั้งบัญชีเจ้าของ บัญชีอื่น และคำขอที่ไม่มี Firebase ID token

QuoteMate คือเว็บโซเชียลขนาดเล็กสำหรับแบ่งปันคำพูดและประโยคสั้นกับเพื่อน พัฒนาด้วย React, Vite, React Router, Tailwind CSS และ Firebase รองรับมือถือ เดสก์ท็อป และติดตั้งเป็น PWA ได้

## บริการ Firebase ที่ใช้

- Firebase Authentication: สมัครและเข้าสู่ระบบด้วย Username/Password
- Cloud Firestore: โปรไฟล์ รูปโปรไฟล์ โพสต์ Like Comment เพื่อน และการแจ้งเตือน
- Firebase Analytics: สถิติการใช้งานเว็บ

บัญชีใช้ Username เป็นหน้าจอหลัก และแปลงเป็นอีเมลภายในรูปแบบ `username@quotemate.app` ระบบเริ่มฐานข้อมูล Firebase ใหม่โดยไม่ย้ายข้อมูลจาก backend เดิม

## เริ่มต้นใช้งาน

ต้องใช้ Node.js 20.19+ หรือ 22.12+

1. ติดตั้ง dependencies

   ```bash
   npm install
   ```

2. เปิด [Firebase Console](https://console.firebase.google.com/) และเลือกโปรเจกต์ `quotemate-7efa1`

3. ไปที่ **Authentication > Sign-in method** แล้วเปิด **Email/Password** และเพิ่ม `azazxxc147896325-beep.github.io` ใน **Authentication > Settings > Authorized domains** สำหรับ GitHub Pages

4. ไปที่ **Firestore Database** แล้วสร้างฐานข้อมูล

5. Deploy Security Rules และ Indexes จากโฟลเดอร์โปรเจกต์

   ```bash
   npx firebase-tools login
   firebase deploy --only firestore
   ```

6. เปิด development server

   ```bash
   npm run dev
   ```

7. ตรวจและ build production

   ```bash
   npm run lint
   npm run test:run
   npm run build
   npm run preview
   ```

Firebase Web configuration อยู่ที่ `src/lib/firebase.js` และสิทธิ์ฐานข้อมูลอยู่ที่ `firestore.rules` รูปโปรไฟล์ถูกย่อเป็น WebP ขนาดไม่เกิน 512×512 พิกเซลก่อนบันทึก จึงไม่ต้องเปิด Cloud Storage หรือแผน Blaze

## โครงสร้างข้อมูล Firestore

- `usernames`: จอง Username ไม่ให้ซ้ำ
- `profiles`: โปรไฟล์ผู้ใช้ โดย Document ID ตรงกับ Firebase UID
- `posts`: โพสต์และจำนวน Like/Comment
- `comments`: ความคิดเห็น
- `likes`: รายการกดถูกใจ
- `friend_requests`: คำขอเป็นเพื่อน
- `friendships`: ความสัมพันธ์เพื่อนแบบสองทิศทาง
- `notifications`: การแจ้งเตือน

## เช็กลิสต์ทดสอบ

- สมัครสมาชิกอย่างน้อย 2 บัญชีและตรวจ Username ซ้ำ
- เข้าสู่ระบบ ออกจากระบบ และ refresh หน้า
- สร้าง แก้ไข ลบ Like และ Comment
- ส่ง ยกเลิก และตอบรับคำขอเป็นเพื่อน
- ตรวจ Friends Feed และการแจ้งเตือนแบบ Realtime
- แก้โปรไฟล์และอัปโหลด JPEG/PNG/WebP ไม่เกิน 2 MB
- ตรวจ responsive ที่ 375px, 768px และ 1440px

## ผู้พัฒนา

กิตตินันท์ บุญคุ้ม · รหัสนักศึกษา 66112126

IG342 การพัฒนาแอปพลิเคชันบนอุปกรณ์เคลื่อนที่ 1
