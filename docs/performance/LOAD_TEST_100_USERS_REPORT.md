# 100-Concurrent-User Load Test Report

> **Raw Data Source**: [`docs/testing/raw_load_100_benchmark.json`](../testing/raw_load_100_benchmark.json)  
> **Important Methodological Note**: External Gemini calls were stubbed during the 100-VU backend test so metrics measure genuine Express + Prisma + PostgreSQL concurrency; a separate **5-concurrent live Gemini API probe** was executed immediately afterward against Google Gemini.

## 1. Test Configuration
- **Server**: Compiled Node.js/Express backend on localhost connected to **remote Supabase PostgreSQL pool (`aws-0-ap-northeast-1.pooler.supabase.com`)**.
- **Load Profile**: **`100` concurrent virtual users** (`85` Doctors + `15` Admins), 3 realistic requests each = **`300` total requests** with staggered think times.

## 2. Measured 100-VU Results (`raw_load_100_benchmark.json`)
| Metric | Measured Value |
| :--- | :--- |
| Total Requests / HTTP Errors | **`300` / `0` (`0%` error rate, 300/300 HTTP `200 OK`)** |
| Total Wall Time & Throughput | **`20,993 ms`** · **`14.29 req/s`** |
| Overall Latency (`min` / `p50` / `p95` / `p99` / `max`) | `2,410 ms` / **`4,408.23 ms`** / **`12,803.68 ms`** / **`13,170.48 ms`** / `13,348.81 ms` |
| Process Memory (`RSS before -> after` / `Heap after`) | `296.8 MB` -> **`325.4 MB`** / **`78.7 MB`** |
| CPU Time (`user` / `system`) | `2,387 ms` / `253 ms` |

## 3. Endpoint Latency Breakdown
| Endpoint | Requests | `p50` (ms) | `p95` (ms) | `max` (ms) |
| :--- | :---: | :---: | :---: | :---: |
| `doctor_medical_library` | 85 | `3,411.26` | `4,220.00` | `4,287.89` |
| `admin_audit_logs` | 15 | `4,314.78` | `4,392.15` | `4,392.15` |
| `doctor_patients_search` | 85 | `4,357.77` | `5,024.64` | `5,091.20` |
| `admin_reports_30d` | 15 | `4,919.19` | `5,954.41` | `5,954.41` |
| `admin_overview` | 15 | `10,263.35` | `12,821.81` | `12,821.81` |
| `doctor_dashboard` | 85 | `12,666.16` | `13,155.03` | `13,348.81` |

## 4. Separate Live External Gemini Concurrency (5 Parallel Requests)
- Result: **`5/5 OK`** (`200`), latencies **`969 ms`**, **`1,084 ms`**, **`1,285 ms`**, **`1,372 ms`**, **`1,405 ms`** (`gemini-2.5-flash`, `149` tokens each).

## 5. Bottleneck Diagnosis
- CPU (`2.38s`) and Heap (`78.7 MB`) remained light, proving Node.js is **not** CPU-bound.
- Tail latency (`p50=4.4s`, `doctor_dashboard p95=13.1s`) comes from multi-query sequential database round-trips executing from macOS over the WAN (~`150–250 ms` RTT per query) to the remote Tokyo Supabase pooler combined with finite `pgPool` connection concurrency.
