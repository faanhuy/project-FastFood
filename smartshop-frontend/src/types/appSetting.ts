export type AppSettingDataType = 'text' | 'number' | 'boolean';

export interface AppSettingDto {
  key: string;
  value: string;
  dataType: AppSettingDataType | string;
  description: string | null;
  updatedAt: string;
}

export interface UpsertAppSettingRequest {
  key: string;
  value: string;
  dataType: string;
  description?: string | null;
}
