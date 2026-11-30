# DOM STROY — Do‘kon ichidagi QR buyurtma tizimi

Ushbu loyiha qurilish mollari do‘konida bo‘limlardagi QR kodlar orqali tezkor buyurtma berish va omborchi/sotuvchi panelida real vaqtda qabul qilish uchun yaratilgan.

## Bo‘limlar va QR mantiq
- **QR 01 (`index.html?bolim=01`)** — faqat **01. Kraska va Shpaklyovka** katalogi ochiladi (`Kraska`, `Shpaklyovka` filtrlari bilan).
- **QR 02 (`index.html?bolim=02`)** — faqat **02. Emulsiya** katalogi ochiladi.
- **Sotuvchi / Ombor paneli (`admin.html`)**:
  - **Buyurtmalar**: Mijoz tasdiqlagan buyurtmalar real vaqtda keladi (`Qabul qilindi` → `Buyurtmani tayyorlash` → mahsulotlarni chek-listda belgilash → `Buyurtma tayyor` → `Kassadan topshirildi`).
  - **Mahsulotlar**: Admin yangi mahsulot nomi, narxi, bo‘limi, holati va suratini (telefon/kompyuterdan tanlab avtomatik siqish bilan) oson kiritadi va tahrirlaydi.
  - **Kategoriyalar va QR**: Har bir bo‘lim uchun tayyor skanerlanadigan QR kodlarni PNG formatda yuklab olish va chop etish.

---

## GitHub orqali real ishga tushirish (GitHub Pages + Barcha telefonlarda ishlash)

### 1. GitHub’ga yuklash va GitHub Pages yoqish
1. GitHub’da yangi repository oching (masalan `dom-stroy-qr`).
2. Loyihani yuklang:
   ```bash
   git init
   git add .
   git commit -m "Initial DOM STROY QR ordering app"
   git branch -M main
   git remote add origin https://github.com/SIZNING_USERNAME/dom-stroy-qr.git
   git push -u origin main
   ```
3. GitHub’da **Settings → Pages → Build and deployment**:
   - Source: **Deploy from a branch**
   - Branch: `main` / `/ (root)` → **Save**.
4. Sayt `https://SIZNING_USERNAME.github.io/dom-stroy-qr/` manzilida ochiladi.

### 2. Barcha telefonlar va omborchi kompyuteri o‘rtasida real-vaqt sinxronizatsiya (Firebase)
GitHub Pages faqat statik fayl bergani uchun, mijoz telefoni va omborchi kompyuteri bitta bazadan foydalanishi uchun bepul **Firebase Realtime Database** ulang:
1. [Firebase Console](https://console.firebase.google.com/) da yangi loyiha yarating.
2. **Build → Realtime Database → Create Database** (Test mode yoki read/write ruxsat bilan).
3. Berilgan URL manzilni nusxalang (masalan `https://dom-stroy-xxxx-default-rtdb.firebaseio.com`).
4. `js/config.js` faylidagi `firebaseDbUrl` ga yozib GitHub’ga `git push` qiling **yoki** `admin.html` → **Do‘kon sozlamalari** bo‘limiga kiriting.
5. `admin.html` → **Kategoriyalar va QR** bo‘limidan **QR 01** va **QR 02** ni PNG qilib yuklab oling yoki chop eting.

---

## Muqobil usul: Do‘kon Wi-Fi yoki Render/Railway serverda ishlatish
Agar Firebase ulamasdan to‘g‘ridan-to‘g‘ri Node.js serverda ishlatmoqchi bo‘lsangiz:
```bash
npm start
```
Server `http://localhost:3000` va do‘kon lokal Wi-Fi tarmog‘i (`http://<KOMPYUTER-IP>:3000`) da ishga tushadi; ma’lumotlar `data/db.json` faylida saqlanadi.
