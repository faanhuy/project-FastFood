import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import {
  AdminDataTable,
  AdminPageLayout,
  type AdminTableColumn,
} from '../../components/admin/ui';
import {
  productImportService,
  type CsvPreviewResult,
  type CsvPreviewRow,
  type ImportRowError,
} from '../../services/productImportService';
import { formatPrice } from '../../utils/formatters';
import { getApiError } from '../../utils/errorHandler';

export default function AdminCsvImportPage() {
  const { t } = useTranslation('admin');
  const { t: tToast } = useTranslation('toast');
  const { t: tCommon } = useTranslation('common');

  const [file, setFile] = useState<File | null>(null);
  const [previewResult, setPreviewResult] = useState<CsvPreviewResult | null>(null);
  const [step, setStep] = useState<'upload' | 'preview'>('upload');
  const [loading, setLoading] = useState(false);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      if (selectedFile.type !== 'text/csv' && !selectedFile.name.endsWith('.csv')) {
        toast.error(tToast('csvPreviewFailed'));
        return;
      }
      setFile(selectedFile);
      setPreviewResult(null);
      setStep('upload');
    }
  };

  const handlePreview = async () => {
    if (!file) {
      toast.error(tToast('csvPreviewFailed'));
      return;
    }

    setLoading(true);
    try {
      const result = await productImportService.previewCsv(file);
      setPreviewResult(result);
      setStep('preview');
    } catch (error: unknown) {
      toast.error(getApiError(error, tToast('csvPreviewFailed')));
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async () => {
    if (!file) {
      toast.error(tToast('csvImportFailed'));
      return;
    }

    setLoading(true);
    try {
      const result = await productImportService.importCsv(file);
      toast.success(tToast('csvImportSuccess', { count: result.created }));
      if (result.failed > 0) {
        toast.error(tToast('importFailed'));
      }
      setFile(null);
      setPreviewResult(null);
      setStep('upload');
    } catch (error: unknown) {
      toast.error(getApiError(error, tToast('csvImportFailed')));
    } finally {
      setLoading(false);
    }
  };

  const downloadTemplate = () => {
    const csv = 'Name,Description,Price,OriginalPrice,CategoryId,Slug,ImageUrl\nSample Product,Description here,100000,120000,{category-guid-here},,';
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'products_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const errorColumns: AdminTableColumn<ImportRowError>[] = [
    {
      key: 'rowNumber',
      header: t('csvRowNumber'),
      render: (error) => <span className="text-gray-800">{error.rowNumber}</span>,
    },
    {
      key: 'field',
      header: t('csvFieldError'),
      render: (error) => <span className="text-gray-800">{error.field}</span>,
    },
    {
      key: 'message',
      header: tCommon('message'),
      render: (error) => <span className="text-gray-800">{error.message}</span>,
    },
  ];

  const previewColumns: AdminTableColumn<CsvPreviewRow>[] = [
    {
      key: 'rowNumber',
      header: t('csvRowNumber'),
      render: (row) => <span className="text-gray-800">{row.rowNumber}</span>,
    },
    {
      key: 'name',
      header: t('productName'),
      render: (row) => <span className="text-gray-800">{row.name}</span>,
    },
    {
      key: 'price',
      header: t('sellingPrice'),
      align: 'right',
      headerClassName: 'text-right',
      render: (row) => <span className="text-gray-800">{formatPrice(row.price)}</span>,
    },
    {
      key: 'categoryId',
      header: t('categoryGroup'),
      render: (row) => <span className="text-gray-800">{row.categoryId}</span>,
    },
    {
      key: 'status',
      header: tCommon('status'),
      render: (row) => (
        <span
          className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${
            row.isValid ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
          }`}
        >
          {row.isValid ? t('valid') : t('invalid')}
        </span>
      ),
    },
  ];

  return (
    <AdminPageLayout title={t('csvImportTitle')}>
      {step === 'upload' && (
        <div className="max-w-2xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-6 rounded-2xl border-2 border-dashed border-gray-300 p-8 text-center">
            <input
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              className="hidden"
              id="csv-file-input"
            />
            <label htmlFor="csv-file-input" className="block cursor-pointer">
              <p className="mb-2 text-gray-600">{t('csvSelectFile')}</p>
              {file && <p className="text-sm font-medium text-rose-600">{file.name}</p>}
            </label>
          </div>

          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={downloadTemplate}
              className="inline-flex h-10 items-center rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            >
              {t('csvDownloadTemplate')}
            </button>
            <button
              type="button"
              onClick={handlePreview}
              disabled={!file || loading}
              className="inline-flex h-10 items-center rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? tCommon('loading') : t('csvPreview')}
            </button>
          </div>
        </div>
      )}

      {step === 'preview' && previewResult && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl bg-blue-50 p-4">
              <p className="mb-1 text-sm text-gray-600">{t('csvTotalRows')}</p>
              <p className="text-2xl font-bold text-blue-600">{previewResult.totalRows}</p>
            </div>
            <div className="rounded-2xl bg-green-50 p-4">
              <p className="mb-1 text-sm text-gray-600">{t('csvValidRows')}</p>
              <p className="text-2xl font-bold text-green-600">{previewResult.validRows}</p>
            </div>
            <div className="rounded-2xl bg-red-50 p-4">
              <p className="mb-1 text-sm text-gray-600">{t('csvInvalidRows')}</p>
              <p className="text-2xl font-bold text-red-600">{previewResult.invalidRows}</p>
            </div>
            <div className="rounded-2xl bg-gray-50 p-4">
              <p className="mb-1 text-sm text-gray-600">{tCommon('success')}</p>
              <p className="text-2xl font-bold text-gray-600">
                {previewResult.totalRows > 0
                  ? ((previewResult.validRows / previewResult.totalRows) * 100).toFixed(0)
                  : 0}
                %
              </p>
            </div>
          </div>

          {previewResult.errors.length > 0 && (
            <div>
              <h3 className="mb-3 text-lg font-bold text-gray-900">{tCommon('errors')}</h3>
              <AdminDataTable
                columns={errorColumns}
                data={previewResult.errors}
                getRowId={(error) => `${error.rowNumber}-${error.field}-${error.message}`}
              />
            </div>
          )}

          <div>
            <h3 className="mb-3 text-lg font-bold text-gray-900">{t('csvPreview')}</h3>
            <AdminDataTable
              columns={previewColumns}
              data={previewResult.preview.slice(0, 10)}
              getRowId={(row) => String(row.rowNumber)}
            />
            {previewResult.preview.length > 10 && (
              <p className="mt-2 text-sm text-gray-500">
                {tCommon('and')} {previewResult.preview.length - 10} {tCommon('more')}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setPreviewResult(null);
                setStep('upload');
              }}
              className="inline-flex h-10 items-center rounded-xl border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-600 transition-colors hover:bg-gray-50"
            >
              {tCommon('back')}
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={loading || previewResult.validRows === 0}
              className="inline-flex h-10 items-center rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? tCommon('loading') : t('csvImportConfirm')}
            </button>
          </div>
        </div>
      )}
    </AdminPageLayout>
  );
}
