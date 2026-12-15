// Nhãn vai trò người dùng — 1 nguồn duy nhất map role -> i18n key, để thêm role mới (vd Courier)
// không phải sửa từng component và không có chỗ nào quên nên hiển thị nhầm role thành "Khách hàng".
// Khu vực admin dùng namespace "admin"; trang profile của khách dùng namespace "common".

export const ADMIN_ROLE_LABEL_KEYS: Record<string, string> = {
  Admin: 'adminRole',
  Customer: 'customerRole',
  Courier: 'courierRole',
};

export const COMMON_ROLE_LABEL_KEYS: Record<string, string> = {
  Admin: 'common:roleAdmin',
  Customer: 'common:roleCustomer',
  Courier: 'common:roleCourier',
};
