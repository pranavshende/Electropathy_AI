export interface BilingualClinicalOption {
  en: string;
  hi: string;
  mr: string;
}

export const COMMON_COMPLAINT_CHIPS: BilingualClinicalOption[] = [
  { en: 'Fever', hi: 'बुखार', mr: 'ताप' },
  { en: 'Headache', hi: 'सिरदर्द', mr: 'डोकेदुखी' },
  { en: 'Cough & Cold', hi: 'खांसी-जुकाम', mr: 'खोकला व सर्दी' },
  { en: 'Acidity / Epigastric Burning', hi: 'एसिडिटी / सीने में जलन', mr: 'अम्लपित्त / जळजळ' },
  { en: 'Bloating & Gas', hi: 'पेट फूलना व गैस', mr: 'पोट फुगणे व गॅस' },
  { en: 'Constipation', hi: 'कब्ज', mr: 'बद्धकोष्ठता' },
  { en: 'Joint Pain', hi: 'जोड़ों का दर्द', mr: 'सांधेदुखी' },
  { en: 'Fatigue / Weakness', hi: 'थकान / कमजोरी', mr: 'थकवा / अशक्तपणा' },
];

export const COMMON_CONDITION_CHIPS: BilingualClinicalOption[] = [
  { en: 'Type 2 Diabetes', hi: 'मधुमेह (डायबिटीज)', mr: 'मधुमेह' },
  { en: 'Hypertension', hi: 'उच्च रक्तचाप (BP)', mr: 'उच्च रक्तदाब (BP)' },
  { en: 'Thyroid Disorder', hi: 'थायरॉइड विकार', mr: 'थायरॉईड त्रास' },
  { en: 'Asthma / Bronchitis', hi: 'दमा / ब्रोंकाइटिस', mr: 'दमा / श्वसनविकार' },
  { en: 'Arthritis', hi: 'गठिया / संधिवात', mr: 'संधिवात' },
  { en: 'Migraine', hi: 'माइग्रेन (आधाशीशी)', mr: 'मायग्रेन (अर्धशिशी)' },
];

export const COMMON_ALLERGY_CHIPS: BilingualClinicalOption[] = [
  { en: 'Penicillin', hi: 'पेनिसिलिन', mr: 'पेनिसिलिन' },
  { en: 'Sulfa drugs', hi: 'सल्फा दवाएं', mr: 'सल्फा औषधे' },
  { en: 'NSAIDs / Aspirin', hi: 'दर्द निवारक / एस्पिरिन', mr: 'वेदनाशामक / अ‍ॅस्पिरिन' },
  { en: 'Dust / Pollen', hi: 'धूल / पराग', mr: 'धूळ / परागकण' },
];

const CLINICAL_PHRASE_MAP: Record<string, { hi: string; mr: string }> = {
  fever: { hi: 'बुखार', mr: 'ताप' },
  bukhar: { hi: 'बुखार', mr: 'बुखार' },
  tap: { hi: 'ताप', mr: 'ताप' },
  headache: { hi: 'सिरदर्द', mr: 'डोकेदुखी' },
  sirdard: { hi: 'सिरदर्द', mr: 'सिरदर्द' },
  dokedukhi: { hi: 'डोकेदुखी', mr: 'डोकेदुखी' },
  cough: { hi: 'खांसी', mr: 'खोकला' },
  khansi: { hi: 'खांसी', mr: 'खांसी' },
  khokla: { hi: 'खोकला', mr: 'खोकला' },
  cold: { hi: 'जुकाम', mr: 'सर्दी' },
  sardi: { hi: 'सर्दी', mr: 'सर्दी' },
  pain: { hi: 'दर्द', mr: 'वेदना' },
  dard: { hi: 'दर्द', mr: 'दर्द' },
  constipation: { hi: 'कब्ज', mr: 'बद्धकोष्ठता' },
  kabz: { hi: 'कब्ज', mr: 'कब्ज' },
  acidity: { hi: 'एसिडिटी', mr: 'अम्लपित्त' },
  gas: { hi: 'गैस', mr: 'गॅस' },
  weakness: { hi: 'कमजोरी', mr: 'अशक्तपणा' },
  fatigue: { hi: 'थकान', mr: 'थकवा' },
  diabetes: { hi: 'मधुमेह', mr: 'मधुमेह' },
  hypertension: { hi: 'उच्च रक्तचाप', mr: 'उच्च रक्तदाब' },
  bp: { hi: 'रक्तचाप', mr: 'रक्तदाब' },
  pune: { hi: 'पुणे', mr: 'पुणे' },
  mumbai: { hi: 'मुंबई', mr: 'मुंबई' },
  nagpur: { hi: 'नागपुर', mr: 'नागपूर' },
  nashik: { hi: 'नासिक', mr: 'नाशिक' },
  delhi: { hi: 'दिल्ली', mr: 'दिल्ली' },
};

