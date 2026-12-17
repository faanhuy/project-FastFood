import http from 'k6/http';
import { check } from 'k6';

// Load test các API Delivery qua Gateway.
// Chạy: k6 run -e BASE_URL=http://localhost:5056/api -e ADMIN_EMAIL=admin@gmail.com -e ADMIN_PASSWORD=Admin@123 tests/load/delivery-api.js
//
// Lưu ý: đây là tải ĐỌC điều phối (2 request/vòng, 25 vòng/phút = 50 request/phút).
// Muốn đo đúng "50 đơn/phút" cần bơm OrderReadyForDelivery vào Kafka; xem tests/load/README.md.

export const options = {
  scenarios: {
    delivery_read: {
      executor: 'constant-arrival-rate',
      rate: 25,            // 25 vòng/phút × 2 request = 50 request/phút
      timeUnit: '1m',
      duration: '3m',
      preAllocatedVUs: 5,
      maxVUs: 10,
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:shipments}': ['p(95)<500'],
    'http_req_duration{endpoint:couriers}': ['p(95)<500'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5056/api';
const EMAIL = __ENV.ADMIN_EMAIL || 'admin@gmail.com';
const PASSWORD = __ENV.ADMIN_PASSWORD || 'Admin@123';

export function setup() {
  const res = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ email: EMAIL, password: PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  check(res, { 'login ok': (r) => r.status === 200 });
  return { token: res.json('data.token') };
}

export default function (data) {
  const headers = { Authorization: `Bearer ${data.token}` };

  const shipments = http.get(`${BASE_URL}/deliveries?page=1&pageSize=20`, {
    headers,
    tags: { endpoint: 'shipments' },
  });
  check(shipments, { 'shipments 200': (r) => r.status === 200 });

  const couriers = http.get(`${BASE_URL}/deliveries/couriers`, {
    headers,
    tags: { endpoint: 'couriers' },
  });
  check(couriers, { 'couriers 200': (r) => r.status === 200 });
}
