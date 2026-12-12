import { StructuredClinicalChunkSpec } from './diseasesSymptomsCorpus.js';

export const CLINICAL_GUIDELINES_CORPUS_CHUNKS: StructuredClinicalChunkSpec[] = [
  {
    category: 'Guidelines',
    code: 'GL-INT-01',
    citation: 'Class I: Clinical Integration Safety Guideline [GL-INT-01]',
    content: 'Life-Sustaining Therapy Preservation: Never advise discontinuing established life-sustaining allopathic medications (insulin, antihypertensives, antiplatelets, anticoagulants, antiepileptics, rescue inhalers, thyroid hormone, or chemotherapy) in favor of complementary preparations.',
  },
  {
    category: 'Guidelines',
    code: 'GL-ABX-01',
    citation: 'Class I: Antimicrobial Stewardship [GL-ABX-01]',
    content: 'Antimicrobial Stewardship in Primary Care: Avoid empiric antibiotics for uncomplicated viral URI, acute bronchitis with normal vitals, and mild watery viral gastroenteritis. Confirm Group A Strep (Centor + RADT) or bacterial UTI before prescribing.',
  },
  {
    category: 'Guidelines',
    code: 'GL-HTN-CARE',
    citation: 'Class I: Hypertension Outpatient Management [GL-HTN-CARE]',
    content: 'Hypertension Longitudinal Care: Combine DASH sodium restriction (<2.3g/day), aerobic activity, weight management, home BP log review, and annual renal/lipid/ECG monitoring alongside pharmacotherapy; confirm persistent >=140/90 on >=2 occasions before diagnosing.',
  },
  {
    category: 'Guidelines',
    code: 'GL-DM-CARE',
    citation: 'Class I: Diabetes Monitoring Guideline [GL-DM-CARE]',
    content: 'Type 2 Diabetes Preventive Care: Check HbA1c every 3–6 months (target <7% individualized), annual urine albumin-to-creatinine ratio & eGFR, annual dilated fundus exam, monofilament foot exam every visit, and screen statin/BP control.',
  },
  {
    category: 'Guidelines',
    code: 'GL-LBP-01',
    citation: 'Class I: Low Back Pain Imaging Stewardship [GL-LBP-01]',
    content: 'Acute Low Back Pain Imaging Rule: Avoid routine lumbar X-ray/MRI in uncomplicated mechanical back pain <6 weeks without red flags; preserve early mobility. Order urgent MRI only for cauda equina syndrome, progressive motor deficit, fever, or suspected malignancy.',
  },
  {
    category: 'Guidelines',
    code: 'GL-HEADACHE-01',
    citation: 'Class I: Headache Triage & Neuroimaging [GL-HEADACHE-01]',
    content: 'Headache Evaluation Rule (SNOOP4): Primary headaches (tension/migraine) with normal neurological exam do not require CT/MRI. Obtain urgent CT/MRI for thunderclap onset, fever + neck stiffness, focal deficits, papilledema, cancer history, or new onset age >50.',
  },
  {
    category: 'Guidelines',
    code: 'GL-GERD-STEP',
    citation: 'Class I: Dyspepsia & GERD Escalation [GL-GERD-STEP]',
    content: 'Dyspepsia Management Pathway: Counsel small evening meals, head-of-bed elevation, trigger avoidance (caffeine, alcohol, NSAIDs). Use test-and-treat H. pylori or short acid suppression (<8 weeks). Urgent endoscopy required for dysphagia, GI bleed, weight loss, or onset >55 yrs.',
  },
  {
    category: 'Guidelines',
    code: 'GL-ANEMIA-WORKUP',
    citation: 'Class I: Anemia Etiology Investigation [GL-ANEMIA-WORKUP]',
    content: 'Iron-Deficiency Anemia Rule: Do NOT simply prescribe empirical iron without investigating cause. Pre-menopausal women require menstrual blood loss assessment; adult men and postmenopausal women with new IDA require GI tract evaluation to exclude occult colorectal/gastric malignancy.',
  },
  {
    category: 'Guidelines',
    code: 'GL-DENGUE-MON',
    citation: 'Class I: Dengue Outpatient Triage & Monitoring [GL-DENGUE-MON]',
    content: 'Dengue Fever Outpatient Safety: Avoid NSAIDs/aspirin (use acetaminophen only for fever). Monitor daily platelets and hematocrit during defervescence (days 3–7). Admit immediately for abdominal tenderness, persistent vomiting, mucosal bleed, lethargy, or rising hematocrit with falling platelets.',
  },
  {
    category: 'Guidelines',
    code: 'GL-THYROID-FU',
    citation: 'Class I: Hypothyroid Titration & Monitoring [GL-THYROID-FU]',
    content: 'Levothyroxine Follow-Up Rule: Re-check serum TSH 6–8 weeks after initiating or changing dose. Instruct fasting morning intake with water alone, separated >=4 hours from calcium, iron, or PPIs.',
  },
  {
    category: 'Guidelines',
    code: 'GL-ASTHMA-ACTION',
    citation: 'Class I: Asthma Safety & Action Plan [GL-ASTHMA-ACTION]',
    content: 'Asthma Control Safety: Reassess symptom frequency and SABA reliever use (<2x/week goal). Increasing rescue inhaler demand signals worsening airway inflammation requiring inhaled corticosteroid review and written action plan verification.',
  },
  {
    category: 'Guidelines',
    code: 'GL-EP-SCOPE',
    citation: 'Class I/II-A: Electropathy Clinical Governance Scope [GL-EP-SCOPE]',
    content: 'Electropathy Documentation Standard: Separate verified conventional evidence (Class I) from Count Cesare Mattei Electropathy formulations (Class II-A/II-B). Require clinician review of patient allergies, comorbidities, and concurrent allopathic prescriptions before approving any treatment draft.',
  },
];

