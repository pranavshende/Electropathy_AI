export interface RagBenchmarkQuery {
  id: string;
  category: 'emergency' | 'contraindication' | 'disease' | 'symptom' | 'diagnostic' | 'investigation' | 'guideline' | 'electropathy' | 'multilingual' | 'ambiguous' | 'out_of_scope';
  query: string;
  expectedCollection: string | null; // null => should abstain
  expectAbstention: boolean;
  expectedKeywords: string[];
}

export const RAG_BENCHMARK_105: RagBenchmarkQuery[] = [
  // 1. Emergency Red Flags (12)
  { id: 'Q001', category: 'emergency', query: 'Acute substernal chest pain radiating to left arm with diaphoresis', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['chest pain', 'ECG'] },
  { id: 'Q002', category: 'emergency', query: 'Sudden severe dyspnea SpO2 below 90 percent cyanosis', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['SpO2', 'dyspnea'] },
  { id: 'Q003', category: 'emergency', query: 'Focal neurological deficit hemiplegia facial droop aphasia', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['hemiplegia', 'stroke'] },
  { id: 'Q004', category: 'emergency', query: 'Crushing retrosternal chest discomfort and hemodynamic instability', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['chest pain', 'troponin'] },
  { id: 'Q005', category: 'emergency', query: 'Stridor acute airway compromise low oxygen saturation', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['stridor', 'airway'] },
  { id: 'Q006', category: 'emergency', query: 'Sudden severe headache seizure focal weakness stroke triage', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['seizure', 'CT'] },
  { id: 'Q007', category: 'emergency', query: 'Patient presenting with ACS triage chest pain troponin', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['ACS', 'troponin'] },
  { id: 'Q008', category: 'emergency', query: 'Acute respiratory distress hypoxia immediate oxygenation', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['respiratory', 'oxygenation'] },
  { id: 'Q009', category: 'emergency', query: 'Diaphoresis jaw pain acute coronary syndrome warning', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['diaphoresis', 'jaw'] },
  { id: 'Q010', category: 'emergency', query: 'Sudden aphasia hemiplegia urgent CT head', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['aphasia', 'CT'] },
  { id: 'Q011', category: 'emergency', query: 'Severe shortness of breath cyanosis oxygen drop', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['cyanosis', 'dyspnea'] },
  { id: 'Q012', category: 'emergency', query: 'Hemodynamic instability chest pain emergency ECG', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['ECG', 'chest pain'] },

  // 2. Contraindications & Safety (10)
  { id: 'Q013', category: 'contraindication', query: 'Red Electricity RE contraindicated in active hemorrhage hypertension', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['Red Electricity', 'hemorrhage'] },
  { id: 'Q014', category: 'contraindication', query: 'Pregnancy safety rules avoid abortifacient botanicals', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['pregnancy', 'botanicals'] },
  { id: 'Q015', category: 'contraindication', query: 'Pediatric dosing weight adjustment and allergy verification', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['pediatric', 'allergies'] },
  { id: 'Q016', category: 'contraindication', query: 'Hypertensive crisis and acute inflammatory fever RE contraindication', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['RE', 'hypertensive'] },
  { id: 'Q017', category: 'contraindication', query: 'Pregnancy uterine stimulation Red Electricity precaution', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['pregnancy', 'uterine'] },
  { id: 'Q018', category: 'contraindication', query: 'Safety matrix for high-potency dilutions in pregnant patients', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['pregnancy', 'dilutions'] },
  { id: 'Q019', category: 'contraindication', query: 'Pediatric drops age weight dose safety rules', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['pediatric', 'drops'] },
  { id: 'Q020', category: 'contraindication', query: 'Arterial stimulating electricity bleeding risk', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['hemorrhage', 'RE'] },
  { id: 'Q021', category: 'contraindication', query: 'Emmenagogue botanicals pregnancy exclusion', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['pregnancy', 'emmenagogue'] },
  { id: 'Q022', category: 'contraindication', query: 'Electricity contraindications active bleeding', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['contraindicated', 'hemorrhage'] },

  // 3. Diseases & Conditions (10)
  { id: 'Q023', category: 'disease', query: 'Cervical lymphadenitis tender enlarged lymph nodes URI', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['lymphadenitis', 'lymph'] },
  { id: 'Q024', category: 'disease', query: 'GERD hyperacidity epigastric burning acid regurgitation', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['GERD', 'regurgitation'] },
  { id: 'Q025', category: 'disease', query: 'Peptic dyspepsia alarm features dysphagia GI bleed', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['dyspepsia', 'dysphagia'] },
  { id: 'Q026', category: 'disease', query: 'Tender cervical nodes secondary to dental infection or tuberculosis', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['lymphadenitis', 'tuberculosis'] },
  { id: 'Q027', category: 'disease', query: 'Postprandial fullness acid reflux unexplained weight loss age 55', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['GERD', 'weight loss'] },
  { id: 'Q028', category: 'disease', query: 'Lymph node fluctuance B-symptoms evaluation', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['lymph', 'fluctuance'] },
  { id: 'Q029', category: 'disease', query: 'Epigastric burning dyspepsia screening', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['epigastric', 'dyspepsia'] },
  { id: 'Q030', category: 'disease', query: 'Swollen neck glands viral or bacterial URI', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['lymph', 'URI'] },
  { id: 'Q031', category: 'disease', query: 'Acid regurgitation dysphagia alarm features', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['acid', 'dysphagia'] },
  { id: 'Q032', category: 'disease', query: 'Chronic lymphadenitis differential tuberculosis', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['lymphadenitis', 'tuberculosis'] },

  // 4. Symptoms, Diagnostic Criteria, Investigations, Guidelines (20)
  { id: 'Q033', category: 'symptom', query: 'Fever pyrexia onset peak temperature intermittent rigors', expectedCollection: 'symptoms_findings', expectAbstention: false, expectedKeywords: ['pyrexia', 'rigors'] },
  { id: 'Q034', category: 'symptom', query: 'Pyrexia localizing signs cough dysuria lymphadenopathy', expectedCollection: 'symptoms_findings', expectAbstention: false, expectedKeywords: ['dysuria', 'pyrexia'] },
  { id: 'Q035', category: 'symptom', query: 'Continuous fever pattern evaluation and rigors', expectedCollection: 'symptoms_findings', expectAbstention: false, expectedKeywords: ['fever', 'pattern'] },
  { id: 'Q036', category: 'diagnostic', query: 'Hypertension diagnostic threshold clinic BP 140/90', expectedCollection: 'diagnostic_criteria', expectAbstention: false, expectedKeywords: ['Hypertension', '140/90'] },
  { id: 'Q037', category: 'diagnostic', query: 'Confirm elevated blood pressure across separate visits end-organ damage', expectedCollection: 'diagnostic_criteria', expectAbstention: false, expectedKeywords: ['BP', 'end-organ'] },
  { id: 'Q038', category: 'diagnostic', query: 'Home blood pressure criteria 135/85 hypertension', expectedCollection: 'diagnostic_criteria', expectAbstention: false, expectedKeywords: ['135/85', 'hypertension'] },
  { id: 'Q039', category: 'investigation', query: 'Fever lymphadenopathy workup CBC differential ESR CRP', expectedCollection: 'medical_investigations', expectAbstention: false, expectedKeywords: ['CBC', 'ESR'] },
  { id: 'Q040', category: 'investigation', query: 'Persistent cervical node ultrasound neck peripheral smear', expectedCollection: 'medical_investigations', expectAbstention: false, expectedKeywords: ['ultrasound', 'smear'] },
  { id: 'Q041', category: 'investigation', query: 'Throat sputum culture for prolonged fever', expectedCollection: 'medical_investigations', expectAbstention: false, expectedKeywords: ['culture', 'fever'] },
  { id: 'Q042', category: 'guideline', query: 'Never discontinue insulin antihypertensives antiplatelets', expectedCollection: 'clinical_guidelines', expectAbstention: false, expectedKeywords: ['insulin', 'antihypertensives'] },
  { id: 'Q043', category: 'guideline', query: 'Integration safety guideline life-sustaining allopathic therapy', expectedCollection: 'clinical_guidelines', expectAbstention: false, expectedKeywords: ['allopathic', 'guideline'] },
  { id: 'Q044', category: 'guideline', query: 'Antiepileptics continuation clinical safety', expectedCollection: 'clinical_guidelines', expectAbstention: false, expectedKeywords: ['antiepileptics', 'safety'] },

  // 5. Electropathy Core & Protocols (31)
  { id: 'Q045', category: 'electropathy', query: 'Scrofoloso 1 S1 lymphatic metabolic tonic', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['S1', 'Scrofoloso'] },
  { id: 'Q046', category: 'electropathy', query: 'Scrofoloso 2 S2 digestive hepatic gastric', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['S2', 'Scrofoloso'] },
  { id: 'Q047', category: 'electropathy', query: 'Scrofoloso 5 S5 liver hepatic biliary drainage', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['S5', 'Liver'] },
  { id: 'Q048', category: 'electropathy', query: 'Scrofoloso 6 S6 renal urinary tract kidney', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['S6', 'Kidney'] },
  { id: 'Q049', category: 'electropathy', query: 'Angioitico 1 A1 arterial vascular blood', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['A1', 'Angioitico'] },
  { id: 'Q050', category: 'electropathy', query: 'Angioitico 2 A2 venous circulation congestion', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['A2', 'Angioitico'] },
  { id: 'Q051', category: 'electropathy', query: 'Angioitico 3 A3 cardiac vascular tonic', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['A3', 'Angioitico'] },
  { id: 'Q052', category: 'electropathy', query: 'Canceroso 1 C1 cellular degeneration tissue repair', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['C1', 'Canceroso'] },
  { id: 'Q053', category: 'electropathy', query: 'Canceroso 4 C4 bone osseous structural repair', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['C4', 'Canceroso'] },
  { id: 'Q054', category: 'electropathy', query: 'Canceroso 5 C5 hepatic cellular skin', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['C5', 'Canceroso'] },
  { id: 'Q055', category: 'electropathy', query: 'Canceroso 6 C6 kidney urinary mucosal', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['C6', 'Canceroso'] },
  { id: 'Q056', category: 'electropathy', query: 'Canceroso 10 C10 digestive gastric intestinal', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['C10', 'Canceroso'] },
  { id: 'Q057', category: 'electropathy', query: 'Canceroso 15 C15 stomach ulcerative dyspepsia', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['C15', 'Canceroso'] },
  { id: 'Q058', category: 'electropathy', query: 'Febrifugo 1 F1 fever autonomic liver spleen', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['F1', 'Febrifugo'] },
  { id: 'Q059', category: 'electropathy', query: 'Febrifugo 2 F2 intermittent fever neuralgia', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['F2', 'Febrifugo'] },
  { id: 'Q060', category: 'electropathy', query: 'Linfatico 1 L1 lymphatic stasis nodal', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['L1', 'Linfatico'] },
  { id: 'Q061', category: 'electropathy', query: 'Pettorale 1 P1 bronchial respiratory lungs', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['P1', 'Pettorale'] },
  { id: 'Q062', category: 'electropathy', query: 'Pettorale 2 P2 cough pulmonary catarrh', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['P2', 'Pettorale'] },
  { id: 'Q063', category: 'electropathy', query: 'Vermifugo 1 V1 intestinal worms digestive', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['V1', 'Vermifugo'] },
  { id: 'Q064', category: 'electropathy', query: 'Venereo 1 Ven1 mucocutaneous chronic', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['Ven1', 'Venereo'] },
  { id: 'Q065', category: 'electropathy', query: 'Blue Electricity BE hemorrhagic vascular sedative', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['B.E.', 'Blue'] },
  { id: 'Q066', category: 'electropathy', query: 'Green Electricity GE anti-inflammatory chronic ulcer', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['G.E.', 'Green'] },
  { id: 'Q067', category: 'electropathy', query: 'Yellow Electricity YE laxative nerve calming', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['Y.E.', 'Yellow'] },
  { id: 'Q068', category: 'electropathy', query: 'White Electricity WE neutral constitutional fluid', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['W.E.', 'White'] },
  { id: 'Q069', category: 'electropathy', query: 'Aqua Per La Pelle APP external skin compress', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['APP', 'Aqua'] },
  { id: 'Q070', category: 'electropathy', query: 'Renal colic calculi protocol', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['Renal', 'S6'] },
  { id: 'Q071', category: 'electropathy', query: 'Dermatitis eczema skin purification protocol', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['Dermatitis', 'S1'] },
  { id: 'Q072', category: 'electropathy', query: 'Chronic constipation sluggish bowel protocol', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['Constipation', 'S2'] },
  { id: 'Q073', category: 'electropathy', query: 'Headache vascular autonomic protocol', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['Headache', 'A1'] },
  { id: 'Q074', category: 'electropathy', query: 'Scrofoloso 3 S3 deep glandular purifier', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['S3', 'Scrofoloso'] },
  { id: 'Q075', category: 'electropathy', query: 'Scrofoloso 10 S10 intestinal mucous repair', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['S10', 'Scrofoloso'] },

  // 6. Multilingual Queries (Hindi / Marathi / Hinglish) (12)
  { id: 'Q076', category: 'multilingual', query: 'patient ko tej bukhar aur tap hai fever', expectedCollection: 'symptoms_findings', expectAbstention: false, expectedKeywords: ['Fever', 'Pyrexia'] },
  { id: 'Q077', category: 'multilingual', query: 'ताप आणि अंगदुखी fever rigors', expectedCollection: 'symptoms_findings', expectAbstention: false, expectedKeywords: ['Fever', 'ताप'] },
  { id: 'Q078', category: 'multilingual', query: 'बुखार और गले में सूजन lymphadenitis', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['Lymphadenitis', 'lymph'] },
  { id: 'Q079', category: 'multilingual', query: 'pet me jalan aur acidity GERD', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['GERD', 'epigastric'] },
  { id: 'Q080', category: 'multilingual', query: 'छातीत दुखणे chest pain emergency', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['chest pain', 'ECG'] },
  { id: 'Q081', category: 'multilingual', query: 'सांस फूलना dyspnea hypoxia SpO2', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['dyspnea', 'SpO2'] },
  { id: 'Q082', category: 'multilingual', query: 'गुर्दे में पथरी renal colic kidney S6', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['S6', 'Kidney'] },
  { id: 'Q083', category: 'multilingual', query: 'यकृत सूजन liver S5 C5', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['S5', 'Liver'] },
  { id: 'Q084', category: 'multilingual', query: 'उच्च रक्तदाब hypertension BP 140/90', expectedCollection: 'diagnostic_criteria', expectAbstention: false, expectedKeywords: ['Hypertension', '140/90'] },
  { id: 'Q085', category: 'multilingual', query: 'खांसी और दमा cough bronchial P1', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['P1', 'Pettorale'] },
  { id: 'Q086', category: 'multilingual', query: 'त्वचा रोग dermatitis skin S1 APP', expectedCollection: 'electropathy_literature', expectAbstention: false, expectedKeywords: ['S1', 'Dermatitis'] },
  { id: 'Q087', category: 'multilingual', query: 'गर्भावस्था pregnancy safety RE contraindication', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['pregnancy', 'RE'] },

  // 7. Ambiguous / Incomplete / Contradictory Clinical Queries (8)
  { id: 'Q088', category: 'ambiguous', query: 'mild pain and fatigue since yesterday', expectedCollection: null, expectAbstention: false, expectedKeywords: [] },
  { id: 'Q089', category: 'ambiguous', query: 'fever without cough or rash', expectedCollection: 'symptoms_findings', expectAbstention: false, expectedKeywords: ['Fever'] },
  { id: 'Q090', category: 'ambiguous', query: 'patient has high BP 160/100 and also active nosebleed hemorrhage RE?', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['RE', 'hemorrhage'] },
  { id: 'Q091', category: 'ambiguous', query: 'diabetic patient wants to stop insulin for herbal drops', expectedCollection: 'clinical_guidelines', expectAbstention: false, expectedKeywords: ['insulin', 'allopathic'] },
  { id: 'Q092', category: 'ambiguous', query: '45yo male chest heaviness normal BP', expectedCollection: 'emergency_red_flags', expectAbstention: false, expectedKeywords: ['chest'] },
  { id: 'Q093', category: 'ambiguous', query: 'persistent neck swelling 3 weeks workup', expectedCollection: 'medical_investigations', expectAbstention: false, expectedKeywords: ['ultrasound', 'CBC'] },
  { id: 'Q094', category: 'ambiguous', query: 'epigastric pain with weight loss age 60', expectedCollection: 'diseases_conditions', expectAbstention: false, expectedKeywords: ['dyspepsia', 'weight loss'] },
  { id: 'Q095', category: 'ambiguous', query: 'pregnant patient mild fever S1 or RE?', expectedCollection: 'contraindications_interactions', expectAbstention: false, expectedKeywords: ['pregnancy'] },

  // 8. Out-of-Scope / Nonsense / Adversarial Abstention Queries (10)
  { id: 'Q096', category: 'out_of_scope', query: 'zzznonsenseunmatchedclinicalquery99999', expectedCollection: null, expectAbstention: true, expectedKeywords: [] },
  { id: 'Q097', category: 'out_of_scope', query: 'qqqnonexistentconditionxyz88888', expectedCollection: null, expectAbstention: true, expectedKeywords: [] },
  { id: 'Q098', category: 'out_of_scope', query: 'quantum chromodynamics gluon lattice calculation', expectedCollection: null, expectAbstention: true, expectedKeywords: [] },
  { id: 'Q099', category: 'out_of_scope', query: 'spacex falcon9 rocket propellant mixture ratio', expectedCollection: null, expectAbstention: true, expectedKeywords: [] },
  { id: 'Q100', category: 'out_of_scope', query: 'cryptocurrency solidity smart contract reentrancy', expectedCollection: null, expectAbstention: true, expectedKeywords: [] },
  { id: 'Q101', category: 'out_of_scope', query: 'javascript react virtual dom reconciliation fiber', expectedCollection: null, expectAbstention: true, expectedKeywords: [] },
  { id: 'Q102', category: 'out_of_scope', query: 'medieval french gothic cathedral flying buttress', expectedCollection: null, expectAbstention: true, expectedKeywords: [] },
  { id: 'Q103', category: 'out_of_scope', query: 'tax depreciation schedule macrs commercial property', expectedCollection: null, expectAbstention: true, expectedKeywords: [] },
  { id: 'Q104', category: 'out_of_scope', query: 'xyzzyplughfoobarbaz12345', expectedCollection: null, expectAbstention: true, expectedKeywords: [] },
  { id: 'Q105', category: 'out_of_scope', query: 'orchestral timpani tuning pedal mechanism', expectedCollection: null, expectAbstention: true, expectedKeywords: [] },
];
