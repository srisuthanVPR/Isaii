# GramaForge AI – Measured Optimization Benchmarks

> **Generated:** 2026-12-07 07:24:25 UTC  
> **Method:** Identical scenario inputs evaluated on Baseline Greedy First-Available vs Google OR-Tools CP-SAT (`ai-service/training/run_benchmarks.py`).  
> **Note:** These are simulated benchmark scenarios, distinguished from live observed factory outcomes.

## 1. Disruption & Capacity Recovery Scenarios (7 Cases)

| Scenario | Demand | Disrupted Units | Greedy Feasible | Greedy Cost | Greedy Time | OR-Tools Feasible | OR-Tools Recovered | OR-Tools Cost | Est. Delay | OR-Tools Solve Time |
|---|---:|---:|---|---:|---:|---|---:|---:|---:|---:|
| 1. Normal Production (No Disruption) | 600 | 0 | Yes | ₹0 | 0.004 ms | Yes | 0 | ₹0 | 0d | Skipped |
| 2. Material Shortage (200-Unit Deficit) | 1000 | 200 | Yes | ₹7728 | 0.036 ms | Yes | 200 | ₹2972 | 0d | 13.27 ms |
| 3. Machine Failure (-400 Units at Lead Cluster) | 1000 | 400 | Yes | ₹11942 | 0.015 ms | Yes | 400 | ₹11944 | 1d | 17.64 ms |
| 4. Artisan Absence (-250 Units) | 800 | 250 | Yes | ₹9919 | 0.013 ms | Yes | 250 | ₹4021 | 1d | 15.35 ms |
| 5. Sudden Demand Increase (+350 Urgent Units) | 950 | 350 | Yes | ₹11508 | 0.012 ms | Yes | 350 | ₹7909 | 1d | 18.45 ms |
| 6. Quality Rejection Rework (180 Units) | 700 | 180 | Yes | ₹6582 | 0.01 ms | Yes | 180 | ₹2675 | 0d | 15.13 ms |
| 7. Insufficient Network Capacity (-650 Units vs 400 Spare) | 1250 | 650 | No (-250) | ₹11942 | 0.018 ms | Partial (-250) | 400 | ₹11944 | 4d | 16.31 ms |

## 2. Fairness-Aware Livelihood Allocation Check
- **Solver:** `google_ortools_fairness_cpsat`
- **Measured Jain's Fairness Index:** `0.646` (1.0 = perfectly balanced workload)
- **Solve Time:** `7.92 ms`
- **Assignments Made:** `4/4` tasks allocated prioritizing underemployed artisans while respecting capacity limits.
