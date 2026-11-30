# DOM STROY — GitHub Pages + Firebase

## Firebase sozlash (bir marta)

1. Firebase Console → Realtime Database → **Rules**.
2. Quyidagi repository ichidagi `firebase-rtdb-rules.json` fayl tarkibini Rules editor'iga to‘liq ko‘chiring.
3. **Publish** bosing.
4. Authentication → Users ichida admin foydalanuvchisi bo‘lishi kerak. `js/config.js` dagi `adminUid` shu foydalanuvchining UID raqamiga mos bo‘lishi shart.
5. Authentication → Sign-in method → Email/Password yoqilgan bo‘lishi kerak.

## GitHub'ga yangilangan fayllarni yuklash

Quyidagi fayl/papkalarni repository'dagi mos joyiga almashtiring:
- `js/config.js`
- `js/sync.js`
- `js/admin.js`
- `firebase-rtdb-rules.json`

Yoki ZIP ichidagi hamma faylni GitHub repository'ga upload qilib eski fayllarni almashtiring. `.git` papkasini yuklamang.

GitHub Pages deploy tugagach:
- Mijoz sayti: `https://champdata25-create.github.io/DomStroy-QR/`
- Admin panel: `https://champdata25-create.github.io/DomStroy-QR/admin.html`

## Ishlash tartibi

- Mijozlar `catalog` tugunidan mahsulot/kategoriyalarni o‘qiydi.
- Mijoz buyurtmani `orders` tuguniga yangi yozuv sifatida yuboradi. Ular mavjud buyurtmalarni o‘qiy olmaydi.
- Admin Email/Password orqali kiradi. Kod admin UID'ni tekshiradi.
- Admin katalog va buyurtmalarni boshqaradi.
- Mijoz buyurtma holatini faqat `publicOrderStatus/{orderId}` orqali ko‘radi; bu tugunda shaxsiy telefon yoki ism saqlanmaydi.

## Eslatmalar

- `js/config.js` ichidagi Firebase Web API key brauzerda ko‘rinadigan public client key hisoblanadi. Xavfsizlik Firebase Realtime Database Rules va Authentication orqali ta'minlanadi.
- Admin parolini GitHub'ga, kodga yoki chatga yozmang.
- Hozirgi loyiha yangi `catalog`, `orders`, `publicOrderStatus` tugunlaridan foydalanadi. Eski `/domstroy` tugunidagi ma'lumotlar avtomatik ko‘chirilmaydi.
- Dastlab admin panelga kirish kerak: u bo‘sh `catalog` tuguniga dastlabki seed mahsulotlar va kategoriyalarni joylaydi.
- Mijoz buyurtma bera olishi uchun katalogda mahsulotlar mavjud bo‘lishi kerak.
