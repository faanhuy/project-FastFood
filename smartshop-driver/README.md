# SmartShop Driver

Web app (PWA) cho tài xế giao hàng của SmartShop. Nằm trong cùng repo với backend nhưng là
project frontend độc lập, deploy riêng (decision D-4).

## Stack

Vite + React 19 + TypeScript + Tailwind CSS v4 + Zustand + react-i18next.

## Chạy local

```bash
cd smartshop-driver
npm install
npm run dev
```

Mặc định app chạy ở `http://localhost:5174`. API base mặc định là `http://localhost:8080/api`;
override bằng `VITE_API_URL` trong `.env.local`. Giá trị đang dùng: `http://localhost:8000/api`
(gateway của `docker compose`).

## Chạy bằng Docker

Image build tĩnh rồi serve bằng nginx (không có hot reload — dùng khi muốn chạy bản thật
hoặc chạy toàn hệ thống mà không mở IDE):

```bash
# từ thư mục gốc repo
docker compose up -d --build driver   # http://localhost:5174
```

`VITE_API_URL` được nhúng vào bundle **lúc build**, nên khi đổi URL API phải build lại:
`docker compose build driver`. Port host 5174 trùng với port dev của Vite, nên phải tắt
`npm run dev` trước khi chạy container.

## Khởi động toàn hệ thống không cần IDE

```powershell
.\start-all.ps1                  # backend + DB + FE + driver, tất cả trong Docker
.\start-all.ps1 -DriverMode dev  # driver chạy Vite (hot reload) thay vì container
.\start-all.ps1 -NoPhone         # bỏ qua adb reverse
```

## Test trên điện thoại qua cáp USB (không cần Wi-Fi)

```bash
adb reverse tcp:5174 tcp:5174   # app
adb reverse tcp:8000 tcp:8000   # API gateway
```

Mở `http://localhost:5174` trên điện thoại. Mapping mất khi rút cáp → chạy lại.
Debug JS: `chrome://inspect` trên Chrome máy tính.

## Build

```bash
npm run build     # tsc -b && vite build
npm run lint
```

## Phạm vi hiện tại (SHIP-11)

- Scaffold, layout mobile-first, bottom navigation.
- `/login` gọi API Core, chỉ cho user có role `Courier` vào app.
- Guard tuyến `/`, `/cod`, `/profile`.
- Danh sách đơn, chi tiết đơn, đổi trạng thái, COD, PWA/offline là các task SHIP-12..SHIP-15.
