/**
 * Google Apps Script: Bilingual (English + Hindi) Client Requirement Discovery Google Form
 * Covers all 7 Audit Sections: UI/UX, Admin Dashboard, Doctor Dashboard, User Flows,
 * Role Use Cases (Doctor/Patient/Student/Assistant), Datasets & Upload, and Platform Vision.
 *
 * HOW TO GENERATE THE GOOGLE FORM (30 Seconds):
 * 1. Open https://script.new in your browser (logged into your Google account).
 * 2. Delete any default code and paste this ENTIRE script.
 * 3. Press Ctrl + S to save, then click ▶ Run at the top.
 * 4. Grant permissions when prompted ("Review permissions" -> Account -> "Advanced" -> "Go to project" -> "Allow").
 * 5. Copy the Shareable Link from the Execution Log at the bottom!
 */

function createBilingualElectropathyDiscoveryForm() {
  var formTitle = "Electropathy AI — Client Requirement Discovery Form | क्लाइंट आवश्यकता फॉर्म (English & हिन्दी)";
  var formDescription =
    "This questionnaire is based on a complete audit of your Electropathy AI platform.\n" +
    "यह प्रश्नावली आपके Electropathy AI प्लेटफ़ॉर्म के संपूर्ण ऑडिट पर आधारित है।\n\n" +
    "Most questions are Multiple Choice (MCQ) for quick selection.\n" +
    "त्वरित उत्तर के लिए अधिकांश प्रश्न बहुविकल्पीय (MCQ) हैं।";

  var form = FormApp.create(formTitle);
  form.setDescription(formDescription);
  form.setCollectEmail(true);
  form.setProgressBar(true);

  function addMCQ(title, help, choices, required, allowOther) {
    var item = form.addMultipleChoiceItem().setTitle(title);
    if (help) item.setHelpText(help);
    item.setChoiceValues(choices);
    if (allowOther) item.showOtherOption(true);
    if (required) item.setRequired(true);
    return item;
  }

  function addChecks(title, help, choices, required, allowOther) {
    var item = form.addCheckboxItem().setTitle(title);
    if (help) item.setHelpText(help);
    item.setChoiceValues(choices);
    if (allowOther) item.showOtherOption(true);
    if (required) item.setRequired(true);
    return item;
  }

  // =========================================================================
  // SECTION 1: UI/UX & VISUAL DESIGN / यूआई/यूएक्स और विज़ुअल डिज़ाइन
  // =========================================================================
  form.addPageBreakItem()
    .setTitle("Section 1: UI/UX & Design Improvements | भाग 1: यूआई/यूएक्स और डिज़ाइन सुधार")
    .setHelpText("Questions based on current light/dark theme mismatch and patient/admin layouts.\nवर्तमान लाइट/डार्क थीम और पेशेंट/एडमिन लेआउट पर आधारित प्रश्न।");

  addMCQ(
    "UI-01: Which visual theme should be used across the entire platform? | पूरे प्लेटफ़ॉर्म के लिए कौन सी विज़ुअल थीम उपयोग की जानी चाहिए?",
    "Currently AdminPortal is Light while PatientManagementView is Dark. | वर्तमान में एडमिन पोर्टल लाइट है और पेशेंट मैनेजमेंट डार्क है।",
    [
      "Unified Clinical Light Theme (White & Sky Blue/Emerald) | एकीकृत क्लिनिकल लाइट थीम (सफेद और हरा/नीला)",
      "Unified Modern Dark Theme | एकीकृत मॉडर्न डार्क थीम",
      "Both with a Light/Dark Toggle Switch | दोनों (लाइट/डार्क बदलने का विकल्प)"
    ],
    true, false
  );

  form.addTextItem()
    .setTitle("UI-02: Official Clinic Name, Contact Number & Branding Details | क्लिनिक का आधिकारिक नाम, फोन नंबर और ब्रांडिंग विवरण")
    .setHelpText("To replace generic 'ElectropathyAI' and demo labels. | सामान्य और डेमो लेबल बदलने के लिए।")
    .setRequired(true);

  addMCQ(
    "UI-03: Preferred navigation layout for Admin & Doctor Dashboards? | एडमिन और डॉक्टर डैशबोर्ड के लिए पसंदीदा नेविगेशन लेआउट क्या है?",
    "Currently AdminPortal uses top horizontal pill tabs. | वर्तमान में ऊपर की तरफ टैब्स हैं।",
    [
      "Persistent Left Sidebar (Best for many sections) | बाईं ओर स्थायी साइडबार (अधिक सेक्शन के लिए बेहतर)",
      "Keep Top Horizontal Pill Tabs | ऊपर के हॉरिजॉन्टल टैब्स ही रखें",
      "Left Sidebar on Desktop + Bottom Bar on Mobile | डेस्कटॉप पर साइडबार + मोबाइल पर बॉटम बार"
    ],
    true, false
  );

  addMCQ(
    "UI-04: Should patients see the 4-stage AI 'Thinking Timeline' technical steps? | क्या मरीज़ों को चैटबॉट के 4-चरणीय तकनीकी 'Thinking Timeline' स्टेप्स दिखने चाहिए?",
    "Currently shows 'Dual-Table Materia Medica' & 'Count Mattei Polarity' to patients. | अभी मरीज़ों को तकनीकी शब्द दिखते हैं।",
    [
      "Yes, show simplified patient-friendly steps (e.g., Analyzing symptoms...) | हाँ, सरल भाषा में स्टेप्स दिखाएं (जैसे: लक्षणों की जांच हो रही है...)",
      "Show full technical Electropathy steps to Doctors only; simple loader to Patients | तकनीकी स्टेप्स केवल डॉक्टर को दिखाएं, मरीज़ों को सरल लोडर",
      "Keep full technical steps visible to everyone | सभी को पूरे तकनीकी स्टेप्स दिखाएं"
    ],
    true, false
  );

  addMCQ(
    "UI-05: How should remedy guidance appear in the Patient Chatbot? | पेशेंट चैटबॉट में दवा की जानकारी कैसे दिखनी चाहिए?",
    "Admin AI shows a 4-Bottle Card, while Patient Chat shows plain text. | एडमिन चैट में 4-बॉटल कार्ड दिखता है और पेशेंट चैट में साधारण टेक्स्ट।",
    [
      "Visual 4-Bottle Protocol Card (Morning/Noon/Evening/Night) | विज़ुअल 4-बॉटल प्रोटोकॉल कार्ड (सुबह/दोपहर/शाम/रात)",
      "Clean formatted text only (No bottle cards for patients) | केवल साफ लिखा हुआ टेक्स्ट (मरीज़ों के लिए कार्ड नहीं)",
      "Show 4-Bottle Card only after Doctor approval | केवल डॉक्टर की मंजूरी के बाद 4-बॉटल कार्ड दिखाएं"
    ],
    true, false
  );

  addMCQ(
    "UI-06: How should the Language Switcher (English / Hindi / Marathi) look? | भाषा चुनने का विकल्प (English / हिन्दी / मराठी) कैसा होना चाहिए?",
    "Currently shows small abbreviated pills (EN | हिं | मरा). | अभी छोटे अक्षर दिखते हैं।",
    [
      "Dropdown with full native names (English, हिन्दी, मराठी) | पूरे नाम वाला ड्रॉपडाउन (English, हिन्दी, मराठी)",
      "Keep compact pills (EN | हिं | मरा) | छोटे बटन ही ठीक हैं",
      "Ask language preference on first screen before login | लॉगिन से पहले पहली स्क्रीन पर ही भाषा पूछें"
    ],
    true, false
  );

  addMCQ(
    "UI-07: How should the Individual Patient Profile be laid out for Doctors? | डॉक्टरों के लिए मरीज़ की प्रोफ़ाइल कैसी दिखनी चाहिए?",
    "Currently uses 8 separate tabs inside a modal. | वर्तमान में 8 अलग-अलग टैब्स हैं।",
    [
      "Single scrollable 2-column Clinical Summary Sheet | एक ही पेज पर 2-कॉलम क्लिनिकल समरी शीट",
      "Keep the 8 organized tabs (Symptoms, Meds, History, Timeline, etc.) | 8 अलग-अलग टैब्स ही रखें",
      "Summary Sheet on top + Tabs below for deep history | ऊपर समरी शीट + नीचे विस्तृत इतिहास के टैब्स"
    ],
    true, false
  );

  addChecks(
    "UI-08: Which extra UI features are needed? (Select all that apply) | कौन से अतिरिक्त यूआई फीचर्स चाहिए? (सभी लागू विकल्प चुनें)",
    "Currently missing in the codebase. | वर्तमान कोड में ये फीचर्स नहीं हैं।",
    [
      "One-click PDF Download / Print Consultation Summary | 1-क्लिक PDF डाउनलोड / प्रिंट सारांश",
      "Voice-to-Text Input for Hindi & Marathi Patients | हिंदी और मराठी मरीज़ों के लिए बोलकर लिखने (Voice Input) की सुविधा",
      "Prominent Red Emergency Card with 'Call 108' Button | 'Call 108' बटन के साथ लाल आपातकालीन चेतावनी कार्ड",
      "In-app Notification Bell Icon | ऐप के अंदर नोटिफिकेशन घंटी (Bell Icon)",
      "Interactive Analytics Charts on Dashboard | डैशबोर्ड पर ग्राफ और चार्ट"
    ],
    false, true
  );

  // =========================================================================
  // SECTION 2: ADMIN DASHBOARD REQUIREMENTS / एडमिन डैशबोर्ड आवश्यकताएँ
  // =========================================================================
  form.addPageBreakItem()
    .setTitle("Section 2: Admin Dashboard Requirements | भाग 2: एडमिन डैशबोर्ड आवश्यकताएँ")
    .setHelpText("Specific questions about the Admin Portal (/admin).\nएडमिन पोर्टल से जुड़े विशिष्ट प्रश्न।");

  addChecks(
    "ADMIN-01: What should Administrators see immediately on the Overview screen? | लॉगिन करते ही एडमिन को ओवरव्यू स्क्रीन पर क्या दिखना चाहिए?",
    "Currently shows 4 basic counts; lacks role breakdowns and alerts. | अभी केवल 4 सामान्य संख्याएं दिखती हैं।",
    [
      "Total Patients, Doctors, Students & Assistants breakdown | मरीज़ों, डॉक्टरों, छात्रों और सहायकों की अलग-अलग गिनती",
      "Active vs. Inactive & Newly Registered Users | सक्रिय, निष्क्रिय और नए पंजीकृत उपयोगकर्ता",
      "Chatbot Usage & Failed/Unanswered Query Alerts | चैटबॉट उपयोग और असफल/अनुत्तरित प्रश्नों के अलर्ट",
      "Pending Dataset & Account Approvals | लंबित डेटासेट और अकाउंट अप्रूवल",
      "System Health Status (Database, AI API, SMS Gateway) | सिस्टम हेल्थ (डेटाबेस, AI API, SMS स्थिति)"
    ],
    true, true
  );

  addMCQ(
    "ADMIN-02: How should Doctor, Student & Assistant accounts be created/verified? | डॉक्टर, छात्र और सहायक के अकाउंट कैसे बनने और सत्यापित होने चाहिए?",
    "Currently anyone can choose 'practitioner' or 'student' during phone OTP signup. | अभी कोई भी OTP साइनअप के दौरान 'डॉक्टर' या 'छात्र' चुन सकता है।",
    [
      "Only Admin can create Doctor/Student/Assistant accounts | केवल एडमिन ही डॉक्टर/छात्र/सहायक अकाउंट बना सके",
      "Users can apply, but Admin must verify & approve before access | उपयोगकर्ता आवेदन करें, लेकिन एक्सेस से पहले एडमिन की मंजूरी जरूरी हो",
      "Keep open self-registration (Not recommended for clinical safety) | खुला सेल्फ-रजिस्ट्रेशन रखें"
    ],
    true, false
  );

  addMCQ(
    "ADMIN-03: Should non-doctor Admins be allowed to view patient medical records & chats? | क्या नॉन-डॉक्टर एडमिन को मरीज़ों के मेडिकल रिकॉर्ड और चैट देखने की अनुमति होनी चाहिए?",
    "Currently 'admin' can view all patient profiles and chat transcripts. | वर्तमान में एडमिन सभी चैट और मेडिकल इतिहास देख सकते हैं।",
    [
      "No — Mask/hide confidential medical details from non-doctor Admins | नहीं — नॉन-डॉक्टर एडमिन से गोपनीय मेडिकल विवरण छिपाएं",
      "Yes — Admins can view all records for support & auditing | हाँ — सहायता और ऑडिट के लिए एडमिन सभी रिकॉर्ड देख सकें",
      "Admins see Patient ID & stats only; Doctors see medical history | एडमिन केवल ID और आँकड़े देखें; डॉक्टर पूरा मेडिकल इतिहास देखें"
    ],
    true, false
  );

  addMCQ(
    "ADMIN-04: Do you need separate Administrator permission levels (e.g., Super Admin vs. Content/Support Admin)? | क्या अलग-अलग एडमिन स्तर (जैसे सुपर एडमिन बनाम कंटेंट/सपोर्ट एडमिन) होने चाहिए?",
    "Currently only a single 'admin' role exists. | अभी केवल एक ही 'admin' रोल है।",
    [
      "Yes, Super Admin + Sub-Admin with restricted permissions | हाँ, सुपर एडमिन + सीमित अधिकारों वाला सब-एडमिन",
      "No, one single Admin role is sufficient | नहीं, एक ही एडमिन रोल पर्याप्त है"
    ],
    true, false
  );

  addMCQ(
    "ADMIN-05: Should Admins be allowed to edit patient clinical facts (symptoms, allergies, meds) in Patient Management? | क्या एडमिन को मरीज़ के क्लिनिकल तथ्य (लक्षण, एलर्जी, दवाएं) बदलने की अनुमति होनी चाहिए?",
    "Currently Admin can edit and verify patient observations. | अभी एडमिन प्रोफ़ाइल एडिट और वेरीफाई कर सकते हैं।",
    [
      "No — Only Doctors can edit/verify clinical facts; Admins edit contact details only | नहीं — केवल डॉक्टर क्लिनिकल तथ्य बदलें; एडमिन केवल संपर्क विवरण बदलें",
      "Yes — Both Admins and Doctors can edit | हाँ — एडमिन और डॉक्टर दोनों बदल सकें"
    ],
    true, false
  );

  addMCQ(
    "ADMIN-06: Do you need a dedicated Medical Dataset Upload & Management section in the Admin Panel? | क्या एडमिन पैनल में नया मेडिकल डेटासेट अपलोड और मैनेज करने का सेक्शन चाहिए?",
    "Currently datasets are hardcoded in code and cannot be uploaded via UI. | अभी डेटासेट कोड में फिक्स हैं, UI से अपलोड नहीं हो सकते।",
    [
      "Yes, Essential (Upload CSV/Excel/PDF without a developer) | हाँ, बहुत ज़रूरी (बिना डेवलपर के CSV/Excel/PDF अपलोड)",
      "Later in Version 2 (Developer updates are fine for now) | बाद में वर्ज़न 2 में (अभी डेवलपर अपडेट ठीक है)",
      "No, keep datasets managed by developers only | नहीं, डेटासेट केवल डेवलपर द्वारा मैनेज हों"
    ],
    true, false
  );

  addMCQ(
    "ADMIN-07: Should Admins be able to edit Chatbot Prompts & AI Settings from the Admin UI? | क्या एडमिन को एडमिन UI से चैटबॉट के प्रॉम्प्ट और AI सेटिंग्स बदलने की सुविधा चाहिए?",
    "Currently system prompts and model choices are hardcoded. | अभी सिस्टम प्रॉम्प्ट कोड में फिक्स हैं।",
    [
      "Yes, allow Super Admin to edit prompts and greetings | हाँ, सुपर एडमिन को प्रॉम्प्ट और संदेश बदलने दें",
      "No, keep medical safety prompts locked in code | नहीं, मेडिकल सुरक्षा प्रॉम्प्ट कोड में ही सुरक्षित रहें"
    ],
    true, false
  );

  addChecks(
    "ADMIN-08: Which Analytics & Reports do Admins need? | एडमिन को कौन से एनालिटिक्स और रिपोर्ट्स चाहिए?",
    "Currently no charts, date filters, or file exports exist. | अभी कोई चार्ट, तारीख फिल्टर या एक्सपोर्ट बटन नहीं है।",
    [
      "Most frequently reported symptoms & common patient queries | सबसे ज़्यादा पूछे जाने वाले लक्षण और प्रश्न",
      "Language usage breakdown (English vs Hindi vs Marathi) | भाषा उपयोग का विवरण (अंग्रेजी, हिंदी, मराठी)",
      "Chatbot accuracy & failed/fallback response tracking | चैटबॉट सटीकता और असफल उत्तरों की ट्रैकिंग",
      "Date-range filters on all tables & Audit Logs | सभी टेबल और ऑडिट लॉग पर तारीख फ़िल्टर",
      "Downloadable Reports (PDF / Excel / CSV) | डाउनलोड करने योग्य रिपोर्ट (PDF / Excel / CSV)"
    ],
    false, true
  );

  addChecks(
    "ADMIN-09: Which Admin actions must require Doctor or Super Admin approval? | किन एडमिन कार्यों के लिए डॉक्टर या सुपर एडमिन की मंजूरी अनिवार्य होनी चाहिए?",
    "Currently actions execute immediately in one click. | अभी सभी कार्य एक क्लिक में तुरंत हो जाते हैं।",
    [
      "Publishing new medical datasets to live chatbot | लाइव चैटबॉट पर नया मेडिकल डेटासेट प्रकाशित करना",
      "Deleting a patient profile or medical record | मरीज़ की प्रोफ़ाइल या मेडिकल रिकॉर्ड हटाना",
      "Approving new Doctor / Student accounts | नए डॉक्टर / छात्र अकाउंट को मंजूरी देना",
      "Exporting bulk patient data | एक साथ सभी मरीज़ों का डेटा एक्सपोर्ट करना"
    ],
    true, true
  );

  // =========================================================================
  // SECTION 3: DOCTOR DASHBOARD REQUIREMENTS / डॉक्टर डैशबोर्ड आवश्यकताएँ
  // =========================================================================
  form.addPageBreakItem()
    .setTitle("Section 3: Doctor Dashboard Requirements | भाग 3: डॉक्टर डैशबोर्ड आवश्यकताएँ")
    .setHelpText("Currently there is NO dedicated Doctor Dashboard; practitioners see the patient screen.\nवर्तमान में डॉक्टरों के लिए अलग डैशबोर्ड नहीं है; उन्हें पेशेंट स्क्रीन ही दिखती है।");

  addChecks(
    "DOCTOR-01: What should a Doctor see immediately after logging into the Doctor Dashboard? | डॉक्टर डैशबोर्ड में लॉगिन करते ही सबसे पहले क्या दिखना चाहिए?",
    "Currently practitioners see only Patient Chat & Records. | अभी डॉक्टरों को केवल साधारण चैट और रिकॉर्ड दिखते हैं।",
    [
      "Pending Patient Cases Queue awaiting review | समीक्षा के लिए लंबित मरीज़ों के मामलों की सूची",
      "Urgent / Red-Flag Emergency Patients Alert | गंभीर / रेड-फ्लैग आपातकालीन मरीज़ों का अलर्ट",
      "Today's Follow-up & Appointment List | आज के फॉलो-अप और अपॉइंटमेंट की सूची",
      "Quick access to AI Clinical Copilot & 4-Bottle Optimizer | AI क्लिनिकल कोपायलट और 4-बॉटल टूल तक त्वरित पहुंच",
      "Summary counts (Assigned, Pending, Completed cases) | मामलों की गिनती (असाइन किए गए, लंबित, पूर्ण)"
    ],
    true, true
  );

  addMCQ(
    "DOCTOR-02: In a multi-doctor clinic, how should patients be assigned to Doctors? | यदि एक से अधिक डॉक्टर हैं, तो मरीज़ों का आवंटन कैसे होना चाहिए?",
    "Currently PatientProfile has no assignedDoctorId field. | अभी प्रोफ़ाइल में डॉक्टर असाइन करने की व्यवस्था नहीं है।",
    [
      "Shared Clinic Queue (Any authorized clinic doctor can pick & review) | साझा क्लिनिक कतार (कोई भी अधिकृत डॉक्टर केस देख सके)",
      "Assigned to a specific Doctor (with option to transfer/reassign) | किसी एक डॉक्टर को असाइन हो (दूसरे डॉक्टर को ट्रांसफर करने की सुविधा के साथ)",
      "Single-doctor clinic (Only Dr. Ashish Wandhare reviews all cases) | केवल एक डॉक्टर का क्लिनिक (सभी केस डॉ. आशीष वांधरे देखें)"
    ],
    true, false
  );

  addMCQ(
    "DOCTOR-03: Should manual Intake Cases & Chat-extracted Profiles be merged into ONE Unified Patient Profile for Doctors? | क्या मैनुअल इंटेक फॉर्म और चैट से निकली जानकारी को डॉक्टर के लिए एक ही प्रोफ़ाइल में मिलाया जाना चाहिए?",
    "Currently Doctors must check two separate tabs ('Patient Cases' and 'Patients Auto-Profiles'). | अभी डॉक्टरों को दो अलग टैब देखने पड़ते हैं।",
    [
      "Yes — Merge into one Unified Patient Profile | हाँ — दोनों को एक ही एकीकृत पेशेंट प्रोफ़ाइल में जोड़ें",
      "Keep separate tabs but show a link between them | अलग टैब रखें लेकिन आपस में लिंक दिखाएं"
    ],
    true, false
  );

  addMCQ(
    "DOCTOR-04: Should Doctors see an AI-generated summary of a patient's chat before reading the full transcript? | क्या डॉक्टरों को पूरी चैट पढ़ने से पहले बातचीत का AI सारांश (Summary) दिखना चाहिए?",
    "Currently Doctors must read raw messages or individual extracted tags. | अभी डॉक्टरों को पूरी चैट या अलग-अलग टैग पढ़ने पड़ते हैं।",
    [
      "Yes — Show concise clinical brief (Complaints, Duration, Red Flags, Meds) | हाँ — संक्षिप्त क्लिनिकल सारांश दिखाएं (लक्षण, अवधि, चेतावनी, दवाएं)",
      "No — Show full conversation transcript directly | नहीं — सीधे पूरी बातचीत दिखाएं"
    ],
    true, false
  );

  addMCQ(
    "DOCTOR-05: When AI generates a 4-Bottle Protocol for a Doctor, what actions should the Doctor have? | जब AI डॉक्टर के लिए 4-बॉटल प्रोटोकॉल सुझाता है, तो डॉक्टर के पास क्या विकल्प होने चाहिए?",
    "Currently the 4-Bottle Card is read-only inside chat. | अभी 4-बॉटल कार्ड केवल पढ़ने के लिए है, उसे सेव या एडिट नहीं कर सकते।",
    [
      "Accept, Edit Remedies/Dilutions, or Reject & Save as Official Prescription | स्वीकार करें, दवा/डायल्यूशन बदलें, या अस्वीकार करें और आधिकारिक प्रिस्क्रिप्शन सेव करें",
      "Read-only reference only (Doctor writes prescription externally) | केवल संदर्भ के लिए पढ़ें (डॉक्टर प्रिस्क्रिप्शन बाहर लिखें)"
    ],
    true, false
  );

  addMCQ(
    "DOCTOR-06: If a Doctor modifies or rejects an AI recommendation, should a reason be recorded? | यदि डॉक्टर AI की सलाह बदलते या अस्वीकार करते हैं, तो क्या कारण दर्ज होना चाहिए?",
    "Helps improve future model accuracy. | इससे भविष्य में AI की सटीकता सुधारने में मदद मिलती है।",
    [
      "Yes, quick dropdown reason (e.g., Wrong dilution, Contraindication) — Optional | हाँ, त्वरित कारण चुनने का विकल्प (वैकल्पिक)",
      "Yes, mandatory reason required to improve AI training | हाँ, AI सुधारने के लिए कारण लिखना अनिवार्य हो",
      "No reason needed | कारण दर्ज करने की आवश्यकता नहीं"
    ],
    true, false
  );

  addChecks(
    "DOCTOR-07: Which clinical actions must Doctors be able to perform directly on a Patient Profile? | डॉक्टर को मरीज़ की प्रोफ़ाइल पर सीधे कौन से कार्य करने की सुविधा होनी चाहिए?",
    "Currently only observation status verify and basic demographics edit exist. | अभी केवल ऑब्ज़र्वेशन वेरीफाई और सामान्य जानकारी एडिट करने की सुविधा है।",
    [
      "Verify, edit, or reject AI-extracted symptoms, meds & allergies | AI द्वारा निकाले गए लक्षण, दवाएं और एलर्जी सत्यापित या संशोधित करना",
      "Add private Doctor clinical notes (hidden from patient) | डॉक्टर के निजी क्लिनिकल नोट्स जोड़ना (मरीज़ से गुप्त)",
      "Request missing information or lab reports from the patient | मरीज़ से अधूरी जानकारी या लैब रिपोर्ट मांगना",
      "Update Case Status (Pending / Under Review / Follow-up / Completed) | केस स्टेटस बदलना (लंबित / समीक्षाधीन / फॉलो-अप / पूर्ण)",
      "Flag an incorrect AI chatbot response directly from the transcript | चैट से ही गलत AI उत्तर की रिपोर्ट (Flag) करना",
      "Mark resolved case as 'Anonymized Teaching Case' for students | छात्रों के सीखने के लिए केस को गुमनाम 'टीचिंग केस' बनाना"
    ],
    true, true
  );

  addMCQ(
    "DOCTOR-08: How should Doctors be notified of newly assigned cases, red flags, or uploaded reports? | नए केस, रेड-फ्लैग या रिपोर्ट अपलोड होने पर डॉक्टर को सूचना कैसे मिलनी चाहिए?",
    "Currently no doctor notifications exist. | अभी डॉक्टरों के लिए कोई नोटिफिकेशन सिस्टम नहीं है।",
    [
      "In-App Dashboard Notification + WhatsApp/SMS for Urgent Red Flags | डैशबोर्ड नोटिफिकेशन + गंभीर मामलों के लिए WhatsApp/SMS",
      "In-App Dashboard Notification + Email Summary | डैशबोर्ड नोटिफिकेशन + ईमेल सारांश",
      "In-App Dashboard Notification Only | केवल डैशबोर्ड नोटिफिकेशन"
    ],
    true, false
  );

  addMCQ(
    "DOCTOR-09: Should Doctors be able to compare a patient's historical visits & prescriptions side-by-side? | क्या डॉक्टरों को मरीज़ की पुरानी और वर्तमान विज़िट/दवाओं की तुलना साथ-साथ देखने की सुविधा चाहिए?",
    "Currently only a chronological timeline list is shown. | अभी केवल टाइमलाइन लिस्ट दिखती है।",
    [
      "Yes, Side-by-Side Visit Comparison + Timeline | हाँ, साथ-साथ तुलना + टाइमलाइन दोनों",
      "Chronological Timeline alone is sufficient | केवल क्रमानुसार टाइमलाइन पर्याप्त है"
    ],
    true, false
  );

  // =========================================================================
  // SECTION 4: APPLICATION USER FLOW / एप्लिकेशन यूज़र फ्लो
  // =========================================================================
  form.addPageBreakItem()
    .setTitle("Section 4: Complete Application User Flow | भाग 4: संपूर्ण यूज़र फ्लो")
    .setHelpText("End-to-end journey from login to consultation completion.\nलॉगिन से लेकर परामर्श पूरा होने तक की प्रक्रिया।");

  addMCQ(
    "FLOW-01: Who should be supported for login/registration? | लॉगिन और पंजीकरण में किसे अनुमति होनी चाहिए?",
    "Currently restricted to Indian +91 mobile numbers via BlackSMS OTP. | अभी केवल भारतीय +91 मोबाइल नंबर से OTP लॉगिन होता है।",
    [
      "Indian Mobile Numbers (+91) OTP & Password only | केवल भारतीय मोबाइल नंबर (+91) OTP और पासवर्ड",
      "International Mobile Numbers + Email Login too | अंतर्राष्ट्रीय मोबाइल नंबर + ईमेल लॉगिन भी जोड़ें"
    ],
    true, false
  );

  addMCQ(
    "FLOW-02: Right after a new Patient logs in, what should happen first? | नए मरीज़ के लॉगिन करते ही सबसे पहले क्या होना चाहिए?",
    "Currently jumps straight into blank chat without explicit consent checkbox or basic age/allergy form. | अभी बिना सहमति चेकबॉक्स या उम्र/एलर्जी पूछे सीधे खाली चैट खुल जाती है।",
    [
      "Show Consent Agreement + Quick 30-sec Basic Profile (Name, Age, Allergies), then Chat | पहले सहमति (Consent) और 30-सेकंड की बेसिक प्रोफ़ाइल भरवाएं, फिर चैट खोलें",
      "Show Consent popup only, then open Chat immediately | केवल सहमति पॉपअप दिखाकर तुरंत चैट खोलें",
      "Keep current direct Chat entry | वर्तमान जैसा सीधा चैट प्रवेश रखें"
    ],
    true, false
  );

  addMCQ(
    "FLOW-03: Should unregistered visitors (Guests) try a few chatbot messages before logging in? | क्या बिना लॉगिन किए (Guest) विज़िटर्स को कुछ संदेश आज़माने की अनुमति होनी चाहिए?",
    "Currently login is strictly required before seeing anything. | अभी लॉगिन के बिना कुछ भी नहीं दिखता।",
    [
      "No — Login must remain mandatory for privacy & safety | नहीं — गोपनीयता और सुरक्षा के लिए लॉगिन अनिवार्य रहे",
      "Yes — Allow 2–3 free informational questions, then require login | हाँ — 2–3 सामान्य प्रश्नों की अनुमति दें, फिर लॉगिन मांगें"
    ],
    true, false
  );

  addMCQ(
    "FLOW-04: How should the chatbot handle symptom collection when a patient writes a short message (e.g., 'I have headache')? | जब मरीज़ छोटा संदेश लिखे (जैसे 'सिर दर्द है'), तो चैटबॉट को कैसे जवाब देना चाहिए?",
    "Currently asks informal follow-up questions while also giving general advice. | अभी चैटबॉट सामान्य सलाह के साथ कुछ प्रश्न पूछता है।",
    [
      "Ask 2–3 targeted follow-up questions FIRST (duration, triggers, severity) before suggesting remedies | दवा बताने से पहले 2–3 ज़रूरी सवाल (अवधि, कारण, तीव्रता) पूछें",
      "Give general guidance immediately AND ask follow-up questions together | तुरंत सामान्य जानकारी दें और साथ में फॉलो-अप सवाल पूछें"
    ],
    true, false
  );

  addMCQ(
    "FLOW-05: Should Patients be able to upload Lab Reports / X-rays / Past Prescriptions? | क्या मरीज़ों को लैब रिपोर्ट / एक्स-रे / पुराने पर्चे अपलोड करने की सुविधा मिलनी चाहिए?",
    "Database table PatientDocument exists, but upload UI/API is missing. | डेटाबेस में टेबल है लेकिन अपलोड की सुविधा नहीं बनी है।",
    [
      "Yes — Allow upload in Intake & Chat, and let AI read values for the Doctor | हाँ — इंटेक और चैट में अपलोड हो, और AI रिपोर्ट पढ़कर डॉक्टर को दे",
      "Yes — Allow upload for Doctor viewing only (No AI reading needed yet) | हाँ — केवल डॉक्टर के देखने के लिए अपलोड सुविधा दें",
      "No — Not needed in Version 1 | नहीं — वर्ज़न 1 में आवश्यकता नहीं"
    ],
    true, false
  );

  addMCQ(
    "FLOW-06: After an AI chat consultation ends, how should the case reach a Doctor? | AI चैट परामर्श के बाद मामला डॉक्टर तक कैसे पहुंचना चाहिए?",
    "Currently conversations stay in history with no 'Request Doctor Review' trigger. | अभी चैट इतिहास में रहती है, डॉक्टर रिव्यू का कोई बटन नहीं है।",
    [
      "Every completed consultation automatically enters Doctor's review queue | हर पूरा हुआ परामर्श अपने-आप डॉक्टर की रिव्यू कतार में चला जाए",
      "Patient clicks a 'Request Doctor Review / Book Consultation' button | मरीज़ 'डॉक्टर से जांच कराएं / अपॉइंटमेंट बुक करें' बटन दबाए",
      "Only flag for Doctor review if Red Flags or high severity are detected | केवल गंभीर लक्षण होने पर ही डॉक्टर रिव्यू में जाए"
    ],
    true, false
  );

  addMCQ(
    "FLOW-07: Can one family phone number manage multiple patients (e.g., parent, spouse, child)? | क्या एक ही फोन नंबर से परिवार के कई सदस्यों (जैसे माता-पिता, बच्चे) की प्रोफ़ाइल बनाई जा सकती है?",
    "CRITICAL: Currently 1 User = 1 Auto-Profile. Asking about a child could overwrite the parent's age/symptoms! | महत्वपूर्ण: अभी 1 नंबर = 1 प्रोफ़ाइल है। बच्चे के बारे में पूछने पर माता-पिता की उम्र बदल सकती है!",
    [
      "Yes — Support Family Member Profiles (Self, Child, Parent) under one phone login | हाँ — एक लॉगिन के अंदर परिवार के अलग-अलग सदस्य जोड़ने की सुविधा हो",
      "No — Strictly 1 Patient Profile per phone number | नहीं — एक फोन नंबर पर केवल एक ही मरीज़ की प्रोफ़ाइल हो"
    ],
    true, false
  );

  addMCQ(
    "FLOW-08: If a patient deletes a chat conversation, what should happen to extracted medical facts? | यदि मरीज़ कोई चैट डिलीट करता है, तो उससे निकाले गए मेडिकल तथ्यों का क्या होना चाहिए?",
    "Currently chat is hidden, but extracted facts remain in PatientProfile. | अभी चैट छुप जाती है पर निकाले गए तथ्य प्रोफ़ाइल में रहते हैं।",
    [
      "Keep extracted medical history for clinical safety (unless full account deletion requested) | सुरक्षा के लिए मेडिकल इतिहास सुरक्षित रखें (जब तक पूरा अकाउंट डिलीट न हो)",
      "Delete extracted medical facts linked to that deleted chat | उस डिलीट की गई चैट से जुड़े तथ्य भी हटा दें"
    ],
    true, false
  );

  // =========================================================================
  // SECTION 5: ROLE USE CASES (DOCTOR, PATIENT, STUDENT, ASSISTANT)
  // =========================================================================
  form.addPageBreakItem()
    .setTitle("Section 5: User Roles & Use Cases | भाग 5: उपयोगकर्ता भूमिकाएँ और कार्य")
    .setHelpText("Clarifying permissions for Patients, Doctors, Students, Assistants, and Researchers.\nमरीज़, डॉक्टर, छात्र, सहायक और शोधकर्ता के अधिकारों का स्पष्टीकरण।");

  addMCQ(
    "UC-01 (Doctors): Where will Doctors primarily use Electropathy AI? | डॉक्टर मुख्य रूप से Electropathy AI का उपयोग कहाँ करेंगे?",
    "Determines speed vs. async workflow priorities. | इससे डैशबोर्ड की प्राथमिकता तय होती है।",
    [
      "Both Live in Clinic (OPD with patient) & Online Async Review | क्लिनिक में लाइव (OPD) और ऑनलाइन रिव्यू दोनों के लिए",
      "Mainly Live inside Clinic OPD | मुख्य रूप से क्लिनिक OPD में लाइव उपयोग",
      "Mainly Online Tele-consultation / Async Review | मुख्य रूप से ऑनलाइन रिव्यू के लिए"
    ],
    true, false
  );

  addMCQ(
    "UC-02 (Patients): What should Patients be able to see in their 'My Records' tab? | मरीज़ों को उनके 'मेरे रिकॉर्ड' (My Records) टैब में क्या दिखना चाहिए?",
    "Currently shows only forms they manually submitted. | अभी केवल उनके द्वारा भरे गए फॉर्म दिखते हैं।",
    [
      "Doctor-approved Prescriptions + Their AI-extracted Health Timeline & Symptoms | डॉक्टर द्वारा स्वीकृत प्रिस्क्रिप्शन + उनकी हेल्थ टाइमलाइन और लक्षण",
      "Doctor-approved Prescriptions/Advice ONLY (Hide AI-extracted internal profiles) | केवल डॉक्टर द्वारा स्वीकृत प्रिस्क्रिप्शन/सलाह (आंतरिक प्रोफ़ाइल छुपाएं)",
      "Allow patients to also view & correct their extracted profile | मरीज़ों को अपनी निकाली गई प्रोफ़ाइल देखने और सुधारने की भी अनुमति दें"
    ],
    true, false
  );

  addMCQ(
    "UC-03 (Patients): Do Patients need Appointment / Clinic Visit Booking inside this platform? | क्या मरीज़ों को इस प्लेटफ़ॉर्म के अंदर क्लिनिक अपॉइंटमेंट बुक करने की सुविधा चाहिए?",
    "Currently no booking or calendar system exists. | अभी अपॉइंटमेंट बुकिंग की कोई सुविधा नहीं है।",
    [
      "Yes — In-Clinic & Online Consultation Booking in Version 1 | हाँ — वर्ज़न 1 में क्लिनिक और ऑनलाइन अपॉइंटमेंट बुकिंग चाहिए",
      "No — Keep booking via phone/WhatsApp or add in Version 2 | नहीं — बुकिंग फोन/WhatsApp से ही हो या वर्ज़न 2 में जोड़ें"
    ],
    true, false
  );

  addMCQ(
    "UC-04 (Students): 'Student' is currently a signup option with zero features. Should a Student Portal be built? | साइनअप में 'छात्र (Student)' का विकल्प है पर कोई फीचर नहीं है। क्या स्टूडेंट पोर्टल बनना चाहिए?",
    "Decides whether to build an educational module or remove the label. | इससे तय होगा कि शिक्षण मॉड्यूल बनाना है या विकल्प हटाना है।",
    [
      "Yes in Version 1 (with College/Admin verification) | हाँ, वर्ज़न 1 में चाहिए (कॉलेज/एडमिन सत्यापन के साथ)",
      "Postpone to Version 2 (Hide 'Student' signup option for now) | वर्ज़न 2 तक टालें (अभी साइनअप से 'छात्र' विकल्प हटा दें)",
      "Not needed at all — Remove Student role | बिल्कुल आवश्यकता नहीं — छात्र विकल्प हटा दें"
    ],
    true, false
  );

  addChecks(
    "UC-05 (Students): If Student Portal is included, what should Students access? (Strictly anonymized, NO real patient PII) | यदि स्टूडेंट पोर्टल शामिल हो, तो छात्रों को क्या मिलना चाहिए? (मरीज़ों की निजी पहचान गुप्त रहेगी)",
    "Select all applicable educational features. | सभी लागू शिक्षण फीचर्स चुनें।",
    [
      "Study Materia Medica (38 Core Remedies & 60 SPG Formulations) | मटेरिया मेडिका अध्ययन (38 मुख्य दवाएं और 60 SPG फॉर्मूलेशन)",
      "Browse Anonymized Doctor-Approved Case Studies | डॉक्टर द्वारा स्वीकृत गुमनाम (Anonymized) केस स्टडी देखना",
      "Practice Scenarios / Case Quizzes with AI Feedback | AI फीडबैक के साथ प्रैक्टिस केस और क्विज़",
      "Student Progress Tracking & Assessments | छात्र की प्रगति और मूल्यांकन (Assessments)"
    ],
    false, true
  );

  addMCQ(
    "UC-06 (Assistants): Should a Clinic Assistant / Receptionist role be added? | क्या क्लिनिक सहायक / रिसेप्शनिस्ट (Assistant) की भूमिका जोड़ी जानी चाहिए?",
    "Currently no Assistant role exists in the database. | वर्तमान डेटाबेस में असिस्टेंट रोल नहीं है।",
    [
      "Yes — Assistants register walk-in patients, upload reports & assign cases to Doctors | हाँ — असिस्टेंट मरीज़ों का पंजीकरण करें, रिपोर्ट अपलोड करें और डॉक्टर को केस भेजें",
      "No — Patients and Doctors manage everything directly | नहीं — मरीज़ और डॉक्टर सीधे सब कुछ संभालें"
    ],
    true, false
  );

  addMCQ(
    "UC-07 (Assistants): If Assistants are added, which restrictions must apply? | यदि सहायक (Assistant) जोड़े जाते हैं, तो उन पर क्या प्रतिबंध होने चाहिए?",
    "Separating clerical intake from medical authority. | क्लिनिकल अधिकारों की सुरक्षा के लिए।",
    [
      "Can register & upload reports ONLY; CANNOT approve remedies or edit medical diagnoses | केवल पंजीकरण और रिपोर्ट अपलोड कर सकें; दवा की मंजूरी या निदान न बदल सकें",
      "Can also draft initial symptom notes for Doctor review | डॉक्टर की समीक्षा के लिए शुरुआती लक्षण नोट्स भी तैयार कर सकें"
    ],
    true, false
  );

  addMCQ(
    "UC-08 (Researchers): Currently 'Researcher' is a signup option with no features. What should we do with it? | अभी साइनअप में 'शोधकर्ता (Researcher)' का विकल्प है पर कोई फीचर नहीं है। इसका क्या करें?",
    "Found in LoginModal.tsx and schema.prisma. | यह विकल्प अभी केवल नाम के लिए मौजूद है।",
    [
      "Remove 'Researcher' from public signup for now | अभी पब्लिक साइनअप से 'शोधकर्ता' विकल्प हटा दें",
      "Keep for V2 Anonymized Research Analytics | वर्ज़न 2 के गुमनाम डेटा एनालिटिक्स के लिए रखें"
    ],
    true, false
  );

  // =========================================================================
  // SECTION 6: DATASET, KNOWLEDGE BASE & UPLOAD / डेटासेट और अपलोड फीचर
  // =========================================================================
  form.addPageBreakItem()
    .setTitle("Section 6: Dataset & Knowledge Base Improvements | भाग 6: डेटासेट और ज्ञान भंडार सुधार")
    .setHelpText("Audit found only 8 clinical protocols, 12 symptoms, and 25 unmatched SPG remedies.\nऑडिट में केवल 8 रोग प्रोटोकॉल, 12 लक्षण और 25 अनमैच्ड SPG दवाएं मिलीं।");

  addMCQ(
    "DATA-01: How many verified disease treatment protocols do you want to provide for Version 1? | वर्ज़न 1 के लिए आप कितने सत्यापित रोग उपचार प्रोटोकॉल प्रदान करेंगे?",
    "Currently only 8 conditions exist in DOCTOR_APPROVED_DATASET. | अभी केवल 8 रोगों के प्रोटोकॉल उपलब्ध हैं।",
    [
      "Top 20–30 Common Outpatient Diseases (Diabetes, BP, Asthma, Arthritis, Liver, PCOD, etc.) | शीर्ष 20–30 सामान्य रोग (शुगर, बीपी, दमा, गठिया, लिवर, PCOD आदि)",
      "50+ Comprehensive Clinical Protocols | 50+ विस्तृत क्लिनिकल प्रोटोकॉल",
      "100+ Full Encyclopedia Protocols | 100+ संपूर्ण प्रोटोकॉल"
    ],
    true, false
  );

  addMCQ(
    "DATA-02: In the 60 SPG formulations table, 25 have no Core Table match and all 60 are marked 'not clinically validated'. How should the AI treat them? | 60 SPG दवाओं में से 25 का कोर टेबल से मिलान नहीं है। AI को इनका उपयोग कैसे करना चाहिए?",
    "Found in spgFormulationsData.ts. | यह स्थिति spgFormulationsData.ts में पाई गई है।",
    [
      "Hide unvalidated SPG entries from Patient Chat until Doctor validates them | जब तक डॉक्टर सत्यापित न करें, तब तक मरीज़ों को न दिखाएं (केवल डॉक्टर देखें)",
      "Doctor will review and validate all 60 SPG entries before launch | लॉन्च से पहले डॉक्टर सभी 60 SPG प्रविष्टियों को सत्यापित करेंगे",
      "Allow AI to reference them with a 'Historical Reference' tag | 'ऐतिहासिक संदर्भ' टैग के साथ AI को दिखाने की अनुमति दें"
    ],
    true, false
  );

  addChecks(
    "DATA-03: Which missing safety & clinical fields must be added to the Medicine Database? | दवा डेटाबेस में कौन सी अधूरी सुरक्षा जानकारी जोड़ी जानी चाहिए?",
    "Currently missing from the 38 Core Remedies table. | वर्तमान 38 मुख्य दवाओं की तालिका में यह जानकारी नहीं है।",
    [
      "Pregnancy & Lactation Safety Flags | गर्भावस्था और स्तनपान सुरक्षा चेतावनी",
      "Pediatric / Age-based Dilution & Drop Rules | बच्चों और उम्र के अनुसार डायल्यूशन और बूंदों के नियम",
      "Allopathic Drug Interactions & Time Gap Rules (e.g., BP, Sugar, Blood Thinners) | एलोपैथिक दवाओं के साथ अंतराल और सावधानियाँ",
      "Verified Hindi & Marathi Remedy Names & Descriptions | दवाओं और अंगों के सत्यापित हिंदी और मराठी नाम",
      "Strict Contraindications for Electricities (RE, BE, GE, YE, WE) | इलेक्ट्रिकिटी (RE, BE, GE, YE, WE) के उपयोग और मनाही के नियम"
    ],
    true, true
  );

  addMCQ(
    "DATA-04: When Core Table, SPG Table, and Doctor Protocols have overlapping or differing info, which takes priority? | यदि विभिन्न डेटासेट में अलग-अलग जानकारी हो, तो किसे प्राथमिकता मिलनी चाहिए?",
    "Currently all chunks are scored together. | अभी सभी डेटा एक साथ जांचा जाता है।",
    [
      "Strict Hierarchy: 1. Doctor Protocols > 2. Core 38 Table > 3. Validated SPG 60 | सख्त क्रम: 1. डॉक्टर प्रोटोकॉल > 2. कोर 38 तालिका > 3. सत्यापित SPG 60",
      "Always show both Core & SPG side-by-side to Doctors | डॉक्टरों को हमेशा दोनों जानकारी साथ-साथ दिखाएं"
    ],
    true, false
  );

  addMCQ(
    "DATA-05: Should we upgrade search from keyword matching to Hybrid BM25 + Vector Semantic Search (pgvector) for textbooks/PDFs? | क्या हमें टेक्स्टबुक और PDF खोजने के लिए कीवर्ड सर्च को अपग्रेड करके वेक्टर सर्च (pgvector) जोड़ना चाहिए?",
    "Currently knowledgeService.ts uses keyword scoring only (no pgvector embeddings). | अभी केवल कीवर्ड स्कोरिंग का उपयोग होता है।",
    [
      "Yes — We have reference PDFs/books to index using Semantic + BM25 Search | हाँ — हमारे पास किताबें/PDF हैं जिनके लिए वेक्टर सर्च चाहिए",
      "No — Expanding structured Excel/JSON tables is enough for now | नहीं — अभी के लिए संरचित Excel/JSON तालिकाओं को बढ़ाना काफी है"
    ],
    true, false
  );

  addChecks(
    "DATA-06: Which file formats must the Admin Dataset Upload feature support? | एडमिन डेटासेट अपलोड फीचर में कौन से फाइल फॉर्मेट होने चाहिए?",
    "Select all formats your team uses. | आपकी टीम द्वारा उपयोग किए जाने वाले सभी फॉर्मेट चुनें।",
    [
      "Excel (.xlsx / .xls)",
      "CSV (.csv)",
      "PDF Documents (.pdf)",
      "JSON (.json)",
      "Multiple-File Batch Upload | एक साथ कई फाइलें अपलोड करने की सुविधा"
    ],
    true, false
  );

  addChecks(
    "DATA-07: Which validation controls are required during Dataset Upload? | डेटासेट अपलोड करते समय कौन से जांच (Validation) नियंत्रण होने चाहिए?",
    "Ensures bad data does not break the AI. | ताकि गलत डेटा AI के उत्तर खराब न करे।",
    [
      "Data Preview table before final import | इम्पोर्ट से पहले डेटा प्रीव्यू टेबल",
      "Interactive Column Mapping (Match Excel columns to DB fields) | कॉलम मैपिंग (Excel कॉलम को डेटाबेस से जोड़ना)",
      "Automatic Duplicate Record Detection | डुप्लीकेट रिकॉर्ड की स्वचालित पहचान",
      "Row-by-row Error Report & Inline Manual Correction | त्रुटि रिपोर्ट और अपलोड से पहले सुधार का विकल्प",
      "Mandatory Doctor Approval before dataset goes live to chatbot | चैटबॉट पर लाइव होने से पहले डॉक्टर की अनिवार्य मंजूरी",
      "Dataset Version History & 1-Click Rollback | डेटासेट वर्ज़न इतिहास और पुराने वर्ज़न पर वापस जाने (Rollback) की सुविधा"
    ],
    true, true
  );

  addMCQ(
    "DATA-08: Who should have permission to Upload vs. Approve vs. Delete datasets? | डेटासेट अपलोड, मंजूर (Approve) और डिलीट करने का अधिकार किसे होना चाहिए?",
    "Separating data entry from medical sign-off. | डेटा एंट्री और मेडिकल मंजूरी को अलग रखने के लिए।",
    [
      "Admin/Assistant Uploads -> Verified Doctor Approves & Publishes -> Super Admin Deletes | एडमिन/सहायक अपलोड करें -> डॉक्टर मंजूर और लाइव करें -> सुपर एडमिन डिलीट करें",
      "Only Doctors can Upload, Approve, and Delete | केवल डॉक्टर ही अपलोड, मंजूर और डिलीट करें",
      "Super Admin can do everything | सुपर एडमिन सब कुछ कर सके"
    ],
    true, false
  );

  form.addParagraphTextItem()
    .setTitle("DATA-09: List all Excel, CSV, PDF files or Historical Case Archives you currently have ready to share | आपके पास अभी कौन-कौन सी Excel, CSV, PDF फाइलें या पुराने केस रिकॉर्ड उपलब्ध हैं?")
    .setHelpText("E.g., Materia Medica books, clinic register spreadsheets, Hindi/Marathi symptom lists. | जैसे: मटेरिया मेडिका किताबें, क्लिनिक रजिस्टर आदि।");

  // =========================================================================
  // SECTION 7: PLATFORM VISION, SAFETY & EXPECTATIONS / प्लेटफ़ॉर्म विज़न
  // =========================================================================
  form.addPageBreakItem()
    .setTitle("Section 7: Client Vision, Safety & Expectations | भाग 7: क्लाइंट विज़न, सुरक्षा और अपेक्षाएँ")
    .setHelpText("Defining the core product boundary, accuracy standards, and launch roadmap.\nप्लेटफ़ॉर्म के मुख्य उद्देश्य, सुरक्षा नियम और लॉन्च योजना को तय करने के लिए।");

  addMCQ(
    "VISION-01: What is the #1 Primary Purpose of Electropathy AI at launch? | लॉन्च के समय Electropathy AI का सबसे मुख्य उद्देश्य क्या है?",
    "Defines the central product experience. | इससे पूरे उत्पाद की दिशा तय होती है।",
    [
      "Hybrid Tele-Consultation Clinic (Patient intake/triage -> Doctor review & approval) | हाइब्रिड टेली-परामर्श क्लिनिक (मरीज़ के लक्षण संग्रह -> डॉक्टर द्वारा समीक्षा और मंजूरी)",
      "Doctor Clinical Decision-Support Copilot (Internal clinic tool for Doctors) | डॉक्टर क्लिनिकल सहायता टूल (केवल डॉक्टरों के आंतरिक उपयोग के लिए)",
      "Public Patient Wellness & Educational Chatbot | आम जनता के लिए इलेक्ट्रोपैथी जानकारी और स्वास्थ्य चैटबॉट"
    ],
    true, false
  );

  addMCQ(
    "VISION-02: Should the Patient Chatbot suggest specific Electropathy remedies & dilutions directly without Doctor review? | क्या पेशेंट चैटबॉट को डॉक्टर की समीक्षा के बिना सीधे दवा और डायल्यूशन बताने चाहिए?",
    "CRITICAL LEGAL/CLINICAL DECISION: Currently patientChatService explains dataset remedies directly. | महत्वपूर्ण निर्णय: अभी चैटबॉट डेटासेट से दवा की जानकारी सीधे बताता है।",
    [
      "Informational Only: Collect symptoms & explain general care, but hold remedy prescriptions for Doctor approval | केवल जानकारी: लक्षण समझें और सामान्य देखभाल बताएं, लेकिन दवा की सलाह डॉक्टर की मंजूरी के बाद ही दें",
      "Guided Wellness: Explain doctor-approved general remedies with clear disclaimer | मार्गदर्शित सलाह: स्पष्ट चेतावनी (Disclaimer) के साथ डॉक्टर-स्वीकृत सामान्य दवाएं बताएं",
      "Restrict specific dilutions (D1–D30) & drops to Doctor-approved prescriptions only | विशिष्ट डायल्यूशन और बूंदों की मात्रा केवल डॉक्टर के प्रिस्क्रिप्शन तक सीमित रखें"
    ],
    true, false
  );

  addChecks(
    "VISION-03: What must the AI NEVER do or automate? (Select all hard boundaries) | AI को क्या कभी नहीं करना चाहिए? (सभी सख्त नियम चुनें)",
    "Protects patient safety and medical compliance. | मरीज़ की सुरक्षा और कानूनी नियमों के लिए।",
    [
      "Never claim a definitive medical diagnosis | कभी भी अंतिम बीमारी का निदान (Diagnosis) घोषित न करे",
      "Never advise stopping or changing existing allopathic medicines | कभी भी चल रही एलोपैथिक दवा बंद करने या बदलने की सलाह न दे",
      "Never auto-finalize a prescription without Doctor sign-off | बिना डॉक्टर के हस्ताक्षर के कोई भी प्रिस्क्रिप्शन अंतिम न करे",
      "Never suggest pediatric (children) or pregnancy dosages automatically | बच्चों या गर्भवती महिलाओं की खुराक अपने-आप न बताए",
      "Never show internal AI confidence scores or unverified datasets to patients | मरीज़ों को आंतरिक AI स्कोर या असत्यापित डेटा न दिखाए"
    ],
    true, true
  );

  addMCQ(
    "VISION-04: How will Dr. Wandhare validate chatbot accuracy before going live? | लाइव होने से पहले डॉ. वांधरे चैटबॉट की सटीकता की जांच कैसे करेंगे?",
    "Establishes clinical sign-off criteria. | क्लिनिकल स्वीकृति मानदंड तय करने के लिए।",
    [
      "Test against 30–50 real sample cases across EN/HI/MR until Doctor signs off (>90% accuracy) | अंग्रेजी/हिंदी/मराठी में 30–50 वास्तविक मामलों पर परीक्षण (90%+ संतुष्टि तक)",
      "Closed Beta with 10–20 clinic patients under Doctor supervision | डॉक्टर की देखरेख में 10–20 मरीज़ों के साथ क्लोज्ड बीटा टेस्ट",
      "Both (Internal 50-case validation + Closed Beta) | दोनों (50 केस परीक्षण + क्लोज्ड बीटा)"
    ],
    true, false
  );

  addMCQ(
    "VISION-05: Expected user volume at launch & over 12 months? | लॉन्च के समय और 12 महीनों में कितने उपयोगकर्ताओं की उम्मीद है?",
    "Needed to size PostgreSQL hosting and upgrade from Gemini Free Tier (which currently hits 429 rate limits). | डेटाबेस और पेड AI API क्षमता तय करने के लिए आवश्यक।",
    [
      "Small Clinic Pilot (Up to 50–100 patients/day) | छोटा क्लिनिक पायलट (रोज़ 50–100 मरीज़)",
      "Growing Multi-Clinic Platform (100–1,000 patients/day) | बढ़ता मल्टी-क्लिनिक प्लेटफ़ॉर्म (रोज़ 100–1,000 मरीज़)",
      "Large-Scale Public Platform (1,000+ patients/day) | बड़ा सार्वजनिक प्लेटफ़ॉर्म (रोज़ 1,000+ मरीज़)"
    ],
    true, false
  );

  addMCQ(
    "VISION-06: Where must patient medical data be hosted & stored? | मरीज़ों का मेडिकल डेटा कहाँ होस्ट और स्टोर होना चाहिए?",
    "Currently configured for Supabase ap-northeast-1; currently falling back to memory due to unreachable DB URL. | वर्तमान में Supabase कनेक्शन की समस्या है।",
    [
      "Strictly India Region Cloud Servers (e.g., Mumbai AWS / India PostgreSQL) | केवल भारत के सर्वर पर (जैसे मुंबई क्लाउड सर्वर)",
      "Any secure encrypted global PostgreSQL cloud | कोई भी सुरक्षित एन्क्रिप्टेड क्लाउड सर्वर",
      "Clinic Local Server / On-Premise | क्लिनिक के अपने लोकल सर्वर पर"
    ],
    true, false
  );

  addChecks(
    "VISION-07: Which external integrations are needed in Version 1 vs. later? | वर्ज़न 1 में कौन से बाहरी इंटीग्रेशन (Integrations) चाहिए?",
    "Currently only BlackSMS OTP is integrated. | अभी केवल BlackSMS OTP जुड़ा है।",
    [
      "WhatsApp Business API (Reminders & PDF prescriptions) | WhatsApp बिज़नेस API (रिमाइंडर और PDF भेजने के लिए)",
      "Online Payment Gateway (UPI / Razorpay for paid consultations) | ऑनलाइन पेमेंट गेटवे (UPI / Razorpay परामर्श शुल्क के लिए)",
      "Email Notifications (SendGrid / SMTP) | ईमेल नोटिफिकेशन",
      "None right now (Keep SMS OTP only for Version 1) | अभी कोई नहीं (वर्ज़न 1 में केवल SMS OTP रखें)"
    ],
    true, true
  );

  addMCQ(
    "VISION-08: What is your Business / Access Model? | प्लेटफ़ॉर्म का बिज़नेस और एक्सेस मॉडल क्या होगा?",
    "Determines whether payment walls or subscription tiers are needed. | इससे तय होगा कि पेमेंट या सब्सक्रिप्शन सिस्टम बनाना है या नहीं।",
    [
      "Free Patient Triage -> Paid Clinic / Online Doctor Consultation | मरीज़ के लिए चैट मुफ्त -> डॉक्टर परामर्श के लिए शुल्क",
      "Completely Free Clinic Tool for Patients | मरीज़ों के लिए पूरी तरह से मुफ्त क्लिनिक टूल",
      "Paid Subscription for Doctors / Students | डॉक्टरों / छात्रों के लिए मासिक सब्सक्रिप्शन"
    ],
    true, true
  );

  form.addParagraphTextItem()
    .setTitle("VISION-09: Target Launch Timeline & Any Features Strictly NOT Wanted in Version 1 | लॉन्च की अनुमानित तारीख और वे फीचर्स जो आपको वर्ज़न 1 में बिल्कुल नहीं चाहिए")
    .setHelpText("E.g., Launch in 6 weeks; skip Mobile App & Student Quizzes for V1. | जैसे: 6 सप्ताह में लॉन्च; वर्ज़न 1 में मोबाइल ऐप और छात्र क्विज़ छोड़ दें।");

  var editUrl = form.getEditUrl();
  var publishedUrl = form.getPublishedUrl();

  Logger.log("================================================================");
  Logger.log("✅ BILINGUAL (EN + HI) MCQ DISCOVERY FORM CREATED!");
  Logger.log("📝 Edit Link (Admin): " + editUrl);
  Logger.log("🔗 Shareable Link (Send to Client): " + publishedUrl);
  Logger.log("================================================================");
}
