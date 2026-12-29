/**
 * API base URL dùng chung cho mọi lời gọi từ frontend.
 *
 * - Deploy Vercel Free (phương án A3): KHÔNG cần set VITE_API_URL — bản PROD
 *   mặc định '/api' (cùng origin, vercel.json rewrite sang cloudflared tunnel).
 *   Nhờ cùng origin mà refresh cookie là first-party, không bị chặn cookie bên thứ 3.
 * - Dev local / Docker: set VITE_API_URL; khi không set thì dùng localhost:7046/api.
 */
export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.trim() ||
  (import.meta.env.PROD ? '/api' : 'https://localhost:7046/api');
