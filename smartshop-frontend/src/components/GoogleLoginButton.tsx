import { useEffect, useRef } from 'react';

interface Props {
  onSuccess: (idToken: string) => void;
  onError?: () => void;
  disabled?: boolean;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: object) => void;
          renderButton: (element: HTMLElement, config: object) => void;
          prompt: () => void;
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string;

export function GoogleLoginButton({ onSuccess, onError, disabled }: Props) {
  const buttonRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    const initGoogle = () => {
      if (!window.google || !buttonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response: { credential: string }) => {
          if (response.credential) onSuccess(response.credential);
          else onError?.();
        },
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: 'outline',
        size: 'large',
        width: '100%',
        text: 'signin_with',
        locale: 'vi',
      });
    };

    // Load GSI script if not loaded
    if (window.google) {
      initGoogle();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = initGoogle;
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }, [onSuccess, onError]);

  if (!GOOGLE_CLIENT_ID) {
    // Chưa cấu hình OAuth Client ID thì không hiện nút Google giả luôn báo lỗi.
    return null;
  }

  return <div ref={buttonRef} className={disabled ? 'opacity-50 pointer-events-none' : ''} />;
}
