import math
import random
from typing import Any, Dict

try:
    import simpy
    HAS_SIMPY = True
except ImportError:
    HAS_SIMPY = False


def simulate_cluster_des(params: Dict[str, Any]) -> Dict[str, Any]:
    artisan_count = max(1, int(params.get("artisan_count", 10)))
    demand_units = max(1, int(params.get("demand_units", 500)))
    available_material = max(0, int(params.get("available_material_units", 600)))
    daily_cap = max(1, int(params.get("daily_capacity_per_artisan", 10)))
    machine_avail = float(params.get("machine_availability_percent", 95.0)) / 100.0
    absence_rate = float(params.get("artisan_absence_rate_percent", 5.0)) / 100.0
    delay_prob = float(params.get("delay_probability_percent", 5.0)) / 100.0
    shortage_units = max(0, int(params.get("material_shortage_units", 0)))
    defect_rate = float(params.get("defect_rate_percent", 3.0)) / 100.0
    deadline_days = max(1, int(params.get("delivery_deadline_days", 10)))

    usable_material = max(0, available_material - shortage_units)
    target_producible = min(demand_units, usable_material)

    baseline_daily = artisan_count * daily_cap
    baseline_days = max(1, math.ceil(demand_units / max(1, baseline_daily)))

    rng = random.Random(42)
    daily_series = []
    sim_output = 0
    sim_days = 0

    if HAS_SIMPY:
        env = simpy.Environment()
        material_store = simpy.Container(env, init=usable_material, capacity=max(1, available_material + 100))
        completed_counter = {"good": 0, "defective": 0}

        def daily_production_process():
            nonlocal sim_days
            day = 0
            while completed_counter["good"] < demand_units and day < max(deadline_days * 3, 60):
                day += 1
                if material_store.level <= 0:
                    daily_series.append(
                        {
                            "day": day,
                            "baseline_cumulative": min(demand_units, day * baseline_daily),
                            "simulated_cumulative": completed_counter["good"],
                        }
                    )
                    yield env.timeout(1)
                    continue

                present_artisans = sum(1 for _ in range(artisan_count) if rng.random() > absence_rate)
                machine_factor = machine_avail if rng.random() > delay_prob else machine_avail * 0.65
                raw_capacity_today = int(round(present_artisans * daily_cap * machine_factor))
                pull_qty = min(raw_capacity_today, int(material_store.level), demand_units - completed_counter["good"])

                if pull_qty > 0:
                    yield material_store.get(pull_qty)
                    defects = int(round(pull_qty * defect_rate))
                    good_units = max(0, pull_qty - defects)
                    completed_counter["good"] += good_units
                    completed_counter["defective"] += defects

                daily_series.append(
                    {
                        "day": day,
                        "baseline_cumulative": min(demand_units, day * baseline_daily),
                        "simulated_cumulative": completed_counter["good"],
                    }
                )
                sim_days = day
                yield env.timeout(1)

        env.process(daily_production_process())
        env.run()
        sim_output = completed_counter["good"]
        engine_mode = "simpy_discrete_event_simulation"
    else:
        effective_daily = max(1.0, artisan_count * (1.0 - absence_rate) * daily_cap * machine_avail * (1.0 - defect_rate))
        sim_days = max(1, math.ceil(target_producible / effective_daily))
        sim_output = target_producible
        for d in range(1, max(sim_days, deadline_days) + 1):
            daily_series.append(
                {
                    "day": d,
                    "baseline_cumulative": min(demand_units, d * baseline_daily),
                    "simulated_cumulative": min(sim_output, int(round(d * effective_daily))),
                }
            )
        engine_mode = "deterministic_des_fallback"

    bottlenecks = []
    if usable_material < demand_units:
        bottlenecks.append(f"Raw material deficit of {demand_units - usable_material} units limits full demand fulfillment.")
    if sim_days > deadline_days or sim_output < demand_units:
        bottlenecks.append(f"Simulated completion ({sim_days} days, {sim_output} units) misses {deadline_days}-day deadline.")
    if defect_rate > 0.05:
        bottlenecks.append(f"Defect rate ({defect_rate * 100:.1f}%) causes significant rework capacity loss.")
    if absence_rate > 0.15:
        bottlenecks.append(f"Artisan absence rate ({absence_rate * 100:.1f}%) reduces active loom throughput.")

    risk = "Low"
    if sim_output < demand_units or sim_days > deadline_days + 3:
        risk = "Critical"
    elif sim_days > deadline_days:
        risk = "High"
    elif sim_days >= deadline_days - 1:
        risk = "Medium"

    actions = []
    if usable_material < demand_units:
        actions.append(f"Procure at least {demand_units - usable_material} additional material units immediately.")
    if sim_days > deadline_days:
        actions.append("Activate Inter-Village Cluster Collaboration or add 2 overtime hours/day.")
    if defect_rate > 0.04:
        actions.append("Run pre-dispatch OpenCV quality checks and refresher training to cut defect rate below 3%.")
    if not actions:
        actions.append("Simulated plan meets deadline safely. Proceed with production schedule.")

    est_expenses = round(sim_output * 285.0 + (demand_units - sim_output) * 35.0, 2)
    est_profit = round(sim_output * 450.0 - est_expenses, 2)

    return {
        "engine_mode": engine_mode,
        "baseline_plan": {
            "estimated_days": baseline_days,
            "expected_output": demand_units,
            "deadline_risk": "High" if baseline_days > deadline_days else "Low",
            "estimated_profit": round(demand_units * 165.0, 2),
        },
        "simulated_result": {
            "estimated_days": sim_days,
            "expected_output": sim_output,
            "bottlenecks": bottlenecks,
            "material_requirements": demand_units,
            "estimated_expenses": est_expenses,
            "deadline_risk": risk,
            "expected_profit": est_profit,
            "recommended_actions": actions,
            "daily_progress_series": daily_series[:30],
        },
    }
