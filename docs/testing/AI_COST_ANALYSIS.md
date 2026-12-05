# Phase 6B: AI Cost Analysis & Scaling Economics

> **Pricing Source:** Official Google AI Gemini API Standard Paid Pricing for **`gemini-2.5-flash`** (verified via Google AI pricing documentation):  
> - **Input Tokens:** **\$0.30 per 1,000,000 tokens** (`$0.0000003 / token`)  
> - **Output Tokens (incl. thinking/reasoning tokens):** **\$2.50 per 1,000,000 tokens** (`$0.0000025 / token`)  
> - **Context Caching Read:** **\$0.03 per 1,000,000 tokens** *(available if explicit Gemini context caching is later enabled for huge static manuals)*

---

## 1. Per-Consultation & Per-Doctor Cost Math (Before vs After Prompt Optimization)

### Assumptions (Transparently Stated — Derived From Measured Prompt Telemetry + Typical Structured JSON Output)
- **Measured Input Tokens (`raw_baseline_audit.json` vs `raw_post_fix_audit.json`):** `1,306 tokens` (Baseline) -> **`786 tokens`** (Post-Optimization) per consultation AI turn (`-39.8%`).
- **Estimated Average Output Tokens per Consultation Turn:** `~550 tokens` (JSON draft brief, 2–3 differentials, 10-part draft summary, extracted facts; actual `WF-15` live text response was 518 Marathi chars ≈ 130–200 tokens, complex structured JSON uses ~450–650 tokens).
- **Per-Turn AI Unit Cost (`gemini-2.5-flash`):**
  - **Before Optimization:** `(1,306 × $0.30 + 550 × $2.50) / 1,000,000` = `($0.000392 + $0.001375)` = **\$0.001767 / turn**
  - **After Optimization:** `(786 × $0.30 + 550 × $2.50) / 1,000,000` = `($0.000236 + $0.001375)` = **\$0.001611 / turn** (plus `allowZeroPhiCache` avoids 100% of repeat General Knowledge token costs!).

---

## 2. Monthly Clinic Cost Projections (Estimate — Not Live Billing Ledger)

Assume **1 active Doctor completes 20 consultations/day** (`26 working days/month` = `520 consultations/month`), averaging **2 AI Copilot turns + 1 General Knowledge lookup per consultation**:
- **Gross Turns/Doctor/Month:** `1,040` Consultation Copilot turns + `520` General Knowledge queries = `1,560` AI calls.
- Assume `allowZeroPhiCache` serves ~35% of recurring General Knowledge queries (`~182` cached calls/doctor/month -> zero LLM token charge).

| Scale Tier | Active Doctors | Monthly Consultations | Monthly Paid AI Calls | Baseline Monthly Cost (Unoptimized) | Post-Fix Monthly Cost (Optimized + Cache) | Monthly Savings |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Solo Clinic** | 1 | 520 | ~1,378 net | ~\$2.76 / mo | ~\$2.22 / mo | **~19.5%** |
| **Small Polyclinic** | 10 | 5,200 | ~13,780 net | ~\$27.57 / mo | ~\$22.20 / mo | **~19.5%** |
| **Mid-Size Hospital Network** | 100 | 52,000 | ~137,800 net | ~\$275.65 / mo | ~\$221.99 / mo | **~19.5%** |
| **Large Regional Network** | 1,000 | 520,000 | ~1,378,000 net | ~\$2,756.52 / mo | ~\$2,219.90 / mo | **~19.5%** |

### Key Cost-Control Observations
1. **Output Tokens Dominate (`~85%` of total cost):** At `\$2.50/1M` output vs `\$0.30/1M` input, trimming input tokens yields ~10% direct dollar savings while **output conciseness + General Knowledge caching** drives the largest cost leverage!
2. **Hard Cost Ceiling Protected:** Per-doctor daily token budget (`MAX_DOCTOR_DAILY_TOKENS = 250,000`, enforced in [geminiService.ts](file:///Volumes/Projects/Electropathy_AI/server/src/services/geminiService.ts)) caps worst-case daily spend at **~<\$0.65/doctor/day** even if a compromised client floods AI endpoints.
3. **Future Output Savings Opportunity (`P2`):** Adding explicit `"concise phrasing"` + disabling unnecessary thinking tokens (`thinkingBudget: 0` on simple extraction/follow-up turns if needed) could reduce output token spend another ~30–40%.
