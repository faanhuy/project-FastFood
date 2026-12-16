export type PopupFrequency = 'OncePerSession' | 'OncePerDay' | 'Always';

export interface PopupBannerDto {
  id: string;
  title: string;
  imageUrl: string;
  targetUrl: string | null;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  displayOrder: number;
  frequency: PopupFrequency;
  createdAt: string;
}

export interface PopupBannerRequest {
  title: string;
  imageUrl: string;
  targetUrl: string | null;
  startsAt: string;
  endsAt: string;
  displayOrder: number;
  frequency: PopupFrequency;
}

export type CreatePopupBannerRequest = PopupBannerRequest;
export type UpdatePopupBannerRequest = PopupBannerRequest;
