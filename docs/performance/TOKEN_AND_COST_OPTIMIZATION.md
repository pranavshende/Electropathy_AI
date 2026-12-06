# Token & AI Cost Optimization

## 1. Implemented Optimizations (`geminiService.ts`, `clinicalCopilotService.ts`)
- **Zero-PHI TTL Cache**: Non-patient general reference queries use in-memory cache (`allowZeroPhiCache: true`) while patient-specific calls strictly bypass shared caches (`allowZeroPhiCache: false`) to prevent cross-patient leakage.
- **Compact Context Prompting**: Patient prompt omits empty `"None reported"` fields, caps recent investigations to `4` items, caps prior turns to `4` truncated snippets (`120` chars), and slices RAG chunks to `280` chars (`360` on red flags).
- **Live Telemetry Tracking (`AITelemetryLog`)**: Logs model, `promptTokens`, `outputTokens`, `totalTokens`, `estimatedCostUsd` (`$0.30/1M` input, `$2.50/1M` output), and latency non-blockingly.

## 2. Measured Telemetry (`docs/testing/raw_clinical_eval_100.json` + `raw_load_100_benchmark.json`)
- Cumulative logged live Gemini calls in verification run (`6` calls across clinical & multilingual probes):
  - `totalPromptTokens`: **`704`**
  - `totalOutputTokens`: **`1,005`**
  - `totalTokens`: **`1,709`** (~`285` tokens/call average)
  - `avgLatencyMs`: **`1,317 ms`**
  - `totalEstimatedCostUsd`: **`$0.002724`** (~`\$0.00045` per call)
- 5-concurrent live Gemini burst (`raw_load_100_benchmark.json`): **`5/5 OK`**, `969–1,405 ms`, `149` total tokens each.
