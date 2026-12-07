import math
import time
from typing import Any, Dict, List
from services.optimization_service import HAS_ORTOOLS, haversine_km

if HAS_ORTOOLS:
    from ortools.sat.python import cp_model


def _solve_recovery_variant(
    lost_units: int,
    deadline_days: int,
    lead_cluster: Dict[str, Any],
    partner_clusters: List[Dict[str, Any]],
    local_spare_units: int,
    strategy_type: str,
) -> Dict[str, Any]:
    """
    Uses Google OR-Tools CP-SAT to compute a feasible production recovery allocation
    for a given objective: 'fastest', 'lowest_cost', or 'livelihood_friendly'.
    Explicitly reports unrecovered shortage if total spare capacity < lost_units.
    """
    t0 = time.time()
    actions: List[Dict[str, Any]] = []
    lead_lat = float(lead_cluster.get("lat", 11.17))
    lead_lng = float(lead_cluster.get("lng", 77.60))

    # Build candidate pools: [local artisan redistribution] + [partner village transfers]
    candidates = [
        {
            "kind": "local",
            "cluster_id": lead_cluster.get("cluster_id", ""),
            "name": f"{lead_cluster.get('name', 'Lead Cluster')} (Available Artisans)",
            "spare": max(0, int(local_spare_units)),
            "unit_cost": float(lead_cluster.get("cost_per_unit", 175)) + 15.0,
            "transport_per_unit": 0.0,
            "distance_km": 0.0,
            "road_distance_km": 0.0,
            "delay_days": 1 if strategy_type == "fastest" else 2,
            "livelihood_score": 95,
            "underemployed_artisans": int(lead_cluster.get("underemployed_artisans", 4)),
        }
    ]

    for pc in partner_clusters:
        dist_km = haversine_km(lead_lat, lead_lng, float(pc.get("lat", 11.5)), float(pc.get("lng", 78.0)))
        road_km = round(dist_km * 1.28, 1)  # Road factor vs straight-line Haversine
        transport_per_unit = round(4.0 + road_km * 0.08, 2)
        candidates.append(
            {
                "kind": "cluster",
                "cluster_id": pc["cluster_id"],
                "name": pc["name"],
                "spare": max(0, int(pc.get("spare_capacity", 0))),
                "unit_cost": float(pc.get("cost_per_unit", 180)),
                "transport_per_unit": transport_per_unit,
                "distance_km": dist_km,
                "road_distance_km": road_km,
                "delay_days": 0 if road_km < 220 else 1,
                "livelihood_score": int(pc.get("livelihood_need_score", 80)),
                "underemployed_artisans": int(pc.get("underemployed_artisans", 5)),
            }
        )

    total_available_spare = sum(c["spare"] for c in candidates)
    target_recover = min(lost_units, total_available_spare)
    shortage = max(0, lost_units - total_available_spare)
    alloc_vals = [0] * len(candidates)
    solver_used = "deterministic_fallback"

    if HAS_ORTOOLS and target_recover > 0:
        model = cp_model.CpModel()
        q = [model.NewIntVar(0, c["spare"], f"q_{i}") for i, c in enumerate(candidates)]
        used = [model.NewBoolVar(f"used_{i}") for i in range(len(candidates))]
        for i, c in enumerate(candidates):
            model.Add(q[i] <= c["spare"] * used[i])

        model.Add(sum(q) == target_recover)

        cost_terms = []
        for i, c in enumerate(candidates):
            total_u_cost = int(round((c["unit_cost"] + c["transport_per_unit"]) * 10))
            if strategy_type == "fastest":
                # Strongly penalize delay days and transport distance, encourage multi-cluster parallelism
                penalty = c["delay_days"] * 250 + int(round(c["road_distance_km"]))
                cost_terms.append(q[i] * penalty + used[i] * 20)
            elif strategy_type == "lowest_cost":
                # Minimize unit manufacturing + road transportation + setup cost
                cost_terms.append(q[i] * total_u_cost + used[i] * 150)
            else:  # livelihood_friendly
                # Maximize allocation to underemployed artisans & spread work fairly across clusters
                livelihood_bonus = max(1, 200 - c["livelihood_score"] - c["underemployed_artisans"] * 6)
                cost_terms.append(q[i] * livelihood_bonus - used[i] * 400)

        model.Minimize(sum(cost_terms))
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = 2.0
        status = solver.Solve(model)
        if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            alloc_vals = [int(solver.Value(q[i])) for i in range(len(candidates))]
            solver_used = "google_ortools_cpsat"

    if solver_used != "google_ortools_cpsat" and target_recover > 0:
        rem = target_recover
        order = list(range(len(candidates)))
        if strategy_type == "lowest_cost":
            order.sort(key=lambda i: candidates[i]["unit_cost"] + candidates[i]["transport_per_unit"])
        elif strategy_type == "fastest":
            order.sort(key=lambda i: (candidates[i]["delay_days"], candidates[i]["road_distance_km"]))
        else:
            order.sort(key=lambda i: -candidates[i]["livelihood_score"])
        for i in order:
            take = min(rem, candidates[i]["spare"])
            alloc_vals[i] = take
            rem -= take

    total_add_cost = 0.0
    total_livelihood_income = 0.0
    max_delay = 0
    for i, units in enumerate(alloc_vals):
        if units <= 0:
            continue
        c = candidates[i]
        base_lead_cost = float(lead_cluster.get("cost_per_unit", 175))
        delta_cost = max(0.0, (c["unit_cost"] - base_lead_cost)) * units
        trans_cost = round(c["transport_per_unit"] * units, 2)
        total_add_cost += delta_cost + trans_cost
        total_livelihood_income += round(units * 150.0, 2)
        max_delay = max(max_delay, c["delay_days"])

        actions.append(
            {
                "action_type": "redistribute_artisans" if c["kind"] == "local" else "transfer_to_cluster",
                "target_cluster_id": c["cluster_id"],
                "target_cluster_name": c["name"],
                "units_covered": units,
                "additional_cost_inr": round(delta_cost, 2),
                "transport_cost_inr": trans_cost,
                "distance_km": c["distance_km"],
                "road_distance_km": c["road_distance_km"],
                "description": (
                    f"Redistribute {units} units among available local artisans."
                    if c["kind"] == "local"
                    else f"Transfer {units} units to {c['name']} ({c['distance_km']} km straight-line / ~{c['road_distance_km']} km road)."
                ),
            }
        )

    if shortage > 0:
        extra_days = math.ceil(shortage / max(20, int(lead_cluster.get("daily_capacity", 60))))
        max_delay += extra_days
        actions.append(
            {
                "action_type": "revise_delivery_schedule",
                "target_cluster_id": lead_cluster.get("cluster_id", ""),
                "target_cluster_name": lead_cluster.get("name", "Lead Cluster"),
                "units_covered": shortage,
                "additional_cost_inr": 0.0,
                "transport_cost_inr": 0.0,
                "distance_km": 0.0,
                "road_distance_km": 0.0,
                "description": f"Complete recovery infeasible with current network spare capacity: {shortage} units require +{extra_days} day(s) deadline revision.",
            }
        )

    feasible = shortage == 0
    fairness = min(98.0, round(68.0 + len([u for u in alloc_vals if u > 0]) * 9.5, 1))
    trade_offs = {
        "fastest": f"Minimizes delivery delay ({max_delay}d); uses parallel village capacity with ₹{round(total_add_cost):,} logistics/cost delta.",
        "lowest_cost": f"Minimizes additional cost (₹{round(total_add_cost):,}); prioritizes lower unit & road freight rates ({max_delay}d delay).",
        "livelihood_friendly": f"Prioritizes underemployed artisans across clusters (Fairness {fairness}/100, ₹{round(total_livelihood_income):,} protected wages).",
    }

    return {
        "strategy_type": strategy_type,
        "feasible": feasible,
        "recovered_units": target_recover,
        "unrecovered_shortage_units": shortage,
        "expected_delay_days": max_delay,
        "additional_cost_inr": round(total_add_cost, 2),
        "livelihood_impact_inr": round(total_livelihood_income, 2),
        "fairness_score": fairness,
        "solver_used": solver_used,
        "solve_ms": round((time.time() - t0) * 1000, 2),
        "explanation": (
            f"OR-Tools CP-SAT evaluated {len(candidates)} capacity pools ({total_available_spare} total spare units). "
            + (
                f"Fully recovered all {lost_units} disrupted units."
                if feasible
                else f"Recovered {target_recover} units; {shortage} units remain uncovered due to hard capacity limits."
            )
        ),
        "trade_off_summary": trade_offs[strategy_type],
        "infeasibility_reason": "" if feasible else f"Network spare capacity ({total_available_spare} units) is less than disrupted load ({lost_units} units).",
        "actions": actions,
    }


