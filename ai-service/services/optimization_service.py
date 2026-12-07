import math
from typing import Any, Dict, List

try:
    from ortools.sat.python import cp_model
    from ortools.linear_solver import pywraplp
    HAS_ORTOOLS = True
except ImportError:
    HAS_ORTOOLS = False


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    )
    return round(r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 1)


def optimize_production_tasks(artisans: List[Dict[str, Any]], tasks: List[Dict[str, Any]]) -> Dict[str, Any]:
    if not artisans or not tasks:
        return {"solver": "none", "assignments": [], "unassigned_count": len(tasks)}

    if HAS_ORTOOLS:
        model = cp_model.CpModel()
        x = {}
        priority_weights = {"urgent": 40, "high": 25, "medium": 15, "low": 5}

        for ti, t in enumerate(tasks):
            for ai, a in enumerate(artisans):
                x[(ti, ai)] = model.NewBoolVar(f"assign_{ti}_{ai}")

        # Each task assigned to at most one artisan
        for ti in range(len(tasks)):
            model.Add(sum(x[(ti, ai)] for ai in range(len(artisans))) <= 1)

        # Do not overload artisans beyond 3-day rolling capacity window
        for ai, a in enumerate(artisans):
            cap = max(1, int(a.get("daily_capacity", 10)) * 3)
            model.Add(
                sum(x[(ti, ai)] * max(1, int(tasks[ti].get("remaining_units", 1))) for ti in range(len(tasks))) <= cap
            )

        objective_terms = []
        for ti, t in enumerate(tasks):
            p_bonus = priority_weights.get(t.get("priority", "medium"), 10)
            req_skill = t.get("required_skill", "")
            for ai, a in enumerate(artisans):
                skill_bonus = 50 if req_skill in a.get("skills", []) else 0
                q_bonus = int(a.get("quality_score", 90) / 5)
                objective_terms.append(x[(ti, ai)] * (100 + p_bonus + skill_bonus + q_bonus))

        model.Maximize(sum(objective_terms))
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = 3.0
        status = solver.Solve(model)

        if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            assignments = []
            for ti, t in enumerate(tasks):
                for ai, a in enumerate(artisans):
                    if solver.Value(x[(ti, ai)]) == 1:
                        matched = t.get("required_skill", "") in a.get("skills", [])
                        assignments.append(
                            {
                                "task_id": t["task_id"],
                                "task_title": t["title"],
                                "artisan_id": a["artisan_id"],
                                "artisan_name": a["name"],
                                "skill_matched": matched,
                                "reason": f"OR-Tools CP-SAT optimal match ({'skill matched' if matched else 'cross-trained'}) within capacity {a.get('daily_capacity')}/day.",
                            }
                        )
            return {
                "solver": "google_ortools_cpsat",
                "assignments": assignments,
                "unassigned_count": len(tasks) - len(assignments),
            }

    # Deterministic capacity-safe fallback
    load = {a["artisan_id"]: 0 for a in artisans}
    assignments = []
    for t in sorted(tasks, key=lambda k: {"urgent": 0, "high": 1, "medium": 2, "low": 3}.get(k.get("priority", "medium"), 2)):
        units = max(1, int(t.get("remaining_units", 1)))
        candidates = [a for a in artisans if load[a["artisan_id"]] + units <= a.get("daily_capacity", 10) * 3]
        candidates.sort(
            key=lambda a: (
                -(1 if t.get("required_skill", "") in a.get("skills", []) else 0),
                load[a["artisan_id"]],
                -a.get("quality_score", 90),
            )
        )
        if candidates:
            chosen = candidates[0]
            load[chosen["artisan_id"]] += units
            assignments.append(
                {
                    "task_id": t["task_id"],
                    "task_title": t["title"],
                    "artisan_id": chosen["artisan_id"],
                    "artisan_name": chosen["name"],
                    "skill_matched": t.get("required_skill", "") in chosen.get("skills", []),
                    "reason": f"Capacity-safe match ({chosen.get('daily_capacity')}/day capacity).",
                }
            )
    return {
        "solver": "deterministic_capacity_fallback",
        "assignments": assignments,
        "unassigned_count": len(tasks) - len(assignments),
    }


