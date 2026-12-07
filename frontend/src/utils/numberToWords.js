/**
 * Converts numeric payment amounts into clear English words for official ECC receipts.
 * Supports USD (with cents) and KHR (Riels).
 */

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen'
];

const TENS = [
  '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
];

const SCALES = ['', 'Thousand', 'Million', 'Billion'];

const convertChunk = (num) => {
  let words = '';
  const hundreds = Math.floor(num / 100);
  const remainder = num % 100;

  if (hundreds > 0) {
    words += `${ONES[hundreds]} Hundred`;
    if (remainder > 0) words += ' ';
  }

  if (remainder > 0) {
    if (remainder < 20) {
      words += ONES[remainder];
    } else {
      const ten = Math.floor(remainder / 10);
      const one = remainder % 10;
      words += TENS[ten];
      if (one > 0) words += `-${ONES[one]}`;
    }
  }

  return words;
};

const integerToEnglishWords = (n) => {
  const num = Math.floor(Math.abs(Number(n) || 0));
  if (num === 0) return 'Zero';

  let remaining = num;
  let scaleIdx = 0;
  const parts = [];

  while (remaining > 0 && scaleIdx < SCALES.length) {
    const chunk = remaining % 1000;
    if (chunk > 0) {
      const chunkWords = convertChunk(chunk);
      parts.unshift(SCALES[scaleIdx] ? `${chunkWords} ${SCALES[scaleIdx]}` : chunkWords);
    }
    remaining = Math.floor(remaining / 1000);
    scaleIdx++;
  }

  return parts.join(' ');
};

export const formatAmountInWords = (amount, currency = 'USD') => {
  const numeric = Number(amount);
  if (isNaN(numeric) || numeric < 0) return '';

  const curr = String(currency || 'USD').toUpperCase();
  if (curr === 'KHR') {
    const whole = Math.round(numeric);
    return `${integerToEnglishWords(whole)} Cambodian Riels Only`;
  }

  const whole = Math.floor(numeric + 1e-9);
  const cents = Math.round((numeric - whole) * 100);
  const dollarLabel = whole === 1 ? 'US Dollar' : 'US Dollars';

  if (cents > 0) {
    const centLabel = cents === 1 ? 'Cent' : 'Cents';
    return `${integerToEnglishWords(whole)} ${dollarLabel} and ${integerToEnglishWords(cents)} ${centLabel} Only`;
  }

  return `${integerToEnglishWords(whole)} ${dollarLabel} Only`;
};
