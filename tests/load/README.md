# Load test Delivery

Script k6 đo các API điều phối của Delivery service qua Gateway.

## Chạy

1. Unpause Docker Desktop và bật hạ tầng: `docker compose up -d`.
2. Chạy Delivery API (hoặc dùng container `delivery-service`) + Gateway.
3. Cài k6 (https://k6.io/docs/get-started/installation/), rồi:

```powershell
k6 run -e BASE_URL=http://localhost:5056/api -e ADMIN_EMAIL=admin@gmail.com -e ADMIN_PASSWORD=Admin@123 tests/load/delivery-api.js
```

Tài khoản dùng để login phải là Admin (script gọi `/deliveries` và `/deliveries/couriers`).

## Script đo gì

`delivery-api.js` bắn 50 HTTP request/phút (25 vòng × 2 request) vào:
- `GET /deliveries?page=1&pageSize=20` (danh sách vận đơn)
- `GET /deliveries/couriers` (danh sách tài xế)

Threshold: lỗi < 1%, p95 mỗi endpoint < 500 ms.

## Đo đúng tải "50 đơn/phút"

Để đo cả luồng tạo đơn (không chỉ đọc), dùng producer console app
`tests/load/SmartShop.LoadProducer` bơm `OrderReadyForDeliveryIntegrationEvent` vào Kafka
`smartshop.order.ready-for-delivery` theo rate cấu hình.

### Bơm đơn bằng producer

Cần Kafka + Delivery API đang chạy (Delivery subscribe topic trên), rồi:

```powershell
dotnet run --project tests/load/SmartShop.LoadProducer -- --rate 50 --duration 120
```

Tham số:

- `--rate` - số event/phút (mặc định 50).
- `--duration` - thời gian bơm, giây (mặc định 60).
- `--bootstrap` - Kafka bootstrap servers (mặc định `localhost:9092`).
- `--topic` - topic đích (mặc định `smartshop.order.ready-for-delivery`).
- `--help` - in hướng dẫn.

Mỗi event tạo tối đa một shipment trong Delivery. Sau khi bơm:

- Theo dõi `GET http://localhost:5292/metrics`:
  - `delivery_order_ready_events_processed_total`
  - `delivery_order_ready_duration_seconds` (histogram: `_bucket`, `_sum`, `_count` → tính p95)
  - `delivery_status_update_requests_total`
  - `delivery_status_updates_by_status_total{status="..."}`
  - `delivery_cod_remittance_changes_total`
- Đối chiếu số shipment trong DB với số event đã bơm.
- Chạy song song `k6 run ... delivery-api.js` để đo tải đọc trong lúc đang ghi.

### Kết quả đo mẫu (50 đơn/phút, 120 giây)

Bơm 100 event, Delivery xử lý đủ 100 shipment. Độ trễ xử lý 1 event:
p50 ≈ 25 ms, p95 ≈ 100 ms, p99 ≈ 500 ms, trung bình ≈ 28 ms (máy dev, Postgres local).