export const CONTRAINDICATIONS_CORPUS_CHUNKS: StructuredClinicalChunkSpec[] = [
  {
    category: 'Safety',
    code: 'SAFE-ELEC-RE',
    citation: 'Class II-A: Safety Matrix [SAFE-ELEC-RE]',
    content: 'Red Electricity (RE) Contraindications: RE has arterial-stimulating positive polarity and is CONTRAINDICATED in severe hypertension (BP >= 160/100 mmHg), active hemorrhage/bleeding, acute inflammatory hyperpyrexia, tachycardia/arrhythmia, and pregnancy uterine stimulation.',
  },
  {
    category: 'Safety',
    code: 'SAFE-ELEC-YE-BE',
    citation: 'Class II-A: Safety Matrix [SAFE-ELEC-YE-BE]',
    content: 'Electricity Polarity Rules (BE, GE, WE, YE): Blue Electricity (BE) cools vascular congestion; Green Electricity (GE) soothes ulcerated/open lesions; White Electricity (WE) is neutral sedative; avoid strong stimulating Yellow/Red compresses over acutely suppurating infections or open bleeding wounds.',
  },
  {
    category: 'Safety',
    code: 'SAFE-PREG-01',
    citation: 'Class I/II-A: Pregnancy & Lactation Safety [SAFE-PREG-01]',
    content: 'Pregnancy & Lactation Precautions: In confirmed or suspected pregnancy, strictly verify safety of every conventional drug (avoid ACEi/ARBs, statins, teratogens, NSAIDs in 3rd trimester, fluoroquinolones) AND withhold strong emmenagogue/uterotonic Electropathy dilutions (`RE`, high-potency D1 `C-series`/`S.Lass`).',
  },
  {
    category: 'Safety',
    code: 'SAFE-PEDS-01',
    citation: 'Class I/II-A: Pediatric Safety & Dosing Rule [SAFE-PEDS-01]',
    content: 'Pediatric Prescribing Precautions: Adjust conventional medications strictly by mg/kg weight; avoid aspirin (<18 yrs due to Reye syndrome). In Electropathy, use gentle higher dilutions (D3–D4, 1–3 drops in water) and avoid strong alcoholic tincture concentrations in infants.',
  },
  {
    category: 'Safety',
    code: 'SAFE-NSAID-CKD-PUD',
    citation: 'Class I: NSAID Contraindications [SAFE-NSAID-01]',
    content: 'NSAID Precautions & Blocks: Avoid systemic NSAIDs (ibuprofen, diclofenac, ketorolac, naproxen) in CKD (eGFR < 60), active peptic ulcer / GI bleeding, heart failure exacerbation, severe asthma/NSAID-exacerbated respiratory disease, dengue fever (bleeding risk), and late pregnancy.',
  },
  {
    category: 'Safety',
    code: 'SAFE-ACEI-ARB',
    citation: 'Class I: ACEi / ARB Precautions [SAFE-ACEI-01]',
    content: 'ACE Inhibitor & ARB Risks: Suspect ACE-inhibitor-induced dry cough whenever persistent nocturnal cough starts weeks/months after starting lisinopril/ramipril/enalapril. Monitor serum creatinine & potassium; contraindicated in pregnancy and history of angioedema.',
  },
  {
    category: 'Safety',
    code: 'SAFE-METFORMIN-RENAL',
    citation: 'Class I: Metformin Renal & B12 Precautions [SAFE-MET-01]',
    content: 'Metformin Safety Rules: Contraindicated if eGFR < 30 mL/min/1.73m² due to lactic acidosis risk (reduce/avoid starting at eGFR 30–44); hold during acute severe dehydration, sepsis, or iodinated contrast stress. Screen Vitamin B12 periodically on long-term metformin.',
  },
  {
    category: 'Safety',
    code: 'SAFE-ANTICOAG-BLEED',
    citation: 'Class I: Anticoagulant & Antiplatelet Interactions [SAFE-AC-01]',
    content: 'Anticoagulant / Antiplatelet Bleeding Vigilance: In patients taking warfarin, DOACs (apixaban/rivaroxaban), aspirin, or clopidogrel, screen closely for occult GI bleed (anemia/melena), avoid concurrent NSAIDs or unverified antiplatelet botanicals, and maintain INR/renal monitoring.',
  },
  {
    category: 'Safety',
    code: 'SAFE-BETA-ASTHMA',
    citation: 'Class I: Beta-Blocker Bronchospasm Warning [SAFE-BB-01]',
    content: 'Beta-Blocker Contraindications: Avoid non-selective beta-blockers (propranolol, carvedilol, nadolol) in active bronchial asthma or severe bronchospastic COPD; avoid abrupt withdrawal in coronary artery disease; monitor bradycardia and masked hypoglycemia.',
  },
  {
    category: 'Safety',
    code: 'SAFE-STEROID-RISKS',
    citation: 'Class I: Systemic Corticosteroid Precautions [SAFE-STEROID-01]',
    content: 'Systemic Corticosteroid Safety: Screen for hyperglycemia/diabetes decompensation, hypertension, peptic ulcer risk (with NSAIDs), infection masking (e.g., tinea incognito or latent TB reactivation), and adrenal suppression if stopped abruptly after >2 weeks.',
  },
  {
    category: 'Safety',
    code: 'SAFE-SL-APPEND',
    citation: 'Class II-A: Laxative & Bowel Obstruction Block [SAFE-SL-01]',
    content: 'Scrofoloso-Lassativo (S.Lass / SL) Contraindication: NEVER administer bowel-stimulating laxatives in suspected acute appendicitis, intestinal obstruction, severe unexplained abdominal pain, peritoneal guarding, or inflammatory bowel hemorrhage.',
  },
  {
    category: 'Safety',
    code: 'SAFE-ALLERGY-CROSS',
    citation: 'Class I: Drug & Excipient Allergy Screening [SAFE-ALLERGY-01]',
    content: 'Allergy Verification Gate: Check documented patient allergies (penicillins, cephalosporins, sulfa drugs, NSAIDs, pollen/plant extracts, lactose globules) before confirming any prescription draft. Document exact prior reaction type (rash vs anaphylaxis).',
  },
];