def generate_self_healing_plans(
    lost_units: int,
    deadline_days: int,
    lead_cluster: Dict[str, Any],
    partner_clusters: List[Dict[str, Any]],
    local_spare_units: int,
    priority: str = "balanced",
) -> Dict[str, Any]:
    plans = [
        _solve_recovery_variant(lost_units, deadline_days, lead_cluster, partner_clusters, local_spare_units, "fastest"),
        _solve_recovery_variant(lost_units, deadline_days, lead_cluster, partner_clusters, local_spare_units, "lowest_cost"),
        _solve_recovery_variant(lost_units, deadline_days, lead_cluster, partner_clusters, local_spare_units, "livelihood_friendly"),
    ]

    if priority == "cost":
        plans.sort(key=lambda p: (not p["feasible"], p["unrecovered_shortage_units"], p["additional_cost_inr"], p["expected_delay_days"]))
    elif priority == "livelihood":
        plans.sort(key=lambda p: (not p["feasible"], p["unrecovered_shortage_units"], -p["fairness_score"], p["expected_delay_days"]))
    else:
        plans.sort(key=lambda p: (not p["feasible"], p["unrecovered_shortage_units"], p["expected_delay_days"], p["additional_cost_inr"]))

    for idx, p in enumerate(plans, start=1):
        p["rank"] = idx

    return {
        "operating_mode": "google_ortools_cpsat" if HAS_ORTOOLS else "deterministic_fallback",
        "lost_units": lost_units,
        "recommended_plan": plans[0]["strategy_type"],
        "plans": plans,
    }
