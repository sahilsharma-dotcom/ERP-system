/** Round half up to 2 decimals, robust to binary float error (1.005 → 1.01). */
export const round2 = (n: number): number => {
  const s = Math.sign(n) || 1;
  return (s * Math.round((Math.abs(n) + Number.EPSILON) * 100)) / 100;
};

export interface GstSplit {
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

/**
 * GST split by place of supply (TC-S16-02..04).
 * Total tax is rounded half up; CGST = half rounded half up; SGST = total − CGST.
 * @param partyState supplier's state (purchases) or place of supply (sales)
 * @param ourState the plant's state (Uttarakhand '05')
 */
export function gstSplit(taxable: number, ratePct: number, partyState: string, ourState: string): GstSplit {
  const total = round2((taxable * ratePct) / 100);
  if (partyState === ourState) {
    const cgst = round2(total / 2);
    return { cgst, sgst: round2(total - cgst), igst: 0, total };
  }
  return { cgst: 0, sgst: 0, igst: total, total };
}

/** Round an invoice total to the nearest rupee (half up). TC-S75-04 */
export function roundOff(amount: number): { total: number; roundOff: number } {
  const total = Math.floor(round2(amount) + 0.5);
  return { total, roundOff: round2(total - amount) };
}

const ONES = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  const t = TENS[Math.floor(n / 10)];
  return n % 10 ? `${t}-${ONES[n % 10]}` : t;
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} Hundred`);
  if (r) parts.push(twoDigits(r));
  return parts.join(' ');
}

/** Integer → words in the Indian system (lakh, crore). */
export function numberToWordsIndian(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${numberToWordsIndian(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (n) parts.push(threeDigits(n));
  return parts.join(' ');
}

/** "Rupees One Thousand Four Hundred Fifty-Seven Only" (TC-S75-05/06) */
export function amountInWords(amount: number): string {
  const rupees = Math.floor(round2(amount));
  const paise = Math.round(round2(amount - rupees) * 100);
  const r = `Rupees ${numberToWordsIndian(rupees)}`;
  return paise ? `${r} and ${twoDigits(paise)} Paise Only` : `${r} Only`;
}
