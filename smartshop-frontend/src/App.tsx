import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import router from './router';
import GlobalSignalR from './components/GlobalSignalR';
import ChatWidget from './components/ChatWidget';
import { InstallPrompt } from './components/InstallPrompt';
import { useAuthStore } from './store/authStore';
import { getAccessTokenExpMs, refreshAccessToken } from './services/api';

export default function App() {
  // On app load authStore is rehydrated from localStorage, so the UI shows "logged in"
  // while the access token (60 min) is usually already expired. Proactively refresh so a
  // still-valid session continues silently; if the refresh token is also expired, log out
  // instead of showing a fake logged-in state that breaks on the first request.
  useEffect(() => {
    const { isAuthenticated, accessToken, refreshToken, logout } = useAuthStore.getState();
    if (!isAuthenticated) return;

    const expMs = getAccessTokenExpMs(accessToken);
    const stillValid = expMs !== null && expMs > Date.now() + 10_000; // 10s clock skew
    if (stillValid) return;

    if (!refreshToken) {
      logout();
      return;
    }
    refreshAccessToken().catch(() => {
      /* refreshAccessToken already logs out on failure */
    });
  }, []);

  return (
    <>
      <GlobalSignalR />
      <RouterProvider router={router} />
      <ChatWidget />
      <InstallPrompt />
      <Toaster position="top-right" toastOptions={{ duration: 3000 }} />
    </>
  );
}
