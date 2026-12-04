/**
 * Google Apps Script: Auto-create ElectropathyAI Clinic Requirements Google Form
 *
 * HOW TO USE (Takes 30 seconds):
 * 1. Open your browser and go to: https://script.new (Make sure you are logged into Google)
 * 2. Delete any code in the editor, and paste this ENTIRE script.
 * 3. Click the "Save" icon (Floppy disk) or press Ctrl+S.
 * 4. Click the "Run" button at the top.
 * 5. Grant Google permissions when prompted (Click "Review permissions" -> select your Google account -> "Advanced" -> "Go to Untitled project (unsafe)" -> "Allow").
 * 6. The Execution Log at the bottom will print the EDIT URL and the SHAREABLE LINK for your client!
 */

function createElectropathyRequirementsForm() {
  const formTitle = "ElectropathyAI (v2026 Engine) - Clinic Branding & Clinical Accuracy Questionnaire";
  const formDescription = 
    "Dear Doctor / Clinic Partner,\n\n" +
    "This questionnaire will help us personalize the ElectropathyAI web platform to your clinic's brand, " +
    "configure the doctor admin portal, and calibrate the AI engine with your verified treatment protocols " +
    "and dilution dynamics for maximum clinical accuracy.\n\n" +
    "Time required: ~10-15 minutes. Thank you for your clinical guidance!";

  const form = FormApp.create(formTitle);
  form.setDescription(formDescription);
  form.setCollectEmail(true);
  form.setProgressBar(true);

  // ==============================================================
  // SECTION 1: CLINIC BRANDING, IDENTITY & CONTACT DETAILS
  // ==============================================================
  form.addPageBreakItem().setTitle("Part 1: Clinic Branding & Identity").setHelpText("Details for clinic branding, navbar, and official prescription headers.");

  form.addTextItem()
    .setTitle("1. Official Clinic / Doctor Name")
    .setHelpText("Exactly what name and title should appear on web headers, prescription cards, and patient advisories? (e.g., Dr. Ashish Wandhare's Electropathy Clinic & Research Centre)")
    .setRequired(true);

  form.addTextItem()
    .setTitle("2. Official Clinic Phone & WhatsApp Inquiry Number")
    .setHelpText("Phone numbers where patients can contact the clinic receptionist or book appointments.")
    .setRequired(true);

  form.addTextItem()
    .setTitle("3. Clinic Address & City")
    .setHelpText("Physical clinic location displayed in patient reports and footer.")
    .setRequired(false);

  form.addMultipleChoiceItem()
    .setTitle("4. Visual Theme Preference")
    .setHelpText("Choose the primary appearance of the web platform.")
    .setChoiceValues([
      "Modern Dark / Medical Navy Glassmorphism (Current High-Tech Design)",
      "Clean Clinical Light / Minimal White & Emerald Green",
      "Both (Provide a Light/Dark Theme Switcher for Patients and Doctors)"
    ])
    .setRequired(true);

  form.addParagraphTextItem()
    .setTitle("5. Clinic Logo / Seal / Signature Link")
    .setHelpText("Paste a Google Drive link or Dropbox link to your high-resolution logo, signature, or clinic stamp (Ensure link sharing is set to 'Anyone with the link').")
    .setRequired(false);

  // ==============================================================
  // SECTION 2: FRONTEND UI/UX & PATIENT EXPERIENCE
  // ==============================================================
  form.addPageBreakItem().setTitle("Part 2: Patient Experience & Prescription Cards").setHelpText("How patients interact with the consultation chatbot and receive advice.");

  form.addMultipleChoiceItem()
    .setTitle("6. Patient Onboarding Flow")
    .setHelpText("How should a patient begin their consultation?")
    .setChoiceValues([
      "Instant Chat: Patient can type symptoms immediately on landing page",
      "Quick 30-Second Intake first: Prompt for Name, Age, Gender, and Chief Complaint before opening chat",
      "Both Options Available"
    ])
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle("7. Clinical Prescription & Guidance Delivery Features")
    .setHelpText("Select all features you want enabled for patients when the AI recommends Electropathy remedies:")
    .setChoiceValues([
      "Interactive 4-Bottle Protocol Card (Morning, Noon, Evening, Night)",
      "Downloadable Official Clinic PDF Prescription / Advice Summary",
      "One-Click 'Share via WhatsApp' button for patient / receptionist",
      "Audio / Voice readout of guidance in Hindi / Marathi",
      "Display Count Mattei plant ingredients for patient education"
    ]);

  form.addMultipleChoiceItem()
    .setTitle("8. Medical Disclaimer & Statutory Notice Strictness")
    .setHelpText("How strict should the legal / medical disclaimer be?")
    .setChoiceValues([
      "Mandatory checkbox agreement before starting the first chat ('I understand this is an Electropathy wellness consultation and does not replace emergency medical hospital care')",
      "Prominent banner at the top and bottom of the chat without blocking message entry",
      "Both (Mandatory first-time agreement + persistent advisory banner)"
    ])
    .setRequired(true);

  // ==============================================================
  // SECTION 3: DOCTOR ADMIN COMMAND CENTER
  // ==============================================================
  form.addPageBreakItem().setTitle("Part 3: Doctor / Admin Command Center").setHelpText("Features for practitioners reviewing cases and auto-profiled patients.");

  form.addCheckboxItem()
    .setTitle("9. Patient Management Dashboard Features")
    .setHelpText("Select the tools you want in your Admin Portal:")
    .setChoiceValues([
      "Sort patients by 'Most Acute / Severe Symptoms' first",
      "Red-Flag Emergency Alert badge highlighting patients who reported dangerous symptoms",
      "1-Click 'Doctor Approve & Sign' button to turn AI advice into an official prescription",
      "Private Doctor Notes section (Internal clinical notes hidden from patients)",
      "Export complete patient profiles & histories to PDF / Excel / CSV"
    ]);

  // ==============================================================
  // SECTION 4: MULTILINGUAL & REGIONAL LANGUAGE SETTINGS
  // ==============================================================
  form.addPageBreakItem().setTitle("Part 4: Language & Regional Experience").setHelpText("Marathi, Hindi, and English settings for local patients.");

  form.addMultipleChoiceItem()
    .setTitle("10. Default Language for Maharashtra / Central India")
    .setHelpText("Which language should be loaded by default when a new patient opens the link?")
    .setChoiceValues([
      "Marathi (मराठी) - Recommended for Maharashtra clinics",
      "Hindi (हिन्दी)",
      "English",
      "Auto-detect based on user's phone / browser language"
    ])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle("11. Remedy Name Display in Hindi & Marathi")
    .setHelpText("How should Electropathy remedy codes be written in regional languages?")
    .setChoiceValues([
      "English Code with Devanagari Name (e.g., S1 / स्क्रोफोलोसो-1, C5 / कान्सेरोसो-5, F1)",
      "English Code Only (e.g., S1 D6, C5 D2, A2)",
      "Full Devanagari Script (e.g., स्क्रोफोलोसो-१, कान्सेरोसो-५)"
    ])
    .setRequired(true);

  form.addParagraphTextItem()
    .setTitle("12. Top Regional Phrases & Dialect Symptoms (Marathi & Hindi)")
    .setHelpText("What are 5-10 common colloquial phrases patients use in your clinic that we should train the AI to recognize immediately? (e.g., 'पित्ताचा त्रास', 'कंबरदुखी', 'धाप लागणे', 'गैस बनना', 'हाथ-पैरों में जलन')");

  // ==============================================================
  // SECTION 5: CLINICAL PROTOCOLS FOR COMMON DISEASES (HIGH PRIORITY)
  // ==============================================================
  form.addPageBreakItem().setTitle("Part 5: Clinical Treatment Protocols (Top Diseases)").setHelpText("Your exact approved combinations, dilutions, and bottle formulas for maximum accuracy.");

  form.addParagraphTextItem()
    .setTitle("13. Diabetes Mellitus (Sugar / Madhumeha) Protocol")
    .setHelpText("Please specify: 1) Remedies combination, 2) Dilution (D1-D30), 3) Timing (Morning/Noon/Evening/Night), 4) External compress if any, 5) Dietary advice (Pathya).");

  form.addParagraphTextItem()
    .setTitle("14. Hypertension (High Blood Pressure / Raktadaab) Protocol")
    .setHelpText("Please specify: 1) Remedies combination (e.g. A1/A2, F1, S1), 2) Dilution, 3) Dosing timing, 4) External compress (e.g. Blue Electricity or WE on temples/nape).");

  form.addParagraphTextItem()
    .setTitle("15. Fatty Liver & Hepatic Sluggishness Protocol")
    .setHelpText("Please specify: 1) Remedies combination (e.g. S5, C5, F1), 2) Dilution, 3) Administration timing, 4) Dietary restrictions.");

  form.addParagraphTextItem()
    .setTitle("16. Knee Osteoarthritis / Joint Degeneration (Sandhivata) Protocol")
    .setHelpText("Please specify: 1) Remedies combination, 2) Dilution, 3) External application/unction/compress, 4) Precautions.");

  form.addParagraphTextItem()
    .setTitle("17. Bronchial Asthma / Chronic Cough Protocol")
    .setHelpText("Please specify: 1) Remedies combination (e.g. P1/P2/P3, S1, Blue Electricity), 2) Acute attack vs. maintenance dilution, 3) Warm water sip dosing.");

  form.addParagraphTextItem()
    .setTitle("18. PCOD / Irregular Menses / Female Hormonal Imbalance")
    .setHelpText("Please specify: 1) Remedies combination (e.g. C1/C2, A2, S1), 2) Dilution and cycle timing.");

  form.addParagraphTextItem()
    .setTitle("19. Chronic Acidity, Gastritis & Indigestion (Dyspepsia)")
    .setHelpText("Please specify: 1) Remedies combination (e.g. S10, Slass, C10), 2) Dilution, 3) Pre vs post meal timing.");

  form.addParagraphTextItem()
    .setTitle("20. Other Top Frequent Conditions You Treat (Optional)")
    .setHelpText("List any other conditions (e.g., Piles, Sciatica, Kidney Stones, Migraine, Eczema) with brief remedy formulas.");

  // ==============================================================
  // SECTION 6: DILUTION, POLARITY & ELECTRICITY RULES
  // ==============================================================
  form.addPageBreakItem().setTitle("Part 6: Dilution Matrix & Electricity Rules").setHelpText("Count Mattei bioelectric polarity principles.");

  form.addParagraphTextItem()
    .setTitle("21. Acute vs. Chronic Dilution Rule")
    .setHelpText("What is your clinical rule for choosing Negative / Low Dilutions (D1, D2, D3) vs. Positive / High Dilutions (D6, D30)? When should strong stimulating doses vs gentle neutralizing doses be given?")
    .setRequired(true);

  form.addParagraphTextItem()
    .setTitle("22. Electricities Application Guidelines")
    .setHelpText("When do you specifically use:\n- Red Electricity (RE)\n- Blue Electricity (BE)\n- Green Electricity (GE)\n- White Electricity (WE)\nAnd are there any strict contraindications? (e.g. Never use RE in severe hypertension).");

  form.addMultipleChoiceItem()
    .setTitle("23. Concurrent Allopathic Medications Rule")
    .setHelpText("When a patient is already on allopathic drugs (e.g. Metformin, BP pills, Eltroxin):")
    .setChoiceValues([
      "Take Electropathy remedies with a 30-minute time gap from allopathic medicines",
      "Take Electropathy remedies with a 1-hour time gap",
      "Take Electropathy remedies strictly on an empty stomach in warm water",
      "Other"
    ])
    .setRequired(true);

  form.addParagraphTextItem()
    .setTitle("24. Any Additional Instructions or Clinical Notes for the AI Engine")
    .setHelpText("Any specific guidance you want the AI assistant to follow when talking to your patients.");

  // Output Links
  const editUrl = form.getEditUrl();
  const publishedUrl = form.getPublishedUrl();

  Logger.log("\n========================================================");
  Logger.log("✅ Google Form Created Successfully!");
  Logger.log("📝 Edit Link (To modify questions): " + editUrl);
  Logger.log("🔗 Shareable Link (Send this to your client): " + publishedUrl);
  Logger.log("========================================================\n");
}
