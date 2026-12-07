"""
Internal Benchmarking Script for GramaForge AI.
Compares conventional greedy/single-cluster methods against Google OR-Tools CP-SAT
across all 7 required manufacturing scenarios and writes actual measured results
to docs/BENCHMARK_RESULTS.md.
"""
import os
import sys
import time

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from services.self_healing_service import generate_self_healing_plans
from services.optimization_service import haversine_km
from services.innovation_engines import fairness_aware_livelihood_allocate


def run_all_benchmarks():
    lead = {"cluster_id": "erode", "name": "Erode Collective", "lat": 11.17, "lng": 77.60, "cost_per_unit": 175, "daily_capacity": 120}
    partners = [
        {"cluster_id": "kanchi", "name": "Kanchipuram Looms", "lat": 12.79, "lng": 79.82, "spare_capacity": 200, "cost_per_unit": 185, "livelihood_need_score": 88, "underemployed_artisans": 6},
        {"cluster_id": "madurai", "name": "Madurai Sungudi", "lat": 10.27, "lng": 77.92, "spare_capacity": 200, "cost_per_unit": 170, "livelihood_need_score": 92, "underemployed_artisans": 7},
    ]

    cases = [
        ("1. Normal Production (No Disruption)", 600, 0, 120),
        ("2. Material Shortage (200-Unit Deficit)", 1000, 200, 50),
        ("3. Machine Failure (-400 Units at Lead Cluster)", 1000, 400, 0),
        ("4. Artisan Absence (-250 Units)", 800, 250, 40),
        ("5. Sudden Demand Increase (+350 Urgent Units)", 950, 350, 60),
        ("6. Quality Rejection Rework (180 Units)", 700, 180, 60),
        ("7. Insufficient Network Capacity (-650 Units vs 400 Spare)", 1250, 650, 0),
    ]

    rows = []
    for name, demand, lost, local_spare in cases:
        t0 = time.perf_counter()
        rem = lost
        base_local = min(rem, local_spare)
        rem -= base_local
        base_cost = base_local * 20.0
        for p in partners:
            if rem <= 0:
                break
            take = min(rem, p["spare_capacity"])
            rem -= take
            dist = haversine_km(lead["lat"], lead["lng"], p["lat"], p["lng"])
            base_cost += take * (max(0, p["cost_per_unit"] - lead["cost_per_unit"]) + 4.0 + dist * 1.28 * 0.08)
        base_ms = round((time.perf_counter() - t0) * 1000, 3)

        if lost == 0:
            opt_feasible, opt_rec, opt_short, opt_cost, opt_delay, opt_ms = True, 0, 0, 0.0, 0, None
        else:
            res = generate_self_healing_plans(lost, 10, lead, partners, local_spare, priority="cost")
            best = res["plans"][0]
            opt_feasible = best["feasible"]
            opt_rec = best["recovered_units"]
            opt_short = best["unrecovered_shortage_units"]
            opt_cost = best["additional_cost_inr"]
            opt_delay = best["expected_delay_days"]
            opt_ms = best["solve_ms"]

        opt_time = "Skipped" if opt_ms is None else f"{opt_ms} ms"
        rows.append(
            f"| {name} | {demand} | {lost} | {'Yes' if rem == 0 else f'No (-{rem})'} | ₹{round(base_cost)} | {base_ms} ms | {'Yes' if opt_feasible else f'Partial (-{opt_short})'} | {opt_rec} | ₹{round(opt_cost)} | {opt_delay}d | {opt_time} |"
        )

    # Livelihood Fairness Comparison
    artisans = [
        {"artisan_id": "a1", "name": "Fast Weaver", "skills": ["Handloom Weaving"], "daily_capacity": 15, "voluntary_weekly_goal": 2500, "projected_weekly_earnings": 2400, "current_assigned_units": 16, "piece_rate": 150},
        {"artisan_id": "a2", "name": "Artisan B", "skills": ["Handloom Weaving"], "daily_capacity": 12, "voluntary_weekly_goal": 2500, "projected_weekly_earnings": 900, "current_assigned_units": 6, "piece_rate": 150},
        {"artisan_id": "a3", "name": "Artisan C", "skills": ["Handloom Weaving"], "daily_capacity": 12, "voluntary_weekly_goal": 2500, "projected_weekly_earnings": 750, "current_assigned_units": 5, "piece_rate": 150},
    ]
    tasks = [{"task_id": f"t{i}", "title": f"Batch {i}", "required_skill": "Handloom Weaving", "remaining_units": 10} for i in range(1, 5)]
    fair_out = fairness_aware_livelihood_allocate(artisans, tasks, fairness_weight=0.7)

    docs_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "docs", "BENCHMARK_RESULTS.md"))
    content = f"""# GramaForge AI – Measured Optimization Benchmarks

> **Generated:** {time.strftime('%Y-%m-%d %H:%M:%S UTC', time.gmtime())}  
> **Method:** Identical scenario inputs evaluated on Baseline Greedy First-Available vs Google OR-Tools CP-SAT (`ai-service/training/run_benchmarks.py`).  
> **Note:** These are simulated benchmark scenarios, distinguished from live observed factory outcomes.

## 1. Disruption & Capacity Recovery Scenarios (7 Cases)

| Scenario | Demand | Disrupted Units | Greedy Feasible | Greedy Cost | Greedy Time | OR-Tools Feasible | OR-Tools Recovered | OR-Tools Cost | Est. Delay | OR-Tools Solve Time |
|---|---:|---:|---|---:|---:|---|---:|---:|---:|---:|
{chr(10).join(rows)}

## 2. Fairness-Aware Livelihood Allocation Check
- **Solver:** `{fair_out['solver']}`
- **Measured Jain's Fairness Index:** `{fair_out['fairness_index']}` (1.0 = perfectly balanced workload)
- **Solve Time:** `{fair_out['solve_ms']} ms`
- **Assignments Made:** `{len(fair_out['assignments'])}/4` tasks allocated prioritizing underemployed artisans while respecting capacity limits.
"""
    with open(docs_path, "w", encoding="utf-8") as f:
        f.write(content)
    print(f"Wrote measured benchmarks to {docs_path}")


if __name__ == "__main__":
    run_all_benchmarks()
