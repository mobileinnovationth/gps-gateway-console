# ภาพรวมโปรเจกต์: GPS Gateway Console

GPS Gateway Console คือเว็บสำหรับดูแลและจัดการระบบ GPS Gateway ซึ่งรับข้อมูล GPS จากผู้ให้บริการ
(FE Lite / FE Pro) แล้วส่งต่อไปยังปลายทางภายนอก เช่น กรมการขนส่งทางบก (DLT) เจ้าหน้าที่ใช้เว็บนี้เพื่อ

- ดูว่าข้อมูลเข้ามาและส่งถึงแต่ละปลายทางปกติหรือไม่
- ค้นย้อนหลังว่ากล่องหนึ่งส่งอะไรไป เมื่อไร และปลายทางตอบว่าอะไร
- จัดการกล่อง GPS และเลือกปลายทางที่แต่ละกล่องต้องส่งข้อมูลไป
- จัดการผู้ใช้ บทบาท และสิทธิ์
- ตรวจสถานะแอปและ log ของ gateway รวมถึงแก้ไข config

Repository นี้มีเฉพาะส่วนหน้าเว็บ (front end) ข้อมูลทั้งหมดมาจาก REST API ที่แยกออกไป ภายใต้ `/api/v1`

## ระบบเชื่อมต่อกันอย่างไร

```mermaid
flowchart LR
    P[ผู้ให้บริการ GPS<br/>FE Lite / FE Pro] --> G[GPS Gateway]
    G --> D[ปลายทาง<br/>DLT และอื่น ๆ]
    G --- A[REST API<br/>/api/v1]
    W[Web server<br/>ให้บริการไฟล์ dist/] -->|proxy /api/| A
    B[เบราว์เซอร์<br/>เว็บนี้] --> W
```

เบราว์เซอร์ไม่เรียก API โดยตรง เพราะ API ไม่เปิด CORS ตอนพัฒนา Vite dev server จะเป็นตัว proxy `/api/`
ส่วนบน production web server จะทำหน้าที่นี้

## เทคโนโลยีที่ใช้

| ส่วน | สิ่งที่ใช้ |
| --- | --- |
| Framework | Vue 3, TypeScript, Vite |
| UI | Vuetify 3 (ธีมสว่าง / มืด), Material Design Icons |
| State และ routing | Pinia, Vue Router |
| ภาษา | ไทยและอังกฤษ (vue-i18n) |
| อื่น ๆ | dayjs (วันที่), driver.js (ทัวร์แนะนำการใช้งาน), write-excel-file (ส่งออก Excel) |

## เริ่มต้นใช้งาน

ต้องใช้ Node.js 20.19 ขึ้นไป (สาย 20) หรือ 22.12 ขึ้นไป

```bash
npm install
npm run dev:mock   # ใช้ข้อมูลจำลอง ไม่ต้องมี backend
npm run dev        # ใช้ API จริง ผ่าน proxy ที่ตั้งไว้ใน .env.development
```

ทั้งสองคำสั่งเปิดที่ http://localhost:3000

> **`npm run dev` ใช้ API ของ production** ตอนนี้ `VITE_API_PROXY_TARGET` ใน `.env.development`
> ชี้ไปที่ production ทุกอย่างที่กดบันทึกจึงเปลี่ยนข้อมูลจริง ถ้าต้องการทดลอง ให้ใช้ `npm run dev:mock`
> หรือเปลี่ยนตัวแปรนี้ให้ชี้ไป API ตัวอื่นก่อน

| คำสั่ง | ใช้ทำอะไร |
| --- | --- |
| `npm run type-check` | ตรวจ type อย่างเดียว |
| `npm run build` | ตรวจ type แล้ว build ลง `dist/` |
| `npm run preview` | เปิดดู `dist/` ที่ build แล้วบนเครื่อง |
| `npm run build-file` | บีบอัด `dist/` ที่มีอยู่เป็นไฟล์ `.tar.gz` พร้อมเลขเวอร์ชัน |
| `npm run deploy` | ใช้บนเซิร์ฟเวอร์: pull, ติดตั้ง package และ build |

โปรเจกต์นี้ยังไม่มี automated test หรือ linter มีเพียง `type-check` ที่ตรวจโค้ดให้อัตโนมัติ

## หน้าต่าง ๆ

