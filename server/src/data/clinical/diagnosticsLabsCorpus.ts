import { StructuredClinicalChunkSpec } from './diseasesSymptomsCorpus.js';

/**
 * Curated Diagnostic Criteria & Medical Investigations Corpus (Class I Evidence-Based)
 */
export const DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS: StructuredClinicalChunkSpec[] = [
  {
    category: 'DiagnosticCriteria',
    code: 'DX-HTN-01',
    citation: 'Class I: ACC/AHA Hypertension Criteria [DX-HTN-01]',
    content: 'Hypertension Classification: Normal <120/<80 mmHg; Elevated 120–129/<80; Stage 1 HTN 130–139 or 80–89; Stage 2 HTN >=140 or >=90 across >=2 readings on >=2 visits. Hypertensive Urgency/Crisis >=180/>=120 mmHg (emergency if end-organ damage).',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-DM-01',
    citation: 'Class I: ADA Diabetes Criteria [DX-DM-01]',
    content: 'Diabetes Mellitus Diagnosis: HbA1c >= 6.5% OR Fasting Plasma Glucose >= 126 mg/dL (>=8h fast) OR 2-hr 75g OGTT >= 200 mg/dL OR Random PG >= 200 mg/dL with classic hyperglycemic symptoms. Prediabetes: HbA1c 5.7–6.4% or FPG 100–125 mg/dL.',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-ANEMIA-01',
    citation: 'Class I: WHO Anemia & MCV Criteria [DX-ANEMIA-01]',
    content: 'Anemia Diagnostic Thresholds: Hb < 13.0 g/dL (adult males), < 12.0 g/dL (non-pregnant females), < 11.0 g/dL (pregnancy). Classify by MCV: Microcytic <80 fL (Iron deficiency, Thalassemia, ACD); Normocytic 80–100 fL; Macrocytic >100 fL (B12/Folate, liver disease, hypothyroidism).',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-THYROID-01',
    citation: 'Class I: Thyroid Function Criteria [DX-THYROID-01]',
    content: 'Thyroid Disorder Criteria: Primary Hypothyroidism = elevated TSH (>4.5 mIU/L) + low Free T4; Subclinical Hypothyroidism = elevated TSH + normal Free T4. Primary Hyperthyroidism = suppressed TSH (<0.4 mIU/L) + elevated Free T4 or Free T3.',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-CKD-01',
    citation: 'Class I: KDIGO CKD Criteria [DX-CKD-01]',
    content: 'Chronic Kidney Disease (CKD) Criteria: eGFR < 60 mL/min/1.73m² OR markers of kidney damage (albuminuria >= 30 mg/g creatinine, abnormal sediment/imaging) persisting for >= 3 months. Stage G3a: 45–59, G3b: 30–44, G4: 15–29, G5: <15.',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-ASTHMA-01',
    citation: 'Class I: GINA Asthma Diagnostic Criteria [DX-ASTHMA-01]',
    content: 'Asthma Diagnostic Confirmation: History of variable respiratory symptoms (wheeze, SOB, chest tightness, cough) PLUS variable expiratory airflow limitation on spirometry: post-bronchodilator FEV1 increase >= 12% and >= 200 mL.',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-COPD-01',
    citation: 'Class I: GOLD COPD Criteria [DX-COPD-01]',
    content: 'COPD Diagnostic Confirmation: Persistent respiratory symptoms + exposure history PLUS post-bronchodilator spirometry FEV1/FVC ratio < 0.70 (non-fully reversible airflow obstruction).',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-LIPID-01',
    citation: 'Class I: Lipid Risk Thresholds [DX-LIPID-01]',
    content: 'Dyslipidemia Evaluation Cutoffs: Desirable Total Cholesterol <200 mg/dL, Optimal LDL <100 mg/dL (<70 mg/dL in ASCVD/high-risk diabetes), Triglycerides normal <150 mg/dL (pancreatitis risk if >500 mg/dL), Low HDL <40 mg/dL men / <50 mg/dL women.',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-MIGRAINE-01',
    citation: 'Class I: ICHD-3 Migraine Criteria [DX-MIGRAINE-01]',
    content: 'Migraine Without Aura (ICHD-3): >=5 attacks lasting 4–72 hours with >=2 features (unilateral, pulsating, moderate-severe, aggravated by activity) AND >=1 associated feature (nausea/vomiting OR photophobia + phonophobia).',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-SEPSIS-01',
    citation: 'Class I: Sepsis & qSOFA Screening [DX-SEPSIS-01]',
    content: 'Sepsis Screening Criteria: Suspected infection + qSOFA >= 2 (Respiratory rate >= 22/min, Altered mentation GCS < 15, Systolic BP <= 100 mmHg) requires immediate emergency hospital sepsis bundle.',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-DVT-WELLS',
    citation: 'Class I: Wells DVT Clinical Probability [DX-DVT-WELLS]',
    content: 'Wells DVT Score Cues: +1 each for active cancer, paralysis/immobilization, bedridden >3d/major surgery, localized tenderness, entire leg swollen, calf >3cm larger than opposite, pitting edema, collateral superficial veins; -2 if alternative diagnosis equally likely. Score >=2 -> urgent compression ultrasound.',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-STREP-CENTOR',
    citation: 'Class I: Modified Centor Criteria [DX-STREP-CENTOR]',
    content: 'Modified Centor Score (GABHS Pharyngitis): +1 each for tonsillar exudates, tender anterior cervical nodes, fever history, absence of cough; +1 age 3–14, -1 age >=45. Score 0–1 low risk (no antibiotic); >=2 consider RADT/throat culture before antibiotics.',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-HYPOGLYC-01',
    citation: 'Class I: Whipple Triad Hypoglycemia [DX-HYPOGLYC-01]',
    content: 'Hypoglycemia Classification: Level 1 alerts <70 mg/dL; Level 2 clinically significant <54 mg/dL; Level 3 severe = altered mental/physical status requiring assistance regardless of glucose level.',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-RA-01',
    citation: 'Class I: Inflammatory Arthritis Differentiation [DX-RA-01]',
    content: 'Inflammatory vs Mechanical Arthritis: Inflammatory (RA) features symmetric small joints, morning stiffness >60 min, elevated ESR/CRP, positive RF/anti-CCP. Mechanical (OA) features asymmetric weight-bearing joints, stiffness <30 min, normal inflammatory markers.',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-PCOS-01',
    citation: 'Class I: Rotterdam PCOS Criteria [DX-PCOS-01]',
    content: 'PCOS Diagnosis (Rotterdam — 2 of 3 after excluding thyroid/prolactin/CAH): (1) Oligo- or anovulation, (2) Clinical or biochemical hyperandrogenism, (3) Polycystic ovaries on ultrasound.',
  },
  {
    category: 'DiagnosticCriteria',
    code: 'DX-CURB65-01',
    citation: 'Class I: CURB-65 Pneumonia Severity [DX-CURB65-01]',
    content: 'CURB-65 CAP Severity Score (+1 each): Confusion, BUN > 19 mg/dL (7 mmol/L), Respiratory rate >= 30, BP < 90/60 mmHg, Age >= 65. Score 0–1 outpatient; 2 consider inpatient/close monitoring; >=3 hospital/ICU evaluation.',
  },
];

