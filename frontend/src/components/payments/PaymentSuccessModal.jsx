import { CheckCircle2, Eye, Download, ImageDown, Printer, History, X, Loader2 } from 'lucide-react';
import { StatusBadge } from '../ui/StatusBadge';

/**
 * Responsive Confirmation Modal shown immediately after a confirmed DB payment save.
 * Desktop: 4 action buttons in one row.
 * Tablet / Mobile: 2-column touch-friendly grid (1-column on very small screens), vertically scrollable.
 */
export const PaymentSuccessModal = ({
  isOpen,
  receipt,
  isExportingPdf = false,
  isExportingJpg = false,
  onPreviewReceipt,
  onDownloadPdf,
  onDownloadJpg,
  onPrintReceipt,
  onViewHistory,
  onClose
}) => {
  if (!isOpen || !receipt) return null;

  const isKhr = String(receipt.currency || 'USD').toUpperCase() === 'KHR';
  const amountFormatted = isKhr
    ? `${Math.round(Number(receipt.amountPaid || 0)).toLocaleString('en-US')} ៛`
    : `$${Number(receipt.amountPaid || 0).toFixed(2)} USD`;
  const remainingFormatted = `$${Number(receipt.balanceAfter ?? receipt.outstandingBalance ?? 0).toFixed(2)}`;

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-2xl max-h-[92vh] bg-white dark:bg-[#111C32] rounded-2xl shadow-2xl border border-slate-200 dark:border-[#29364D] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200/70 dark:border-emerald-800/50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-600 text-white shadow-xs shrink-0">
              <CheckCircle2 size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-200 truncate">
                Payment Recorded Successfully
              </h3>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                Official receipt issued and saved to MySQL database.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Close confirmation"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto">
          {/* Receipt Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#29364D]">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Student Name</span>
              <span className="font-bold text-slate-900 dark:text-white truncate block">{receipt.studentName}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Student ID</span>
              <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400 block">
                {receipt.officialStudentId || receipt.studentId}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Receipt Number</span>
              <span className="font-mono font-bold text-rose-700 dark:text-rose-400 block">{receipt.receiptNo}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Payment Date</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 block">{receipt.paymentDate}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Amount Received</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm block">{amountFormatted}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Payment Method</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 block">{receipt.paymentMethod}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Remaining Balance</span>
              <span className="font-bold text-slate-900 dark:text-white block">{remainingFormatted}</span>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Updated Status</span>
              <div className="mt-0.5">
                <StatusBadge status={receipt.paymentStatusAfter || receipt.paymentStatus || 'Paid'} size="sm" />
              </div>
            </div>
          </div>

          {/* 4 Responsive Official Receipt Action Buttons */}
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={onPreviewReceipt}
              className="min-h-[42px] px-3 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Eye size={15} className="shrink-0" />
              <span>Preview Receipt</span>
            </button>

            <button
              type="button"
              onClick={onDownloadPdf}
              disabled={isExportingPdf}
              className="min-h-[42px] px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isExportingPdf ? <Loader2 size={15} className="animate-spin shrink-0" /> : <Download size={15} className="shrink-0" />}
              <span>{isExportingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onDownloadJpg}
              disabled={isExportingJpg}
              title="Download JPG (ទាញយករូបភាព JPG)"
              className="min-h-[42px] px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isExportingJpg ? <Loader2 size={15} className="animate-spin shrink-0" /> : <ImageDown size={15} className="shrink-0" />}
              <span>{isExportingJpg ? 'Generating JPG...' : 'Download JPG'}</span>
            </button>

            <button
              type="button"
              onClick={onPrintReceipt}
              className="min-h-[42px] px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Printer size={15} className="shrink-0" />
              <span>Print Receipt</span>
            </button>
          </div>
        </div>

        {/* Footer Secondary Actions */}
        <div className="px-4 sm:px-5 py-3 bg-slate-50 dark:bg-[#0E1729] border-t border-slate-200 dark:border-[#29364D] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <button
            type="button"
            onClick={onViewHistory}
            className="px-3 py-1.5 rounded-lg text-indigo-700 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <History size={14} />
            <span>View Payment History</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-200 dark:bg-[#1E293B] hover:bg-slate-300 dark:hover:bg-[#29364D] text-slate-800 dark:text-white font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
