import { useState, useRef } from 'react';
import { X, Download, ImageDown, Printer, ZoomIn, ZoomOut, Receipt, Loader2 } from 'lucide-react';
import { EccPaymentReceipt } from './EccPaymentReceipt';
import { exportReceiptToSinglePagePdf, exportReceiptToJpg } from '../../services/pdfGenerator';
import { useApp } from '../../context/useApp';

/**
 * Shared Official ECC Tuition Payment Receipt Preview / Download PDF (1 A4 page) / Download JPG / Print Modal.
 * All actions operate on the exact same saved receipt record.
 */
export const ReceiptPreviewModal = ({ isOpen, onClose, receipt }) => {
  const { addToast } = useApp();
  const exportRef = useRef(null);
  const [zoom, setZoom] = useState(0.75);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingJpg, setIsExportingJpg] = useState(false);

  if (!isOpen || !receipt) return null;

  const handleDownloadPdf = async () => {
    if (!exportRef.current || isExportingPdf) return;
    try {
      setIsExportingPdf(true);
      const { filename } = await exportReceiptToSinglePagePdf(exportRef.current, receipt);
      addToast({
        type: 'success',
        title: 'Receipt PDF Downloaded',
        message: `${filename} (1 A4 page) exported successfully.`
      });
    } catch (err) {
      console.error('Receipt PDF export failed:', err);
      addToast({
        type: 'error',
        title: 'PDF Export Failed',
        message: err?.message || 'Could not generate receipt PDF. Try Print -> Save as PDF.'
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadJpg = async () => {
    if (!exportRef.current || isExportingJpg) return;
    try {
      setIsExportingJpg(true);
      const { filename } = await exportReceiptToJpg(exportRef.current, receipt);
      addToast({
        type: 'success',
        title: 'Receipt JPG Downloaded',
        message: `${filename} exported successfully.`
      });
    } catch (err) {
      console.error('Receipt JPG export failed:', err);
      addToast({
        type: 'error',
        title: 'JPG Export Failed',
        message: err?.message || 'Could not generate receipt JPG image.'
      });
    } finally {
      setIsExportingJpg(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="relative w-full max-w-5xl h-[92vh] bg-slate-900 rounded-2xl shadow-2xl border border-slate-700/70 flex flex-col overflow-hidden text-slate-100">
        {/* Toolbar */}
        <div className="px-4 py-3 bg-slate-800/95 border-b border-slate-700 flex flex-wrap items-center justify-between gap-2.5 shrink-0 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
              <Receipt size={17} />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-white truncate">
                Official Tuition Receipt — {receipt.receiptNo}
              </h3>
              <p className="text-[11px] text-slate-400 font-mono truncate">
                {receipt.studentName} • ID: {receipt.officialStudentId || receipt.studentId} • {receipt.paymentDate}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden md:flex items-center bg-slate-700/60 rounded-lg p-0.5 border border-slate-600">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
                className="p-1.5 text-slate-300 hover:text-white rounded hover:bg-slate-600 cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut size={14} />
              </button>
              <span className="px-2 text-xs font-mono text-slate-200">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.1).toFixed(2))))}
                className="p-1.5 text-slate-300 hover:text-white rounded hover:bg-slate-600 cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn size={14} />
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer size={14} />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadJpg}
              disabled={isExportingJpg}
              title="Download JPG (ទាញយករូបភាព JPG)"
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {isExportingJpg ? <Loader2 size={14} className="animate-spin" /> : <ImageDown size={14} />}
              <span>{isExportingJpg ? 'Generating JPG...' : 'Download JPG'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExportingPdf}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {isExportingPdf ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              <span>{isExportingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
              aria-label="Close receipt preview"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable On-Screen Preview */}
        <div className="flex-1 bg-slate-950 overflow-auto p-4 sm:p-6 flex items-start justify-center">
          <div
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'top center',
              transition: 'transform 0.15s ease-out'
            }}
            className="shadow-2xl bg-white"
          >
            <EccPaymentReceipt receipt={receipt} id="ecc-payment-receipt-preview" />
          </div>
        </div>

        {/* Off-Screen 1:1 A4 Capture Target (no CSS scale distortion) */}
        <div
          style={{
            position: 'fixed',
            left: '-9999px',
            top: 0,
            width: '210mm',
            background: '#ffffff',
            pointerEvents: 'none'
          }}
        >
          <EccPaymentReceipt ref={exportRef} receipt={receipt} id="ecc-payment-receipt-export" />
        </div>
      </div>
    </div>
  );
};
