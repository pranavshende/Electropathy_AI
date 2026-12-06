# Scalability Analysis & Bottleneck Roadmap

1. **Observed 100-VU Constraint (Network RTT + Pool Contention)**:
   - Under `100` simultaneous users (`raw_load_100_benchmark.json`), error rate is `0%`, RSS stays `325.4 MB`, and `doctor_dashboard` / `admin_overview` spike to `10–13s p95` primarily due to ~`180ms` WAN RTT between local test runner and Tokyo Supabase pooler across multi-query endpoints.
2. **Immediate Production Recommendations (Without Code Rewrite)**:
   - **Co-locate Compute & Database**: Deploy Render API service in the exact same cloud region as Supabase (`ap-northeast-1` or co-located region) to drop per-query RTT from ~`180 ms` to `<2 ms` (eliminating ~95% of `doctor_dashboard` wall latency).
   - **Dashboard Query Consolidation**: Short-TTL (`15–30s`) per-doctor read cache or consolidated SQL CTE for `getDoctorDashboard` / `getAdminOverview` would reduce DB queries per page load from 6+ to 1–2.
   - **External Gemini Rate Limits**: Enforce per-doctor soft burst limits and keep SSE + deterministic fallback active to handle upstream `429` spikes smoothly.
