import { buildClinicalPdf, buildClinicalHtml } from '../utils/pdfGenerator.js';
import { multilingualNlpService } from '../services/multilingualNlpService.js';

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string, detail?: any) {
  if (cond) {
    passed++;
    console.log(`  ✔ [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  ✖ [FAIL] ${label}`, detail ?? '');
  }
}

console.log('\n======================================================');
console.log('🌐 PHASE 2 MULTILINGUAL FORM, PDF & NLP TEST SUITE');
console.log('======================================================\n');

// 1. PDF generator must not replace Devanagari with '????'
const pdfBuffer = buildClinicalPdf({
  title: 'Consultation Report - राहुल शर्मा (PAT-2026-0001)',
  subtitle: 'डोकेदुखी आणि ताप',
  clinicLine: 'आयुष क्लिनिक | Dr. Wandhare',
  metaLine: 'Ref: TEST-1',
  confidentialityNotice: 'Confidential clinical summary.',
  sections: [
    {
      heading: 'Clinical Notes',
      lines: ['सिरदर्द, अम्लपित्त व थकान', 'Patient Name: आरव शर्मा'],
    },
  ],
});
const pdfText = pdfBuffer.toString('utf8');
assert(pdfText.startsWith('%PDF-1.4'), 'PDF output starts with valid %PDF-1.4 header');
assert(!pdfText.includes('????'), 'PDF output contains zero ???? fallback sequences for Devanagari');
assert(pdfText.toLowerCase().includes('raahula') || pdfText.toLowerCase().includes('sharma'), 'PDF transliterates Devanagari text legibly');

// 2. HTML printable report preserves full UTF-8 Devanagari & Noto Sans Devanagari
const html = buildClinicalHtml({
  title: 'Consultation Report - राहुल शर्मा',
  subtitle: 'डोकेदुखी आणि ताप',
  clinicLine: 'आयुष क्लिनिक',
  metaLine: 'Ref: TEST-1',
  confidentialityNotice: 'Confidential',
  sections: [{ heading: 'Notes', lines: ['सिरदर्द व अम्लपित्त'] }],
});
assert(html.includes('Noto Sans Devanagari'), 'HTML report loads Noto Sans Devanagari font');
assert(html.includes('राहुल शर्मा') && html.includes('डोकेदुखी आणि ताप'), 'HTML report preserves Marathi/Hindi Devanagari intact');
assert(html.includes('सिरदर्द व अम्लपित्त'), 'HTML section lines preserve Devanagari intact');

// 3. Multilingual NLP maps Hindi/Marathi clinical form terms cleanly
const mrExpanded = multilingualNlpService.expandQuery('डोकेदुखी आणि अम्लपित्त व थकवा', 'mr');
assert(mrExpanded.entities.symptoms.includes('Headache'), 'NLP maps Marathi डोकेदुखी -> Headache', mrExpanded.entities);
assert(mrExpanded.entities.symptoms.includes('Acid Peptic Gastritis'), 'NLP maps Marathi अम्लपित्त -> Acid Peptic Gastritis', mrExpanded.entities);
assert(mrExpanded.entities.symptoms.includes('Fatigue & Asthenia'), 'NLP maps Marathi थकवा -> Fatigue & Asthenia', mrExpanded.entities);

const hiExpanded = multilingualNlpService.expandQuery('सिरदर्द, एसिडिटी और जोड़ों का दर्द', 'hi');
assert(hiExpanded.entities.symptoms.includes('Headache'), 'NLP maps Hindi सिरदर्द -> Headache', hiExpanded.entities);
assert(hiExpanded.entities.symptoms.includes('Acid Peptic Gastritis'), 'NLP maps Hindi एसिडिटी -> Acid Peptic Gastritis', hiExpanded.entities);
assert(hiExpanded.entities.symptoms.includes('Articular & Joint Pain'), 'NLP maps Hindi जोड़ों का दर्द -> Articular & Joint Pain', hiExpanded.entities);

console.log(`\n📊 PHASE 2 TEST RESULTS: ${passed} PASSED, ${failed} FAILED\n`);
if (failed > 0) process.exit(1);