| เมนู | หน้า | ใช้ทำอะไร |
| --- | --- | --- |
| หน้าแรก | Dashboard | สถานะปัจจุบันของข้อมูลขาเข้า ปลายทาง และแอป โดยแสดงส่วนที่มีปัญหาก่อน |
| Monitoring | Device last status | สถานะล่าสุดของทุกกล่อง |
| | Proxy last status | การส่งล่าสุดของแต่ละกล่องไปยังปลายทางที่เลือก |
| | Proxy history | ทุกจุดที่กล่องหนึ่งส่งไปปลายทาง (เก็บ 7 วัน) |
| | DLT history | ข้อมูลของกล่องหนึ่งที่ส่งให้ DLT (เก็บ 6 เดือน) |
| | GPS data history | ข้อมูลดิบจากผู้ให้บริการของกล่องหนึ่ง (เก็บ 6 เดือน) |
| | Device Data Transmission | เช็คทุกปลายทางพร้อมกัน ได้ครั้งละไม่เกิน 10 กล่อง |
| Device Management | Master | เพิ่ม แก้ไข ลบ และกู้คืนกล่อง |
| | Provider | กล่องที่มีอยู่ในระบบของผู้ให้บริการ |
| | Provider (Wialon Lite) | **ยังเป็นหน้าเปล่า** จะทำในเฟสถัดไป |
| Proxy | Assign Destination | กำหนดปลายทางที่จะส่งข้อมูลของแต่ละกล่อง |
| | DeviceRegistration | กล่องที่ลงทะเบียนอยู่กับแต่ละปลายทางตอนนี้ |
| | DeviceRegistration Log | ทุกครั้งที่เรียกลงทะเบียนกับปลายทาง พร้อมผลลัพธ์ |
| | Proxy Support | GPS รุ่นที่แต่ละปลายทางรองรับ |
| User Management | Register | สร้างผู้ใช้ |
| | Change User Password | รีเซ็ตรหัสผ่าน เปลี่ยนบทบาท เปิด / ปิดผู้ใช้ |
| | Roles & Permissions | กำหนดว่าแต่ละบทบาททำอะไรได้บ้างในแต่ละเมนู |
| System Monitor | Proxy System | การสร้างข้อมูลและการส่ง แยกตามปลายทาง |
| | GPS Gateway System | **ยังเป็นหน้าเปล่า** ยังไม่ได้ต่อกับข้อมูลจริง |
| | App Status | สถานะและการทำงานรอบล่าสุดของแต่ละแอป |
| | Transaction Log | ทุกครั้งที่ระบบเรียกไปหาปลายทาง (เก็บ 30 วัน) |
| | Audit Log | ใครเปลี่ยนอะไร และเมื่อไร |
| System Configuration | App, Category, Destination, DestinationSchedule | ดูและแก้ไขรายการที่มีอยู่ ส่วนการเพิ่มหรือลบรายการต้องทำในฐานข้อมูล |
| บัญชี | เปลี่ยนรหัสผ่าน | เปลี่ยนรหัสผ่านของตัวเอง |

`/health-api` เป็นหน้าที่เปิดได้โดยไม่ต้องเข้าสู่ระบบและไม่อยู่ในเมนู ใช้ดูว่าเชื่อมต่อ API ได้หรือไม่
และเว็บที่ deploy อยู่เป็นเวอร์ชันใด

## แนวคิดสำคัญ

### เมนูและสิทธิ์มาจาก API

`GET /menus` เป็นตัวกำหนดว่าผู้ใช้เห็นหน้าใดบ้าง จัดกลุ่มและเรียงลำดับอย่างไร และทำอะไรได้ในแต่ละหน้า
แอปจะจับคู่ `menu_code` กับหน้าใน [src/config/menu.ts](src/config/menu.ts)

- เมนูที่แอปยังไม่มีหน้ารองรับ จะเปิดหน้าแจ้งว่ายังไม่พร้อมใช้งาน
- ถ้า `GET /menus` ล้มเหลว ผู้ใช้จะเข้าหน้าในเมนูไม่ได้เลย
- แต่ละหน้าตรวจสิทธิ์ด้วย `can('update')` จาก [usePermission.ts](src/composables/usePermission.ts)
  รหัสสิทธิ์มี `VIEW`, `CREATE`, `UPDATE`, `DELETE` และ `EXPORT`
- บทบาทมี `SUPER_ADMIN`, `ADMIN`, `OPERATOR` และ `VIEWER`

### การเข้าสู่ระบบ