def match_clusters_ortools(
    total_quantity: int,
    lead_cluster: Dict[str, Any],
    partner_clusters: List[Dict[str, Any]],
    required_skills: List[str],
) -> Dict[str, Any]:
    lead_qty = min(total_quantity, max(0, int(lead_cluster.get("available_capacity", 0))))
    overflow = max(0, total_quantity - lead_qty)

    if overflow == 0 or not partner_clusters:
        return {
            "solver": "single_cluster_sufficient",
            "lead_cluster_allocation": lead_qty,
            "overflow_quantity": overflow,
            "unallocated_quantity": overflow,
            "allocations": [],
            "summary_explanation": f"Lead cluster handles {lead_qty} units directly.",
        }

    scored_partners = []
    for pc in partner_clusters:
        dist = haversine_km(lead_cluster["lat"], lead_cluster["lng"], pc["lat"], pc["lng"])
        skill_overlap = len(set(required_skills) & set(pc.get("specialties", [])))
        penalty = dist * 0.25 + pc.get("cost_per_unit", 180) * 0.5 - pc.get("quality_rating", 4.5) * 18 - skill_overlap * 15
        match_score = round(max(45.0, min(99.0, 92.0 - dist * 0.06 + skill_overlap * 4 + (pc.get("quality_rating", 4.5) - 4.0) * 8)), 1)
        scored_partners.append({**pc, "distance_km": dist, "penalty": max(1.0, penalty + 100.0), "match_score": match_score})

    allocations = []
    solver_used = "haversine_greedy_fallback"

    if HAS_ORTOOLS:
        solver = pywraplp.Solver.CreateSolver("SCIP") or pywraplp.Solver.CreateSolver("GLOP")
        if solver:
            qty_vars = [solver.NumVar(0, max(0, pc["available_capacity"]), f"q_{i}") for i, pc in enumerate(scored_partners)]
            total_avail = sum(max(0, pc["available_capacity"]) for pc in scored_partners)
            target_alloc = min(overflow, total_avail)
            solver.Add(sum(qty_vars) == target_alloc)
            solver.Minimize(sum(qty_vars[i] * scored_partners[i]["penalty"] for i in range(len(scored_partners))))
            status = solver.Solve()
            if status == pywraplp.Solver.OPTIMAL:
                solver_used = "google_ortools_mip_haversine"
                allocated_sum = 0
                for i, pc in enumerate(scored_partners):
                    q = int(round(qty_vars[i].solution_value()))
                    if q > 0:
                        allocated_sum += q
                        allocations.append(
                            {
                                "cluster_id": pc["cluster_id"],
                                "cluster_name": pc["name"],
                                "village": pc.get("village", ""),
                                "allocated_quantity": q,
                                "distance_km": pc["distance_km"],
                                "cost_per_unit": pc["cost_per_unit"],
                                "match_score": pc["match_score"],
                                "explanation": f"OR-Tools allocated {q} units to {pc['name']} ({pc['distance_km']} km via Haversine, quality {pc['quality_rating']}/5, ₹{pc['cost_per_unit']}/unit).",
                            }
                        )
                unalloc = max(0, overflow - allocated_sum)
                return {
                    "solver": solver_used,
                    "lead_cluster_allocation": lead_qty,
                    "overflow_quantity": overflow,
                    "unallocated_quantity": unalloc,
                    "allocations": allocations,
                    "summary_explanation": f"Lead cluster produces {lead_qty} units; OR-Tools distributed {allocated_sum} overflow units across {len(allocations)} partner clusters.",
                }

    # Greedy fallback if OR-Tools unavailable
    remaining = overflow
    for pc in sorted(scored_partners, key=lambda p: p["penalty"]):
        if remaining <= 0:
            break
        q = min(remaining, max(0, int(pc["available_capacity"])))
        if q > 0:
            remaining -= q
            allocations.append(
                {
                    "cluster_id": pc["cluster_id"],
                    "cluster_name": pc["name"],
                    "village": pc.get("village", ""),
                    "allocated_quantity": q,
                    "distance_km": pc["distance_km"],
                    "cost_per_unit": pc["cost_per_unit"],
                    "match_score": pc["match_score"],
                    "explanation": f"Allocated {q} units ({pc['distance_km']} km via Haversine, ₹{pc['cost_per_unit']}/unit).",
                }
            )

    return {
        "solver": solver_used,
        "lead_cluster_allocation": lead_qty,
        "overflow_quantity": overflow,
        "unallocated_quantity": remaining,
        "allocations": allocations,
        "summary_explanation": f"Lead cluster handles {lead_qty} units; distributed {overflow - remaining} overflow units across {len(allocations)} clusters.",
    }