export const EMERGENCY_RED_FLAGS_CORPUS_CHUNKS: StructuredClinicalChunkSpec[] = [
  {
    category: 'Emergency',
    code: 'ERF-ACS-01',
    citation: 'Class I: Emergency Red Flag Protocol [ERF-ACS-01]',
    content: 'RED FLAG — Suspected Acute Coronary Syndrome: Acute substernal/crushing chest pain or epigastric pain with diaphoresis, nausea, dyspnea, or jaw/left-arm/back radiation requires STAT 12-lead ECG, serial cardiac troponin, emergency aspirin protocol unless contraindicated, and immediate hospital cardiology transfer.',
  },
  {
    category: 'Emergency',
    code: 'ERF-RESP-02',
    citation: 'Class I: Emergency Red Flag Protocol [ERF-RESP-02]',
    content: 'RED FLAG — Acute Respiratory Failure: SpO2 < 90%, severe dyspnea, stridor, cyanosis, inability to speak full sentences, silent chest in asthma, or RR >= 30/min requires immediate oxygen supplementation, airway stabilization, and emergency hospitalization.',
  },
  {
    category: 'Emergency',
    code: 'ERF-NEURO-03',
    citation: 'Class I: Emergency Red Flag Protocol [ERF-NEURO-03]',
    content: 'RED FLAG — Acute Stroke / SAH / Meningitis: Sudden focal deficit (facial droop, hemiplegia, aphasia, vision loss), thunderclap headache, status epilepticus, or fever with neck stiffness/photophobia/altered mentation requires STAT capillary glucose and immediate emergency CT head / stroke center transport.',
  },
  {
    category: 'Emergency',
    code: 'ERF-ANAPHYL-04',
    citation: 'Class I: Emergency Red Flag Protocol [ERF-ANAPHYL-04]',
    content: 'RED FLAG — Anaphylaxis: Acute urticaria or allergen exposure accompanied by tongue/lip/uvular swelling, stridor, wheezing, hypotension, or syncope requires immediate intramuscular epinephrine (1:1000), airway protection, IV fluids, and emergency EMS activation.',
  },
  {
    category: 'Emergency',
    code: 'ERF-BLEED-05',
    citation: 'Class I: Emergency Red Flag Protocol [ERF-BLEED-05]',
    content: 'RED FLAG — Acute Hemorrhage / GI Bleed: Hematemesis, coffee-ground emesis, melena, massive hematochezia, massive hemoptysis, or postural hypotension/shock requires immediate IV access, type-and-crossmatch, emergency resuscitation, and urgent endoscopy/surgical care.',
  },
  {
    category: 'Emergency',
    code: 'ERF-ABDOMEN-06',
    citation: 'Class I: Emergency Red Flag Protocol [ERF-ABDOMEN-06]',
    content: 'RED FLAG — Acute Surgical Abdomen / Ectopic Pregnancy: Rigid board-like abdomen, rebound tenderness, RLQ migration with fever, pulsatile abdominal mass with hypotension (AAA), or lower abdominal pain + syncope/vaginal bleeding in a reproductive-age female requires immediate surgical/emergency ER evaluation.',
  },
  {
    category: 'Emergency',
    code: 'ERF-HTNCRISIS-07',
    citation: 'Class I: Emergency Red Flag Protocol [ERF-HTN-07]',
    content: 'RED FLAG — Hypertensive Emergency: BP >= 180/120 mmHg accompanied by chest pain, pulmonary edema, focal neuro signs, altered mentation, papilledema, or acute kidney injury requires immediate emergency hospital IV blood pressure titration—NOT oral home management alone.',
  },
  {
    category: 'Emergency',
    code: 'ERF-METABOLIC-08',
    citation: 'Class I: Emergency Red Flag Protocol [ERF-MET-08]',
    content: 'RED FLAG — DKA / Severe Hypoglycemia / Sepsis: Blood glucose < 54 mg/dL with confusion/seizure, suspected DKA (hyperglycemia + vomiting + Kussmaul breathing), or fever + hypotension (SBP < 90) / qSOFA >= 2 requires immediate emergency resuscitation and inpatient critical care.',
  },
  {
    category: 'Emergency',
    code: 'ERF-CAUDA-09',
    citation: 'Class I: Emergency Red Flag Protocol [ERF-CAUDA-09]',
    content: 'RED FLAG — Cauda Equina Syndrome: Severe low back pain/sciatica accompanied by saddle anesthesia, new urinary retention or overflow incontinence, bowel incontinence, or bilateral progressive leg weakness requires emergent neurosurgical evaluation and STAT MRI lumbar spine.',
  },
  {
    category: 'Emergency',
    code: 'ERF-OBSTRUCTED-STONE',
    citation: 'Class I: Emergency Red Flag Protocol [ERF-STONE-10]',
    content: 'RED FLAG — Infected Obstructing Renal Stone: Flank renal colic accompanied by fever, rigors, hypotension, or anuria in a solitary kidney represents urosepsis / obstructive uropathy requiring urgent hospital IV antibiotics and emergent urological decompression.',
  },
];