เมื่อเข้าสู่ระบบจะได้ access token และ refresh token ซึ่งเก็บไว้ใน `localStorage` ทั้งคู่ ถ้า API ตอบ 401
แอปจะขอ token ใหม่และลองอีกหนึ่งครั้ง ถ้ายังไม่ได้จะกลับไปหน้าเข้าสู่ระบบ และถ้า API ตอบ
`PASSWORD_CHANGE_REQUIRED` (เช่น เข้าใช้ครั้งแรก) ผู้ใช้จะเปิดได้เฉพาะหน้าเปลี่ยนรหัสผ่าน

### แท็บและการรีเฟรชอัตโนมัติ

แต่ละหน้าที่เปิดจะเป็นแท็บและจำสถานะเดิมไว้ การรีเฟรชอัตโนมัติจะหยุดชั่วคราวเมื่อหน้านั้นไม่ได้เปิดดูอยู่
หรือผู้ใช้ไม่ได้ขยับอะไรนาน 5 นาที

### โหมดข้อมูลจำลอง (mock)

เมื่อ `VITE_MOCK=true` โค้ดใน [src/mock/](src/mock/) จะตอบแทน API ทั้งหมด และมีป้าย "MOCK DATA" แสดงบนหน้าจอ
สิ่งที่ใช้ได้ในโหมดนี้ไม่ได้ยืนยันว่า API จริงรองรับแล้ว

## โครงสร้างโค้ด

| Path | มีอะไรอยู่ |
| --- | --- |
| [src/api/](src/api/) | HTTP client (`http.ts`), endpoint และ type |
| [src/mock/](src/mock/) | API จำลอง |
| [src/config/](src/config/) | รายการหน้า บทบาท และขั้นตอนของทัวร์แนะนำ |
| [src/router/](src/router/) | Route ที่สร้างจากรายการหน้า และการตรวจสิทธิ์ก่อนเข้า |
| [src/stores/](src/stores/) | ผู้ใช้ที่เข้าสู่ระบบ เมนู และแท็บที่เปิดอยู่ |
| [src/composables/](src/composables/) | Logic ที่ใช้ร่วมกัน: สิทธิ์ การโหลด รีเฟรชอัตโนมัติ ทัวร์แนะนำ |
| [src/components/](src/components/) | Component ที่ใช้ร่วมกัน ชิ้นส่วน UI พื้นฐานอยู่ใน `ui/` |
| [src/views/](src/views/) | หน้าต่าง ๆ แยกโฟลเดอร์ตามเมนู |
| [src/i18n/](src/i18n/) | ข้อความภาษาไทยและอังกฤษ |
| [src/styles/](src/styles/) | Design token และ style ส่วนกลาง |

### การเพิ่มหน้าใหม่

1. สร้าง view ใน `src/views/<menu>/`
2. เพิ่มหน้าใน `pages` ของ `src/config/menu.ts` โดยให้ `code` ตรงกับ `menu_code` ของ API
3. เพิ่มข้อความทั้งใน `src/i18n/en.ts` และ `src/i18n/th.ts` รวมถึงชื่อหน้า `menu.<name>`
4. เพิ่ม endpoint ใน `src/api/` และคำตอบจำลองใน `src/mock/`
5. ถ้าต้องการทัวร์แนะนำ ให้เพิ่มใน `src/config/tours.ts` และข้อความในไฟล์ `tour.*.ts`
6. ตรวจว่า API ส่งเมนูนี้มาให้บทบาทที่ต้องใช้แล้ว

## เวอร์ชันและการ deploy

Git pre-commit hook จะเพิ่มเลข patch version ทุกครั้งที่ commit ถ้าต้องการข้ามให้ตั้ง `SKIP_VERSION_BUMP=1`
hook นี้เปิดใช้เองเมื่อรัน `npm install`

Production จะ build บนเซิร์ฟเวอร์โดยตรงและไม่มีชุดสำรองให้ย้อนกลับ ดูขั้นตอน การตั้งค่า web server
และวิธีตรวจสอบได้ที่ [DEPLOYMENT.md](DEPLOYMENT.md)

## สิ่งที่ยังขาดหรือควรรู้

- **Provider (Wialon Lite)** และ **GPS Gateway System** ยังไม่ได้ต่อกับ API
- **จำนวนปลายทางในหน้า Master** ยังไม่มี endpoint ใน backend มีเฉพาะในโหมด mock การลบกล่องต้องใช้ข้อมูลนี้
  จึงลบไม่ได้เมื่อโหลดจำนวนปลายทางไม่สำเร็จ
- web server ของ production เรียก API ผ่าน HTTP ธรรมดา ข้อมูลเข้าสู่ระบบและ token ในช่วงนี้จึงไม่ได้เข้ารหัส
  (ดู [DEPLOYMENT.md](DEPLOYMENT.md))
