const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EASTERN_ARABIC_INDIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function toLatinDigits(value) {
  if (value === null || value === undefined) return value;
  return String(value).replace(/[٠-٩۰-۹]/g, (ch) => {
    const ai = ARABIC_INDIC_DIGITS.indexOf(ch);
    if (ai !== -1) return String(ai);
    const eai = EASTERN_ARABIC_INDIC_DIGITS.indexOf(ch);
    if (eai !== -1) return String(eai);
    return ch;
  });
}

module.exports = { toLatinDigits };
