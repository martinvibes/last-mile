/** The states and territories in the first two digits of an Indian GST number (GSTIN). */
const STATES: Record<string, string> = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar',
  '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha',
  '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala',
  '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'the Andaman and Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
};
const SIGNS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Reads an Indian GST number: two digits for the state, the holder's ten-character tax number, three more characters. The last one follows from the other fourteen. */
export function readGstin(text: string): { number: string; state?: string; check: string; fits: boolean } | null {
  const number = text.toUpperCase().replace(/\b(?:GSTIN|GST|INDIA|IN|NO|NUMBER|UIN)\b/g, ' ').replace(/[^A-Z0-9]/g, '');
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]{3}$/.test(number)) return null;
  const sum = [...number.slice(0, 14)].reduce((n, c, i) => { const p = SIGNS.indexOf(c) * ((i % 2) + 1); return n + Math.floor(p / 36) + (p % 36); }, 0);
  const check = SIGNS[(36 - (sum % 36)) % 36];
  return { number, state: STATES[number.slice(0, 2)], check, fits: number[14] === check };
}
