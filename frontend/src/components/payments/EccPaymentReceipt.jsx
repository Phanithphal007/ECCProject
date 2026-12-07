import { forwardRef } from 'react';
import { ECC_LOGO_BASE64 } from '../../assets/eccLogoBase64';
import { OFFICIAL_INSTITUTION } from '../../constants/institution';
import { formatAmountInWords } from '../../utils/numberToWords';
import { formatReceiptStudySession } from '../../utils/studySession';

const formatCurrencyValue = (val, currency = 'USD') => {
  const num = Number(val ?? 0);
  if (isNaN(num)) return currency === 'KHR' ? '0 ៛' : '$0.00';
  if (String(currency).toUpperCase() === 'KHR') {
    return `${Math.round(num).toLocaleString('en-US')} ៛`;
  }
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const parseReceiptDateParts = (dateStr) => {
  if (!dateStr || typeof dateStr !== 'string') {
    return { day: '......', month: '......', year: '......' };
  }
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return { day: match[3], month: match[2], year: match[1] };
  }
  const d = new Date(dateStr);
  if (!isNaN(d.getTime())) {
    return {
      day: String(d.getDate()).padStart(2, '0'),
      month: String(d.getMonth() + 1).padStart(2, '0'),
      year: String(d.getFullYear())
    };
  }
  return { day: '......', month: '......', year: '......' };
};

/**
 * Official ECC Tuition Payment Receipt (A4 Portrait, 1-Page Formal Layout)
 * Faithfully matches ECC_Tuition_Payment_Receipt(1).pdf with navy (#0d2a4e) & gold (#c59b27)
 * framing, official Khmer Moul & Siemreap typography, and immutable saved transaction data.
 */