export const INVESTIGATIONS_CORPUS_CHUNKS: StructuredClinicalChunkSpec[] = [
  {
    category: 'Investigations',
    code: 'INV-CBC-01',
    citation: 'Class I: Complete Blood Count Interpretation [INV-CBC-01]',
    content: 'CBC Core Interpretation: Hemoglobin (M 13.5–17.5, F 12–15.5 g/dL), WBC (4,000–11,000/µL; neutrophilia suggests bacterial infection/stress; lymphocytosis viral; eosinophilia allergy/parasites), Platelets (150,000–450,000/µL; <50k bleeding risk, <20k critical).',
  },
  {
    category: 'Investigations',
    code: 'INV-IRON-01',
    citation: 'Class I: Iron Panel Interpretation [INV-IRON-01]',
    content: 'Iron Studies: Serum Ferritin (15–200 ng/mL; <30 confirms iron deficiency, though ferritin rises as an acute-phase reactant in inflammation), Serum Iron low + TIBC high in IDA vs TIBC low in anemia of chronic disease.',
  },
  {
    category: 'Investigations',
    code: 'INV-B12-01',
    citation: 'Class I: Vitamin B12 & Folate Testing [INV-B12-01]',
    content: 'Vitamin B12 & Folate: Serum B12 < 200 pg/mL deficient (200–300 borderline, verify with methylmalonic acid). Folate < 2–4 ng/mL deficient. Always exclude B12 deficiency before giving high-dose folic acid to avoid masking neurological damage.',
  },
  {
    category: 'Investigations',
    code: 'INV-HBA1C-01',
    citation: 'Class I: Glycemic Labs Interpretation [INV-HBA1C-01]',
    content: 'HbA1c & Fasting Glucose: Normal HbA1c <5.7%, Prediabetes 5.7–6.4%, Diabetes >=6.5%; typical target <7.0% in non-pregnant adults. Note: HbA1c is unreliable in severe anemia, hemolysis, recent transfusion, or hemoglobinopathies.',
  },
  {
    category: 'Investigations',
    code: 'INV-KFT-01',
    citation: 'Class I: Kidney Function & Electrolytes [INV-KFT-01]',
    content: 'Renal Function & Electrolytes: Serum Creatinine (0.6–1.3 mg/dL), BUN (7–20 mg/dL), Na+ (135–145 mEq/L), K+ (3.5–5.0 mEq/L; >5.5 urgent ECG check, >6.0 medical emergency). High BUN:Cr ratio (>20:1) suggests prerenal dehydration or upper GI bleed.',
  },
  {
    category: 'Investigations',
    code: 'INV-LFT-01',
    citation: 'Class I: Liver Function Panel Interpretation [INV-LFT-01]',
    content: 'Liver Panel Patterns: Hepatocellular injury -> marked AST/ALT elevation (AST:ALT >=2:1 classic alcohol; very high >1000 ischemic/acetaminophen/acute viral). Cholestatic pattern -> marked ALP + GGT + direct bilirubin rise (biliary obstruction). Albumin & INR measure true hepatic synthetic function.',
  },
  {
    category: 'Investigations',
    code: 'INV-TSH-01',
    citation: 'Class I: Thyroid Lab Interpretation [INV-TSH-01]',
    content: 'TSH (0.4–4.5 mIU/L) & Free T4 (0.8–1.8 ng/dL): TSH is the most sensitive initial screen for primary thyroid dysfunction. Order Free T3 when TSH is suppressed and Free T4 is normal (T3 toxicosis). Order anti-TPO for Hashimoto confirmation.',
  },
  {
    category: 'Investigations',
    code: 'INV-UA-01',
    citation: 'Class I: Urinalysis Interpretation [INV-UA-01]',
    content: 'Urinalysis Cues: Nitrites + Leukocyte Esterase indicate bacterial UTI. Microhematuria (>=3 RBC/HPF) requires checking UTI, stones, glomerulonephritis (RBC casts/dysmorphic RBCs), or urologic malignancy screening.',
  },
  {
    category: 'Investigations',
    code: 'INV-INFLAM-01',
    citation: 'Class I: ESR & CRP Interpretation [INV-INFLAM-01]',
    content: 'Inflammatory Markers: CRP (<5–10 mg/L) rises and falls rapidly (6–48h) with acute infection/inflammation. ESR rises slower and correlates with chronic autoimmune states, osteomyelitis, TB, polymyalgia rheumatica, or anemia.',
  },
  {
    category: 'Investigations',
    code: 'INV-CARDIAC-01',
    citation: 'Class I: ECG & Troponin Workup [INV-CARDIAC-01]',
    content: 'Acute Cardiac Workup: Obtain 12-lead ECG immediately for chest pain, syncope, or unexplained dyspnea. Serial troponins at 0h and 3h detect myocardial injury; normal initial single troponin within <3h of pain onset does NOT rule out NSTEMI.',
  },
  {
    category: 'Investigations',
    code: 'INV-DDIMER-01',
    citation: 'Class I: D-Dimer Usage & Pitfalls [INV-DDIMER-01]',
    content: 'D-Dimer Clinical Rule: High negative predictive value ONLY in low/intermediate pretest probability (Wells score) to rule out DVT/PE. Positive D-dimer is nonspecific (elevated in pregnancy, surgery, infection, cancer) and must NEVER be ordered to rule in VTE when pretest risk is high.',
  },
  {
    category: 'Investigations',
    code: 'INV-CXR-01',
    citation: 'Class I: Chest X-Ray Indications [INV-CXR-01]',
    content: 'Chest X-Ray Indications: Suspected pneumonia (abnormal vitals/focal lung findings), cough >3 weeks (rule out TB/mass), hemoptysis, suspected heart failure, pneumothorax, or unexplained chest pain/dyspnea.',
  },
  {
    category: 'Investigations',
    code: 'INV-USG-ABD',
    citation: 'Class I: Abdominal & Pelvic Ultrasound [INV-USG-ABD]',
    content: 'Ultrasound Indications: RUQ abdominal USG is first-line for gallstones, acute cholecystitis, hepatic steatosis, and biliary dilatation. KUB USG screens hydronephrosis/post-void residual without radiation.',
  },
  {
    category: 'Investigations',
    code: 'INV-STOOL-01',
    citation: 'Class I: Stool Tests & Calprotectin [INV-STOOL-01]',
    content: 'Stool Investigations: Stool occult blood/FIT screens colorectal bleeding; fecal calprotectin differentiates inflammatory bowel disease (elevated) from functional IBS (normal); ova/parasites or culture reserved for persistent/bloody diarrhea or travel exposure.',
  },
  {
    category: 'Investigations',
    code: 'INV-VITD-CA',
    citation: 'Class I: Vitamin D, Calcium & Bone Workup [INV-VITD-CA]',
    content: 'Bone & Mineral Labs: 25-OH Vitamin D (<20 ng/mL deficient, 20–29 insufficient, 30–100 optimal); Serum Calcium (8.5–10.5 mg/dL, correct for low albumin). Elevated calcium (>10.5) requires PTH check (hyperparathyroidism vs malignancy).',
  },
  {
    category: 'Investigations',
    code: 'INV-HPYLORI-01',
    citation: 'Class I: H. pylori Testing Rules [INV-HPYLORI-01]',
    content: 'H. pylori Stool Antigen / Urea Breath Test: Preferred active-infection diagnostics over IgG serology. Hold PPIs for >=2 weeks and antibiotics/bismuth >=4 weeks before testing to avoid false-negative results.',
  },
  {
    category: 'Investigations',
    code: 'INV-FEVER-01',
    citation: 'Class I: Fever Workup Protocol [INV-FEVER-01]',
    content: 'Acute vs Persistent Fever Workup: CBC, ESR/CRP, Malaria smear/RDT in endemic regions, Dengue NS1 (<5d) or IgM (>5d), Urinalysis. If >7–14 days add blood cultures, CXR, LFTs, TB evaluation.',
  },
  {
    category: 'Investigations',
    code: 'INV-VITALS-01',
    citation: 'Class I: Clinical Vital Signs Reference [INV-VITALS-01]',
    content: 'Adult Normal Vitals & Flags: BP <120/<80 (Alert >=140/90; Crisis >=180/120 or SBP <90), HR 60–100 bpm (Tachycardia >100, Bradycardia <50 symptomatic), RR 12–20/min (Distress >=24), Temp 36.5–37.5°C (>38.3°C febrile), SpO2 >=95% (<92% hypoxic alert, <90% emergency).',
  },
];
