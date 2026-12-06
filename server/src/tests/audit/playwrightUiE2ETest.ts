import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import bcrypt from 'bcryptjs';
import { chromium } from 'playwright-core';
import authRoutes from '../../routes/authRoutes.js';
import doctorRoutes from '../../routes/doctorRoutes.js';
import adminRoutes from '../../routes/adminRoutes.js';
import { prisma, pgPool } from '../../db/prisma.js';
import { geminiService } from '../../services/geminiService.js';
import { smsService } from '../../services/smsService.js';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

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

async function runPlaywrightE2E() {
  console.log('\n======================================================');
  console.log('🌐  CHROMIUM PLAYWRIGHT FULL-STACK UI E2E TEST SUITE');
  console.log('======================================================\n');

  const suffix = Date.now().toString().slice(-6);
  const passwordPlain = 'Playwright#2026';
  const passwordHash = await bcrypt.hash(passwordPlain, 10);

  const adminUser = await prisma.user.create({
    data: {
      mobileNumber: `+919501${suffix}`,
      email: `pw-admin-${suffix}@electropathy.ai`,
      fullName: 'Playwright Admin',
      passwordHash,
      role: 'admin',
      accountStatus: 'active',
      isActive: true,
    },
  });

  const ordinaryDoc = await prisma.user.create({
    data: {
      mobileNumber: `+919502${suffix}`,
      email: `pw-doc-${suffix}@electropathy.ai`,
      fullName: 'Dr. Playwright Ordinary',
      passwordHash,
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: {
        create: {
          verificationStatus: 'verified',
          verifiedAt: new Date(),
          canVerifyReferences: false,
          registrationNo: `PW-DOC-${suffix}`,
          clinicName: 'Samata Clinic',
        },
      },
    },
    include: { doctorProfile: true },
  });

  const reviewerDoc = await prisma.user.create({
    data: {
      mobileNumber: `+919503${suffix}`,
      email: `pw-rev-${suffix}@electropathy.ai`,
      fullName: 'Dr. Playwright Reviewer',
      passwordHash,
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: {
        create: {
          verificationStatus: 'verified',
          verifiedAt: new Date(),
          canVerifyReferences: true,
          registrationNo: `PW-REV-${suffix}`,
          clinicName: 'Editorial Review Clinic',
        },
      },
    },
    include: { doctorProfile: true },
  });

  const pendingDoc = await prisma.user.create({
    data: {
      mobileNumber: `+919504${suffix}`,
      email: `pw-pend-${suffix}@electropathy.ai`,
      fullName: 'Dr. Playwright Pending',
      passwordHash,
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: {
        create: {
          verificationStatus: 'pending',
          registrationNo: `PW-PEND-${suffix}`,
        },
      },
    },
    include: { doctorProfile: true },
  });

  // Ensure deterministic fast responses during Chromium UI interactions
  const origText = geminiService.generateText.bind(geminiService);
  const origStream = geminiService.streamText.bind(geminiService);
  const origJson = geminiService.generateStructuredJson.bind(geminiService);
  const origSms = smsService.sendOtp.bind(smsService);
  const capturedOtps = new Map<string, string>();
  smsService.sendOtp = async (mobileNumber: string, otp: string) => {
    const clean = mobileNumber.replace(/\D/g, '').slice(-10);
    capturedOtps.set(clean, otp);
    return { success: true, message: 'Captured in Playwright test sandbox', requestId: 'pw_' + Date.now() };
  };

  geminiService.generateText = async () => ({
    text: 'Scrofoloso 1 (S1) supports lymphatic equilibrium per verified Electropathy Materia Medica.',
    model: 'gemini-2.5-flash',
    latencyMs: 12,
    usage: { promptTokens: 120, outputTokens: 25, totalTokens: 145, cacheHit: false },
  });
  geminiService.streamText = async (_p: string, _s: string, cb: any) => {
    cb?.onToken?.('Scrofoloso 1 (S1) ');
    cb?.onToken?.('is referenced in verified lymphatic literature.');
    return {
      text: 'Scrofoloso 1 (S1) is referenced in verified lymphatic literature.',
      model: 'gemini-2.5-flash',
      latencyMs: 15,
      ttftMs: 5,
      aborted: false,
      usage: { promptTokens: 120, outputTokens: 25, totalTokens: 145, cacheHit: false },
    };
  };
  geminiService.generateStructuredJson = async <T,>() =>
    ({
      data: {
        clinicalBrief: 'Draft respiratory differential & reference prepared.',
        needsMoreInfo: false,
        followUpQuestions: ['Any night sweats?'],
        differentials: [
          {
            conditionName: 'Acute Pharyngitis',
            supportingFindings: ['Dry cough', 'Throat irritation'],
            opposingFindings: [],
            missingInfo: [],
            followUpQuestions: [],
            suggestedInvestigations: ['CBC'],
            clinicalUrgency: 'routine',
            citations: ['S1'],
            limitations: 'Clinician confirmation required.',
          },
        ],
        treatmentDraft: {
          status: 'ai_draft',
          assessmentSummary: 'Upper airway evaluation.',
          evidenceBasedOptions: [{ name: 'Warm saline gargles', rationale: 'Supportive', evidenceLevel: 'Class I' }],
          electropathyOptions: [{ remedyCode: 'S1', name: 'Scrofoloso 1', dilution: 'D3', rationale: 'Mucosal lymphatic axis', evidenceClass: 'Traditional Reference' }],
          supportingRationale: 'Matched clinical reference.',
          electropathyRemedyDetails: 'S1 D3',
          evidenceQualityAndCitations: ['S1'],
          risksAndContraindications: ['Screen allergies first'],
          potentialInteractions: ['None reported'],
          monitoringConsiderations: ['Monitor symptom trajectory'],
          followUpRecommendations: 'Review in 5 days.',
          doctorVerificationChecklist: ['Confirm allergies'],
        },
        extractedFacts: [],
      } as unknown as T,
      model: 'gemini-2.5-flash',
      latencyMs: 12,
    });

  const clientDistDir = path.resolve(process.cwd(), '../client/dist-e2e');
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/auth', authRoutes);
  app.use('/api/doctor', doctorRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/auth', authRoutes);
  app.use('/doctor', doctorRoutes);
  app.use('/admin', adminRoutes);
  app.use(express.static(clientDistDir));
  app.use((_req, res) => {
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const appUrl = `http://127.0.0.1:${addr.port}`;

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const createdPatientNames: string[] = [];

  try {
    // --- A. Pending Doctor UI Check ---
    const ctxPending = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pagePend = await ctxPending.newPage();
    pagePend.on('pageerror', (e) => pageErrors.push(e.message));
    await pagePend.goto(appUrl, { waitUntil: 'networkidle' });

    await pagePend.fill('input[placeholder*="doctor@clinic.com"]', pendingDoc.email!);
    await pagePend.fill('input[placeholder="Enter your password"]', passwordPlain);
    await pagePend.click('button[type="submit"]');
    await pagePend.waitForSelector('input[placeholder*="6-digit"]', { timeout: 10000 });
    const otpPend = capturedOtps.get(pendingDoc.mobileNumber.replace(/\D/g, '').slice(-10)) || '';
    await pagePend.fill('input[placeholder*="6-digit"]', otpPend);
    await pagePend.click('button[type="submit"]');
    await pagePend.waitForSelector('text=awaiting Administrator verification', { timeout: 10000 });
    assert(true, 'Pending Doctor UI displays non-technical verification pending state cleanly');
    await ctxPending.close();

    // --- B. Ordinary Doctor Desktop (1440x900) Full Clinical Workflow ---
    const ctxDoc = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctxDoc.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.goto(appUrl, { waitUntil: 'networkidle' });
    await page.fill('input[placeholder*="doctor@clinic.com"]', ordinaryDoc.email!);
    await page.fill('input[placeholder="Enter your password"]', passwordPlain);
    await page.click('button[type="submit"]');
    await page.waitForSelector('input[placeholder*="6-digit"]', { timeout: 10000 });
    const otpDoc = capturedOtps.get(ordinaryDoc.mobileNumber.replace(/\D/g, '').slice(-10)) || '';
    await page.fill('input[placeholder*="6-digit"]', otpDoc);
    await page.click('button[type="submit"]');

    await page.waitForSelector('nav[aria-label="Doctor navigation"]', { timeout: 12000 });
    const docNavCount = await page.locator('nav[aria-label="Doctor navigation"] button').count();
    const docNavLabels = await page.locator('nav[aria-label="Doctor navigation"] button').allTextContents();
    const hasNoPatientHistoryInSidebar = !docNavLabels.some((l) => l.includes('Patient History'));
    const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert(docNavCount === 6 && hasNoPatientHistoryInSidebar, `Doctor sidebar has exact 6 primary nav items (no standalone Patient History): [${docNavLabels.join(', ')}]`);
    assert(!desktopOverflow, 'Desktop 1440x900 layout has zero horizontal overflow');

    // Profile Menu opens cleanly
    await page.click('button[aria-haspopup="menu"]');
    await page.waitForSelector('text=My Profile', { timeout: 5000 });
    assert(true, 'Doctor Profile Menu renders cleanly in sidebar footer');
    await page.click('button[aria-haspopup="menu"]'); // close popover

    // Register Patient via Dashboard '+ Add patient' button -> 8-tab Patient Profile
    await page.click('button:has-text("+ Add patient")');
    await page.waitForSelector('text=Register New Patient', { timeout: 8000 });
    const patientName = `Kavita Kulkarni ${suffix}`;
    createdPatientNames.push(patientName);
    await page.fill('input[placeholder*="Rahul Sharma"]', patientName);
    await page.fill('input[placeholder="+91 or 10-digit"]', `9812${suffix}`);
    // Opt into clinical consent explicitly (no pre-checked consent!)
    const consentCheckboxes = page.locator('input[type="checkbox"]');
    const cbCount = await consentCheckboxes.count();
    for (let i = 0; i < cbCount; i++) {
      const checked = await consentCheckboxes.nth(i).isChecked();
      if (!checked) await consentCheckboxes.nth(i).check();
    }
    await page.click('button:has-text("Save Patient Record")');
    await page.waitForSelector(`text=${patientName}`, { timeout: 12000 });

    // Open Patients directory and open 8-tab PatientClinicalProfile
    await page.locator('nav[aria-label="Doctor navigation"] button:has-text("Patients")').click();
    await page.waitForSelector(`text=${patientName}`, { timeout: 8000 });
    await page.locator(`text=${patientName}`).first().click();
    await page.waitForSelector('text=Medical History', { timeout: 8000 });
    const hasOverviewTab = await page.locator('button:has-text("Overview")').count();
    const hasLabsTab = await page.locator('button:has-text("Vitals & Investigations")').count();
    const hasDocsTab = await page.locator('button:has-text("Reports & Documents")').count();
    assert(hasOverviewTab > 0 && hasLabsTab > 0 && hasDocsTab > 0, '8-Tab Patient Clinical Profile opens cleanly after registration');

    // Navigate to AI Assistant -> General AI SSE streaming response
    await page.locator('nav[aria-label="Doctor navigation"] button:has-text("AI Assistant")').click();
    await page.waitForSelector('input[placeholder*="Ask general medical"]', { timeout: 8000 });
    const chatInput = page.locator('input[placeholder*="Ask general medical"]').first();
    await chatInput.fill('What is Scrofoloso 1 used for?');
    await page.keyboard.press('Enter');
    await page.waitForSelector('text=Scrofoloso 1 (S1)', { timeout: 12000 });
    assert(true, 'General AI Assistant streams and renders response inside Chromium UI');

    // Medical Library: Ordinary doctor must NOT see 'Review Medical References'
    await page.locator('nav[aria-label="Doctor navigation"] button:has-text("Medical Library")').click();
    await page.waitForSelector('input[placeholder*="Search remedies"]', { timeout: 8000 });
    const ordinaryReviewBtnCount = await page.locator('button:has-text("Review Medical References")').count();
    assert(ordinaryReviewBtnCount === 0, 'Ordinary Doctor does NOT see Review Medical References button in Medical Library');

    // Verify Dark Mode toggle in Doctor Profile Menu preserves zero overflow and sets data-theme="dark"
    await page.locator('aside button[aria-haspopup="menu"]').first().click();
    await page.locator('button:has-text("Appearance")').first().click();
    const docTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    assert(docTheme === 'dark', `Doctor Profile Menu toggles Dark Mode (theme=${docTheme})`);
    const darkDesktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert(!darkDesktopOverflow, 'Dark Mode Desktop Doctor Workspace has zero horizontal overflow');
    // Toggle back to Light Mode so subsequent defaults remain clean
    await page.locator('button:has-text("Appearance")').first().click();

    // Check Mobile Viewport (390x844) responsiveness
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert(!mobileOverflow, 'Mobile 390x844 Doctor Workspace has zero horizontal overflow');
    await ctxDoc.close();

    // --- C. Authorized Reviewer Sees Review Queue ---
    const ctxRev = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageRev = await ctxRev.newPage();
    pageRev.on('pageerror', (e) => pageErrors.push(e.message));
    await pageRev.goto(appUrl, { waitUntil: 'networkidle' });
    await pageRev.fill('input[placeholder*="doctor@clinic.com"]', reviewerDoc.email!);
    await pageRev.fill('input[placeholder="Enter your password"]', passwordPlain);
    await pageRev.click('button[type="submit"]');
    await pageRev.waitForSelector('input[placeholder*="6-digit"]', { timeout: 10000 });
    const otpRev = capturedOtps.get(reviewerDoc.mobileNumber.replace(/\D/g, '').slice(-10)) || '';
    await pageRev.fill('input[placeholder*="6-digit"]', otpRev);
    await pageRev.click('button[type="submit"]');
    await pageRev.waitForSelector('nav[aria-label="Doctor navigation"]', { timeout: 10000 });
    await pageRev.locator('nav[aria-label="Doctor navigation"] button:has-text("Medical Library")').click();
    await pageRev.waitForSelector('button:has-text("Review Medical References")', { timeout: 8000 });
    assert(true, 'Authorized Reviewer Doctor sees Review Medical References queue in Medical Library');
    await ctxRev.close();

    // --- D. Admin Portal Desktop + Mobile UI Check ---
    const ctxAdmin = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageAdm = await ctxAdmin.newPage();
    pageAdm.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    pageAdm.on('pageerror', (e) => pageErrors.push(e.message));

    await pageAdm.goto(appUrl, { waitUntil: 'networkidle' });
    await pageAdm.click('button:has-text("Admin Portal")');
    await pageAdm.fill('input[placeholder*="admin@electropathy.ai"]', adminUser.email!);
    await pageAdm.fill('input[placeholder="Enter your password"]', passwordPlain);
    await pageAdm.click('button[type="submit"]');
    await pageAdm.waitForSelector('input[placeholder*="6-digit"]', { timeout: 10000 });
    const otpAdm = capturedOtps.get(adminUser.mobileNumber.replace(/\D/g, '').slice(-10)) || '';
    await pageAdm.fill('input[placeholder*="6-digit"]', otpAdm);
    await pageAdm.click('button[type="submit"]');

    await pageAdm.waitForSelector('nav[aria-label="Admin primary navigation"]', { timeout: 12000 });
    const adminNavCount = await pageAdm.locator('nav[aria-label="Admin primary navigation"] button').count();
    const adminNavLabels = await pageAdm.locator('nav[aria-label="Admin primary navigation"] button').allTextContents();
    assert(adminNavCount === 6, `Admin sidebar has exact 6 primary nav items: [${adminNavLabels.join(', ')}]`);

    // Check AI Quality & Feedback has NO raw system prompt editor
    await pageAdm.locator('nav[aria-label="Admin primary navigation"] button:has-text("AI Quality & Feedback")').click();
    await pageAdm.waitForSelector('text=Clinical Safety Guardrails Locked', { timeout: 8000 });
    const rawPromptCount = await pageAdm.locator('text=System Prompt').count();
    assert(rawPromptCount === 0, 'Ordinary Admin UI has zero raw system prompt editing controls');

    // Check Reports date filter + Doctor Activity table
    await pageAdm.locator('nav[aria-label="Admin primary navigation"] button:has-text("Reports")').click();
    await pageAdm.waitForSelector('text=Doctor Activity Summary', { timeout: 8000 });
    assert(true, 'Admin Reports renders date-range analytics and non-PHI Doctor Activity table');

    // Check Admin Profile Menu & Dark Mode toggle
    await pageAdm.click('button:has-text("Profile & Settings")');
    await pageAdm.waitForSelector('text=Branding & Platform Settings', { timeout: 5000 });
    assert(true, 'Admin Profile Menu opens cleanly from sidebar footer');

    await pageAdm.click('button:has-text("Switch to Dark Mode")');
    const admTheme = await pageAdm.evaluate(() => document.documentElement.getAttribute('data-theme'));
    assert(admTheme === 'dark', `Admin Profile Menu toggles Dark Mode (theme=${admTheme})`);
    const admDarkOverflow = await pageAdm.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert(!admDarkOverflow, 'Dark Mode Desktop Admin Portal has zero horizontal overflow');
    await pageAdm.click('button:has-text("Switch to Light Mode")');

    await pageAdm.setViewportSize({ width: 390, height: 844 });
    await pageAdm.waitForTimeout(200);
    const admMobileOverflow = await pageAdm.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert(!admMobileOverflow, 'Mobile 390x844 Admin Portal has zero horizontal overflow');
    await ctxAdmin.close();

    // Filter out expected benign 401/400 console messages from deliberate error tests if any
    assert(pageErrors.length === 0, `Zero uncaught browser page errors (${pageErrors.length})`, pageErrors);
    assert(consoleErrors.length === 0, `Zero browser console errors (${consoleErrors.length})`, consoleErrors);

    console.log(`\n📊 PLAYWRIGHT CHROMIUM UI E2E RESULTS: ${passed} PASSED, ${failed} FAILED\n`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    geminiService.generateText = origText;
    geminiService.streamText = origStream;
    geminiService.generateStructuredJson = origJson;
    smsService.sendOtp = origSms;
    await browser.close();
    server.close();
    if (createdPatientNames.length > 0) {
      await prisma.patient.deleteMany({ where: { fullName: { in: createdPatientNames } } }).catch(() => {});
    }
    await prisma.user.deleteMany({
      where: { id: { in: [adminUser.id, ordinaryDoc.id, reviewerDoc.id, pendingDoc.id] } },
    }).catch(() => {});
    await prisma.$disconnect();
    await pgPool.end();
  }
}

runPlaywrightE2E().catch((err) => {
  console.error('Fatal Playwright E2E error:', err);
  process.exit(1);
});