export const EccPaymentReceipt = forwardRef(({
  receipt,
  id = 'ecc-payment-receipt-sheet',
  className = ''
}, ref) => {
  if (!receipt) return null;

  const currency = String(receipt.currency || 'USD').toUpperCase();
  const isKhr = currency === 'KHR';
  const dateParts = parseReceiptDateParts(receipt.paymentDate);

  const studentDisplay = receipt.khmerName && receipt.studentName
    ? `${receipt.khmerName} (${String(receipt.studentName).toUpperCase()})`
    : (receipt.khmerName || String(receipt.studentName || '—').toUpperCase());

  const genderRaw = String(receipt.gender || '').toLowerCase();
  const genderDisplay = genderRaw === 'female' || genderRaw === 'f' || genderRaw === 'ស្រី'
    ? 'ស្រី (Female)'
    : genderRaw === 'male' || genderRaw === 'm' || genderRaw === 'ប្រុស'
      ? 'ប្រុស (Male)'
      : '—';

  const tuitionFee = Number(receipt.tuitionFee ?? receipt.totalCharges ?? receipt.amountPaid ?? 0);
  const bookFee = Number(receipt.bookFee ?? 0);
  const registrationFee = Number(receipt.registrationFee ?? 0);
  const otherFee = Number(receipt.otherFee ?? 0);
  const totalCharges = Number(receipt.totalCharges ?? (tuitionFee + bookFee + registrationFee + otherFee));
  const discount = Number(receipt.discount ?? 0);
  const netPayable = Number(receipt.netPayable ?? Math.max(0, totalCharges - discount));
  const amountReceived = Number(receipt.amountPaid ?? receipt.amount ?? 0);
  const remainingBalance = Number(receipt.balanceAfter ?? receipt.outstandingBalance ?? 0);
  const previouslyPaid = Number(receipt.previouslyPaid ?? Math.max(0, Math.round((netPayable - remainingBalance - Number(receipt.amountUsd ?? amountReceived)) * 100) / 100));
  const paymentStatus = receipt.paymentStatusAfter || receipt.paymentStatus || (remainingBalance <= 0 ? 'Paid' : 'Partial');

  const methodLower = String(receipt.paymentMethod || '').toLowerCase();
  const isCash = methodLower.includes('cash');
  const isTransfer = !isCash && (methodLower.includes('aba') || methodLower.includes('khqr') || methodLower.includes('bank') || methodLower.includes('wing') || methodLower.includes('transfer'));

  const amountWords = formatAmountInWords(amountReceived, currency);

  const studyPeriodRange = receipt.studyPeriodStart && receipt.studyPeriodEnd
    ? `${receipt.studyPeriodStart} → ${receipt.studyPeriodEnd}`
    : (receipt.studyPeriodStart || receipt.studyPeriodEnd || '—');

  const KHMER_DIGITS = ['១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩', '១០'];
  const savedFeeItems = Array.isArray(receipt.feeItems) && receipt.feeItems.length > 0 ? receipt.feeItems : null;

  const feeRows = savedFeeItems
    ? savedFeeItems.map((item, idx) => ({
        no: KHMER_DIGITS[idx] || String(idx + 1),
        label: item.descriptionKh || item.descriptionEn || `Item ${idx + 1}`,
        labelEn: item.descriptionKh && item.descriptionEn ? item.descriptionEn : '',
        qty: item.quantity != null && Number(item.amount || 0) > 0 ? String(item.quantity) : '',
        amount: Number(item.amount || 0) > 0 ? formatCurrencyValue(item.amount, 'USD') : ''
      }))
    : [
        { no: '១', label: 'ថ្លៃសិក្សា', labelEn: 'Tuition Fee', qty: tuitionFee > 0 ? '1' : '', amount: tuitionFee > 0 ? formatCurrencyValue(tuitionFee, 'USD') : '' },
        { no: '២', label: 'ថ្លៃសៀវភៅ', labelEn: 'Book Fee', qty: bookFee > 0 ? '1' : '', amount: bookFee > 0 ? formatCurrencyValue(bookFee, 'USD') : '' },
        { no: '៣', label: 'ថ្លៃចុះឈ្មោះ', labelEn: 'Registration Fee', qty: registrationFee > 0 ? '1' : '', amount: registrationFee > 0 ? formatCurrencyValue(registrationFee, 'USD') : '' },
        { no: '៤', label: 'ផ្សេងៗ', labelEn: 'Other Fees', qty: otherFee > 0 ? '1' : '', amount: otherFee > 0 ? formatCurrencyValue(otherFee, 'USD') : '' }
      ];

  const displayClassLevel = receipt.classSource === 'none'
    ? '—'
    : (receipt.classLevel !== undefined && receipt.classLevel !== null && String(receipt.classLevel).trim() !== ''
        ? String(receipt.classLevel).trim()
        : (receipt.classSource === 'custom' ? '—' : (receipt.grade || '—')));

  const statusKhmer = paymentStatus === 'Paid'
    ? 'បានបង់ពេញ (Paid)'
    : paymentStatus === 'Partial'
      ? 'បានបង់មួយផ្នែក (Partial)'
      : 'មិនទាន់បង់ (Unpaid)';

  return (
    <div
      ref={ref}
      id={id}
      className={`ecc-report-document ecc-payment-receipt-document bg-white text-slate-950 mx-auto select-none ${className}`}
      style={{
        width: '210mm',
        height: '297mm',
        padding: '8mm',
        boxSizing: 'border-box',
        backgroundColor: '#ffffff',
        fontFamily: '"Siemreap", "Inter", system-ui, sans-serif',
        color: '#0f172a',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      {/* OUTER NAVY BORDER */}
      <div
        style={{
          border: '2px solid #0d2a4e',
          padding: '2mm',
          height: '281mm',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* INNER GOLD BORDER */}
        <div
          style={{
            border: '1.2px solid #c59b27',
            padding: '5.5mm 8mm 6mm 8mm',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            boxSizing: 'border-box'
          }}
        >
          <div>
            {/* TOP COPY BADGE */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '4px' }}>
              <div
                style={{
                  border: '1.2px solid #c59b27',
                  padding: '3px 12px',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#0d2a4e',
                  fontFamily: '"Siemreap", system-ui, sans-serif'
                }}
              >
                {OFFICIAL_INSTITUTION.receiptCopyBadge}
              </div>
            </div>

            {/* INSTITUTION HEADER (LOGO + KHMER/ENGLISH NAME + MOTTO + ADDRESS + PHONE) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', paddingBottom: '8px' }}>
              <img
                src={ECC_LOGO_BASE64}
                alt="ECC Logo"
                style={{ width: '76px', height: '76px', objectFit: 'contain', flexShrink: 0 }}
                crossOrigin="anonymous"
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h1
                  style={{
                    fontFamily: '"Moul", serif',
                    fontSize: '15.5px',
                    fontWeight: 700,
                    color: '#0d2a4e',
                    margin: 0,
                    lineHeight: 1.4
                  }}
                >
                  {OFFICIAL_INSTITUTION.khmerName}
                </h1>
                <div
                  style={{
                    fontFamily: '"Inter", Arial, sans-serif',
                    fontSize: '12px',
                    fontWeight: 800,
                    color: '#b8891e',
                    letterSpacing: '0.03em',
                    marginTop: '2px',
                    textTransform: 'uppercase'
                  }}
                >
                  {OFFICIAL_INSTITUTION.englishName}
                </div>
                <div
                  style={{
                    fontSize: '11px',
                    color: '#1e293b',
                    fontWeight: 600,
                    marginTop: '2px'
                  }}
                >
                  {OFFICIAL_INSTITUTION.mottoRight}
                </div>
                <div style={{ fontSize: '10.5px', color: '#334155', marginTop: '2px', lineHeight: 1.45 }}>
                  <div>អាសយដ្ឋាន៖ {OFFICIAL_INSTITUTION.addressKhmer}</div>
                  <div>ទូរសព្ទ៖ {OFFICIAL_INSTITUTION.phoneKhmer}</div>
                </div>
              </div>
            </div>

            {/* HEADER DIVIDER */}
            <div style={{ height: '1.5px', backgroundColor: '#64748b', margin: '4px 0 10px 0' }} />

            {/* MAIN RECEIPT TITLE */}
            <div style={{ textAlign: 'center', marginBottom: '10px' }}>
              <h2
                style={{
                  fontFamily: '"Moul", serif',
                  fontSize: '16px',
                  fontWeight: 700,
                  color: '#0d2a4e',
                  margin: 0,
                  lineHeight: 1.45
                }}
              >
                បង្កាន់ដៃទទួលប្រាក់ថ្លៃសិក្សា
              </h2>
              <div
                style={{
                  fontFamily: '"Inter", Arial, sans-serif',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  color: '#b8891e',
                  letterSpacing: '0.08em',
                  marginTop: '2px'
                }}
              >
                TUITION PAYMENT RECEIPT
              </div>
            </div>

            {/* RECEIPT NUMBER & DATE ROW */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                fontSize: '11.5px',
                paddingBottom: '7px',
                borderBottom: '1px solid #cbd5e1',
                marginBottom: '9px'
              }}
            >
              <div>
                <span style={{ fontWeight: 700, color: '#0d2a4e' }}>លេខបង្កាន់ដៃ៖ </span>
                <span
                  style={{
                    fontFamily: '"Inter", monospace',
                    fontWeight: 700,
                    color: '#b91c1c',
                    borderBottom: '1px dotted #64748b',
                    padding: '0 8px 1px 4px'
                  }}
                >
                  {receipt.receiptNo || '—'}
                </span>
              </div>
              <div>
                <span style={{ fontWeight: 700, color: '#0d2a4e' }}>កាលបរិច្ឆេទ៖ </span>
                <span>ថ្ងៃទី </span>
                <strong style={{ borderBottom: '1px dotted #64748b', padding: '0 6px' }}>{dateParts.day}</strong>
                <span> ខែ </span>
                <strong style={{ borderBottom: '1px dotted #64748b', padding: '0 6px' }}>{dateParts.month}</strong>
                <span> ឆ្នាំ </span>
                <strong style={{ borderBottom: '1px dotted #64748b', padding: '0 6px' }}>{dateParts.year}</strong>
              </div>
            </div>

            {/* STUDENT & PAYER DETAILS GRID */}
            <div style={{ fontSize: '11.5px', lineHeight: 1.85, marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                <span style={{ fontWeight: 700, color: '#0d2a4e', whiteSpace: 'nowrap' }}>ឈ្មោះសិស្ស៖</span>
                <span style={{ flex: 1, borderBottom: '1px dotted #64748b', fontWeight: 700, paddingLeft: '6px' }}>
                  {studentDisplay}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                  <span style={{ fontWeight: 700, color: '#0d2a4e', whiteSpace: 'nowrap' }}>ភេទ៖</span>
                  <span style={{ flex: 1, borderBottom: '1px dotted #64748b', paddingLeft: '6px' }}>
                    {genderDisplay}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                  <span style={{ fontWeight: 700, color: '#0d2a4e', whiteSpace: 'nowrap' }}>អត្តលេខ៖</span>
                  <span
                    style={{
                      flex: 1,
                      borderBottom: '1px dotted #64748b',
                      paddingLeft: '6px',
                      fontFamily: '"Inter", monospace',
                      fontWeight: 700,
                      color: '#0d2a4e'
                    }}
                  >
                    {receipt.officialStudentId || receipt.studentId || '—'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                  <span style={{ fontWeight: 700, color: '#0d2a4e', whiteSpace: 'nowrap' }}>កម្រិតសិក្សា៖</span>
                  <span style={{ flex: 1, borderBottom: '1px dotted #64748b', paddingLeft: '6px' }}>
                    {displayClassLevel}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                  <span style={{ fontWeight: 700, color: '#0d2a4e', whiteSpace: 'nowrap' }}>វេនសិក្សា៖</span>
                  <span style={{ flex: 1, borderBottom: '1px dotted #64748b', paddingLeft: '6px' }}>
                    {formatReceiptStudySession(receipt.studySession)}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                <span style={{ fontWeight: 700, color: '#0d2a4e', whiteSpace: 'nowrap' }}>ឈ្មោះអ្នកបង់ប្រាក់៖</span>
                <span style={{ flex: 1, borderBottom: '1px dotted #64748b', paddingLeft: '6px', fontWeight: 600 }}>
                  {receipt.payerName || receipt.guardianName || receipt.studentName || '—'}
                </span>
              </div>
            </div>

            {/* OFFICIAL ITEMIZED FEE TABLE */}
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                border: '1.2px solid #0d2a4e',
                fontSize: '11.5px',
                marginBottom: '10px'
              }}
            >
              <thead>
                <tr style={{ backgroundColor: '#0d2a4e', color: '#ffffff' }}>
                  <th style={{ border: '1px solid #0d2a4e', padding: '7px 6px', width: '10%', textAlign: 'center', fontWeight: 700 }}>
                    ល.រ
                  </th>
                  <th style={{ border: '1px solid #0d2a4e', padding: '7px 10px', width: '48%', textAlign: 'center', fontWeight: 700 }}>
                    បរិយាយ
                  </th>
                  <th style={{ border: '1px solid #0d2a4e', padding: '7px 8px', width: '16%', textAlign: 'center', fontWeight: 700 }}>
                    ចំនួន
                  </th>
                  <th style={{ border: '1px solid #0d2a4e', padding: '7px 10px', width: '26%', textAlign: 'center', fontWeight: 700 }}>
                    ទឹកប្រាក់
                  </th>
                </tr>
              </thead>
              <tbody>
                {feeRows.map((row) => (
                  <tr key={row.no}>
                    <td style={{ border: '1px solid #94a3b8', padding: '6px 6px', textAlign: 'center', fontWeight: 700 }}>
                      {row.no}
                    </td>
                    <td style={{ border: '1px solid #94a3b8', padding: '6px 10px' }}>
                      <span style={{ fontWeight: 600 }}>{row.label}</span>
                      {row.labelEn ? (
                        <span style={{ fontFamily: '"Inter", sans-serif', fontSize: '10px', color: '#64748b', marginLeft: '6px' }}>
                          ({row.labelEn})
                        </span>
                      ) : null}
                    </td>
                    <td style={{ border: '1px solid #94a3b8', padding: '6px 8px', textAlign: 'center', fontFamily: '"Inter", sans-serif' }}>
                      {row.qty}
                    </td>
                    <td style={{ border: '1px solid #94a3b8', padding: '6px 10px', textAlign: 'right', fontFamily: '"Inter", monospace', fontWeight: 600 }}>
                      {row.amount}
                    </td>
                  </tr>
                ))}

                {/* FINANCIAL TOTALS */}
                <tr>
                  <td colSpan={3} style={{ border: '1px solid #94a3b8', padding: '6px 10px', textAlign: 'right', fontWeight: 700, color: '#0d2a4e' }}>
                    ទឹកប្រាក់សរុប (Total Charges)
                  </td>
                  <td style={{ border: '1px solid #94a3b8', padding: '6px 10px', textAlign: 'right', fontFamily: '"Inter", monospace', fontWeight: 700 }}>
                    {formatCurrencyValue(totalCharges, 'USD')}
                  </td>
                </tr>
                <tr>
                  <td colSpan={3} style={{ border: '1px solid #94a3b8', padding: '6px 10px', textAlign: 'right', fontWeight: 700, color: '#0d2a4e' }}>
                    បញ្ចុះតម្លៃ (Discount)
                  </td>
                  <td style={{ border: '1px solid #94a3b8', padding: '6px 10px', textAlign: 'right', fontFamily: '"Inter", monospace', fontWeight: 600 }}>
                    {discount > 0 ? `-${formatCurrencyValue(discount, 'USD')}` : '$0.00'}
                  </td>
                </tr>
                <tr>
                  <td colSpan={3} style={{ border: '1px solid #94a3b8', padding: '5px 10px', textAlign: 'right', fontWeight: 700, color: '#0d2a4e' }}>
                    ទឹកប្រាក់ត្រូវបង់ (Net Payable)
                  </td>
                  <td style={{ border: '1px solid #94a3b8', padding: '5px 10px', textAlign: 'right', fontFamily: '"Inter", monospace', fontWeight: 700 }}>
                    {formatCurrencyValue(netPayable, 'USD')}
                  </td>
                </tr>
                {previouslyPaid > 0 && (
                  <tr>
                    <td colSpan={3} style={{ border: '1px solid #94a3b8', padding: '5px 10px', textAlign: 'right', fontWeight: 600, color: '#475569' }}>
                      បានបង់ពីមុន (Previously Paid)
                    </td>
                    <td style={{ border: '1px solid #94a3b8', padding: '5px 10px', textAlign: 'right', fontFamily: '"Inter", monospace', fontWeight: 600, color: '#475569' }}>
                      {formatCurrencyValue(previouslyPaid, 'USD')}
                    </td>
                  </tr>
                )}
                <tr style={{ backgroundColor: '#f8fafc' }}>
                  <td colSpan={3} style={{ border: '1px solid #94a3b8', padding: '7px 10px', textAlign: 'right', fontWeight: 700, color: '#065f46' }}>
                    ទឹកប្រាក់បានបង់ (Amount Received)
                  </td>
                  <td style={{ border: '1px solid #94a3b8', padding: '7px 10px', textAlign: 'right', fontFamily: '"Inter", monospace', fontWeight: 800, color: '#065f46', fontSize: '12.5px' }}>
                    {formatCurrencyValue(amountReceived, currency)}
                    {isKhr && receipt.exchangeRate ? (
                      <div style={{ fontSize: '9.5px', fontWeight: 500, color: '#475569' }}>
                        ({formatCurrencyValue(receipt.amountUsd, 'USD')} @ {Number(receipt.exchangeRate).toLocaleString()} ៛/$)
                      </div>
                    ) : null}
                  </td>
                </tr>
                <tr>
                  <td colSpan={3} style={{ border: '1px solid #94a3b8', padding: '6px 10px', textAlign: 'right', fontWeight: 700, color: remainingBalance > 0 ? '#b91c1c' : '#0d2a4e' }}>
                    ទឹកប្រាក់នៅជំពាក់ (Remaining Balance)
                  </td>
                  <td style={{ border: '1px solid #94a3b8', padding: '6px 10px', textAlign: 'right', fontFamily: '"Inter", monospace', fontWeight: 700, color: remainingBalance > 0 ? '#b91c1c' : '#0f172a' }}>
                    {formatCurrencyValue(remainingBalance, 'USD')}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* CURRENCY & AMOUNT IN WORDS */}
            <div style={{ fontSize: '11.5px', lineHeight: 1.75, marginBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <span style={{ fontWeight: 700, color: '#0d2a4e' }}>រូបិយប័ណ្ណ៖</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '13px', height: '13px', border: '1px solid #0d2a4e', fontSize: '10px', fontWeight: 700 }}>
                    {isKhr ? '✓' : ''}
                  </span>
                  <span>ប្រាក់រៀល (KHR)</span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '13px', height: '13px', border: '1px solid #0d2a4e', fontSize: '10px', fontWeight: 700 }}>
                    {!isKhr ? '✓' : ''}
                  </span>
                  <span>ដុល្លារ (USD)</span>
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '3px' }}>
                <span style={{ fontWeight: 700, color: '#0d2a4e', whiteSpace: 'nowrap' }}>ទឹកប្រាក់បានបង់ជាអក្សរ៖</span>
                <span
                  style={{
                    flex: 1,
                    borderBottom: '1px dotted #64748b',
                    paddingLeft: '6px',
                    fontFamily: '"Inter", sans-serif',
                    fontStyle: 'italic',
                    fontWeight: 600,
                    fontSize: '11px'
                  }}
                >
                  {amountWords}
                </span>
              </div>
            </div>

            {/* GOLD HORIZONTAL DIVIDER */}
            <div style={{ height: '1.5px', backgroundColor: '#c59b27', margin: '8px 0 10px 0' }} />

            {/* BOTTOM METADATA: STUDY PERIOD (LEFT) & PAYMENT METHOD + STATUS (RIGHT) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1.15fr 0.85fr',
                gap: '14px',
                fontSize: '11px',
                lineHeight: 1.8,
                paddingBottom: '10px'
              }}
            >
              <div style={{ paddingRight: '10px', borderRight: '1px solid #cbd5e1' }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <span style={{ fontWeight: 700, color: '#0d2a4e', whiteSpace: 'nowrap' }}>បង់ថ្លៃសិក្សាសម្រាប់ខែ/វគ្គ៖</span>
                  <span style={{ flex: 1, borderBottom: '1px dotted #64748b', paddingLeft: '4px' }}>
                    {receipt.studyPeriodLabel || '—'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <span style={{ fontWeight: 700, color: '#0d2a4e', whiteSpace: 'nowrap' }}>រយៈពេលសិក្សា៖</span>
                  <span style={{ flex: 1, borderBottom: '1px dotted #64748b', paddingLeft: '4px', fontFamily: '"Inter", sans-serif' }}>
                    {studyPeriodRange}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <span style={{ fontWeight: 700, color: '#0d2a4e', whiteSpace: 'nowrap' }}>ថ្ងៃបង់ប្រាក់បន្ទាប់៖</span>
                  <span style={{ flex: 1, borderBottom: '1px dotted #64748b', paddingLeft: '4px', fontFamily: '"Inter", sans-serif' }}>
                    {receipt.nextPaymentDate || (remainingBalance <= 0 ? 'Settled' : '—')}
                  </span>
                </div>
                {(receipt.referenceNo || receipt.note) && (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <span style={{ fontWeight: 700, color: '#0d2a4e', whiteSpace: 'nowrap' }}>កំណត់សម្គាល់/យោង៖</span>
                    <span style={{ flex: 1, borderBottom: '1px dotted #64748b', paddingLeft: '4px', wordBreak: 'break-word' }}>
                      {[receipt.referenceNo, receipt.note].filter(Boolean).join(' — ')}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <div style={{ fontWeight: 700, color: '#0d2a4e', marginBottom: '2px' }}>វិធីទូទាត់ប្រាក់៖</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '6px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '13px', height: '13px', border: '1px solid #0d2a4e', fontSize: '10px', fontWeight: 700 }}>
                      {isCash ? '✓' : ''}
                    </span>
                    <span>សាច់ប្រាក់ (Cash)</span>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '13px', height: '13px', border: '1px solid #0d2a4e', fontSize: '10px', fontWeight: 700 }}>
                      {isTransfer ? '✓' : ''}
                    </span>
                    <span>ផ្ទេរប្រាក់ / KHQR</span>
                  </span>
                </div>
                <div style={{ fontSize: '10.5px', color: '#475569', fontFamily: '"Inter", sans-serif', marginBottom: '6px' }}>
                  Method: <strong>{receipt.paymentMethod || '—'}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 700, color: '#0d2a4e' }}>ស្ថានភាពបង់ប្រាក់៖</span>
                  <span
                    style={{
                      padding: '1px 8px',
                      borderRadius: '4px',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      border: '1px solid',
                      borderColor: paymentStatus === 'Paid' ? '#059669' : '#d97706',
                      color: paymentStatus === 'Paid' ? '#065f46' : '#92400e',
                      backgroundColor: paymentStatus === 'Paid' ? '#ecfdf5' : '#fffbeb'
                    }}
                  >
                    {statusKhmer}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* SIGNATURE SECTION & FOOTER */}
          <div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '24px',
                textAlign: 'center',
                marginTop: '14px',
                marginBottom: '12px',
                fontSize: '11.5px'
              }}
            >
              <div>
                <div style={{ fontWeight: 700, color: '#0d2a4e' }}>ហត្ថលេខាអ្នកបង់ប្រាក់</div>
                <div style={{ fontSize: '10px', color: '#64748b', fontFamily: '"Inter", sans-serif' }}>Payer&apos;s Signature</div>
                <div style={{ height: '42px', borderBottom: '1px dotted #94a3b8', margin: '0 22px' }} />
                <div style={{ marginTop: '4px', fontSize: '10.5px', fontWeight: 600, color: '#334155' }}>
                  {receipt.payerName || receipt.guardianName || ''}
                </div>
              </div>

              <div>
                <div style={{ fontWeight: 700, color: '#0d2a4e' }}>ហត្ថលេខាអ្នកទទួលប្រាក់</div>
                <div style={{ fontSize: '10px', color: '#64748b', fontFamily: '"Inter", sans-serif' }}>Cashier / Receiver Signature</div>
                <div style={{ height: '42px', borderBottom: '1px dotted #94a3b8', margin: '0 22px' }} />
                <div style={{ marginTop: '4px', fontSize: '10.5px', fontWeight: 600, color: '#334155' }}>
                  {receipt.recordedBy || ''}
                </div>
              </div>
            </div>

            <div
              style={{
                borderTop: '1px solid #cbd5e1',
                paddingTop: '6px',
                textAlign: 'center',
                fontSize: '9.5px',
                color: '#475569'
              }}
            >
              <div>សូមរក្សាទុកបង្កាន់ដៃនេះជាភស្តុតាងនៃការបង់ប្រាក់។ ប្រាក់ដែលបានបង់រួចមិនអាចដកវិញបានទេ។</div>
              <div style={{ fontFamily: '"Inter", sans-serif', marginTop: '1px' }}>
                Please keep this official receipt as proof of payment. — {OFFICIAL_INSTITUTION.englishName}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

EccPaymentReceipt.displayName = 'EccPaymentReceipt';