const INDEPENDENT_VOWELS: Array<[string, string]> = [
  ['aa', 'आ'],
  ['ai', 'ऐ'],
  ['au', 'औ'],
  ['ee', 'ई'],
  ['ii', 'ई'],
  ['oo', 'ऊ'],
  ['uu', 'ऊ'],
  ['ri', 'ऋ'],
  ['a', 'अ'],
  ['i', 'इ'],
  ['u', 'उ'],
  ['e', 'ए'],
  ['o', 'ओ'],
];

const VOWEL_MATRAS: Array<[string, string]> = [
  ['aa', 'ा'],
  ['ai', 'ै'],
  ['au', 'ौ'],
  ['ee', 'ी'],
  ['ii', 'ी'],
  ['oo', 'ू'],
  ['uu', 'ू'],
  ['a', ''],
  ['i', 'ि'],
  ['u', 'ु'],
  ['e', 'े'],
  ['o', 'ो'],
];

const CONSONANTS: Array<[string, string]> = [
  ['ksh', 'क्ष'],
  ['dny', 'ज्ञ'],
  ['gny', 'ज्ञ'],
  ['chh', 'छ'],
  ['shh', 'ष'],
  ['kh', 'ख'],
  ['gh', 'घ'],
  ['ng', 'ं'],
  ['ch', 'च'],
  ['jh', 'झ'],
  ['th', 'थ'],
  ['dh', 'ध'],
  ['ph', 'फ'],
  ['bh', 'भ'],
  ['sh', 'श'],
  ['k', 'क'],
  ['g', 'ग'],
  ['j', 'ज'],
  ['t', 'त'],
  ['d', 'द'],
  ['n', 'न'],
  ['p', 'प'],
  ['f', 'फ'],
  ['b', 'ब'],
  ['m', 'म'],
  ['y', 'य'],
  ['r', 'र'],
  ['l', 'ल'],
  ['v', 'व'],
  ['w', 'व'],
  ['s', 'स'],
  ['h', 'ह'],
  ['z', 'ज़'],
  ['q', 'क'],
  ['c', 'क'],
];

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

function transliterateWord(word: string, targetLang: 'hi' | 'mr'): string {
  if (!word) return '';
  // Already contains Devanagari -> preserve
  if (/[\u0900-\u097F]/.test(word)) return word;

  const lower = word.toLowerCase();
  const mapped = CLINICAL_PHRASE_MAP[lower];
  if (mapped) {
    return targetLang === 'mr' ? mapped.mr : mapped.hi;
  }

  let out = '';
  let i = 0;

  while (i < lower.length) {
    const ch = lower[i]!;
    if (ch >= '0' && ch <= '9') {
      out += ch;
      i++;
      continue;
    }

    if (ch < 'a' || ch > 'z') {
      out += word[i]!;
      i++;
      continue;
    }

    // Check consonant first
    const consMatch = CONSONANTS.find(([rom]) => lower.startsWith(rom, i));
    if (consMatch) {
      const [rom, dev] = consMatch;
      out += dev;
      i += rom.length;

      // Nasalization shortcut: n/m before consonant or word-end after vowel handled naturally, check vowel matra next
      const matraMatch = VOWEL_MATRAS.find(([vRom]) => lower.startsWith(vRom, i));
      if (matraMatch) {
        const [vRom, matra] = matraMatch;
        out += matra;
        i += vRom.length;
      } else if (i < lower.length && lower[i]! >= 'a' && lower[i]! <= 'z') {
        // Consonant cluster -> add halant unless trailing
        const nextIsCons = CONSONANTS.some(([cRom]) => lower.startsWith(cRom, i));
        if (nextIsCons) {
          out += '्';
        }
      }
      continue;
    }

    // Check independent vowel
    const vowelMatch = INDEPENDENT_VOWELS.find(([rom]) => lower.startsWith(rom, i));
    if (vowelMatch) {
      const [rom, dev] = vowelMatch;
      out += dev;
      i += rom.length;
      continue;
    }

    out += word[i]!;
    i++;
  }

  return out;
}

/**
 * Converts Roman/English words phonetically to Devanagari (for dual-script patient/clinical forms).
 */
export function transliterateRomanToDevanagari(input: string, targetLang: 'hi' | 'mr' = 'hi'): string {
  if (!input.trim()) return '';
  return input
    .split(/(\s+|[,.;:/()-]+)/)
    .map((token) => (/^[a-zA-Z0-9]+$/.test(token) ? transliterateWord(token, targetLang) : token))
    .join('');
}

export function formatBilingualValue(englishOrInput: string, devanagari: string): string {
  const cleanEn = englishOrInput.trim();
  const cleanDev = devanagari.trim();
  if (!cleanEn) return cleanDev;
  if (!cleanDev || cleanEn === cleanDev || cleanEn.includes(cleanDev)) return cleanEn;
  return `${cleanEn} (${cleanDev})`;
}

export function toDevanagariDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)] ?? d);
}
