export interface AuthResponse {
  token: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
}

/** Kết quả đăng ký: tài khoản được tạo nhưng cần xác minh email trước khi đăng nhập. */
export interface RegisterPendingResponse {
  email: string;
  requiresEmailVerification: true;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
  errors: string[];
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface VerifyEmailRequest {
  email: string;
  code: string;
}
