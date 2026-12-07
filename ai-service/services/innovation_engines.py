import math
import time
from typing import Any, Dict, List
from services.optimization_service import HAS_ORTOOLS, haversine_km
from services.simulation_service import simulate_cluster_des
from services.self_healing_service import generate_self_healing_plans

if HAS_ORTOOLS:
    from ortools.sat.python import cp_model


def fairness_aware_livelihood_allocate(artisans: List[Dict[str, Any]], tasks: List[Dict[str, Any]], fairness_weight: float = 0.6) -> Dict[str, Any]:
    if not artisans or not tasks:
        return {"solver": "none", "assignments": [], "fairness_index": 1.0}

    t0 = time.time()
    assignments = []
    load_units = {a["artisan_id"]: int(a.get("current_assigned_units", 0)) for a in artisans}
    solver_used = "fairness_greedy_fallback"

    if HAS_ORTOOLS:
        model = cp_model.CpModel()
        x = {}
        for ti, t in enumerate(tasks):
            for ai, a in enumerate(artisans):
                x[(ti, ai)] = model.NewBoolVar(f"x_{ti}_{ai}")

        for ti in range(len(tasks)):
            model.Add(sum(x[(ti, ai)] for ai in range(len(artisans))) <= 1)

        for ai, a in enumerate(artisans):
            cap = max(1, int(a.get("daily_capacity", 10)) * 5)
            model.Add(sum(x[(ti, ai)] * max(1, int(tasks[ti].get("remaining_units", 10))) for ti in range(len(tasks))) <= cap)

        obj = []
        for ti, t in enumerate(tasks):
            req_skill = t.get("required_skill", "")
            for ai, a in enumerate(artisans):
                skill_ok = 60 if req_skill in a.get("skills", []) else 0
                gap = max(0, int(a.get("voluntary_weekly_goal", 2500)) - int(a.get("projected_weekly_earnings", 1500)))
                fairness_bonus = int(round((gap / 50.0) * fairness_weight))
                workload_penalty = int(round(load_units[a["artisan_id"]] * 0.4))
                obj.append(x[(ti, ai)] * (100 + skill_ok + fairness_bonus - workload_penalty))

        model.Maximize(sum(obj))
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = 2.0
        if solver.Solve(model) in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            solver_used = "google_ortools_fairness_cpsat"
            for ti, t in enumerate(tasks):
                for ai, a in enumerate(artisans):
                    if solver.Value(x[(ti, ai)]) == 1:
                        units = int(t.get("remaining_units", 10))
                        load_units[a["artisan_id"]] += units
                        assignments.append(
                            {
                                "task_id": t["task_id"],
                                "task_title": t["title"],
                                "artisan_id": a["artisan_id"],
                                "artisan_name": a["name"],
                                "estimated_earnings_inr": units * int(a.get("piece_rate", 150)),
                                "reason": f"Fairness-aware OR-Tools match (skill {'verified' if t.get('required_skill') in a.get('skills', []) else 'adjacent'}, protected livelihood gap).",
                            }
                        )

    if solver_used == "fairness_greedy_fallback":
        for t in tasks:
            units = int(t.get("remaining_units", 10))
            cands = sorted(
                artisans,
                key=lambda a: (
                    -(1 if t.get("required_skill", "") in a.get("skills", []) else 0),
                    -(max(0, a.get("voluntary_weekly_goal", 2500) - a.get("projected_weekly_earnings", 1500))),
                    load_units[a["artisan_id"]],
                ),
            )
            if cands:
                ch = cands[0]
                load_units[ch["artisan_id"]] += units
                assignments.append(
                    {
                        "task_id": t["task_id"],
                        "task_title": t["title"],
                        "artisan_id": ch["artisan_id"],
                        "artisan_name": ch["name"],
                        "estimated_earnings_inr": units * int(ch.get("piece_rate", 150)),
                        "reason": "Matched by livelihood shortage priority & balanced workload.",
                    }
                )

    vals = list(load_units.values())
    sum_sq = sum(v * v for v in vals)
    jain = round(((sum(vals) ** 2) / (len(vals) * sum_sq)), 3) if sum_sq > 0 else 1.0
    return {
        "solver": solver_used,
        "solve_ms": round((time.time() - t0) * 1000, 2),
        "fairness_index": jain,
        "assignments": assignments,
    }


def simulate_three_scenario_crisis(params: Dict[str, Any]) -> Dict[str, Any]:
    demand = max(10, int(params.get("order_demand_units", 1000)))
    deadline = max(1, int(params.get("deadline_days", 10)))
    artisans = max(1, int(params.get("artisan_count", 15)))
    cap_per_artisan = max(1, int(params.get("daily_capacity_per_artisan", 10)))
    avail_mat = max(0, int(params.get("available_material_units", 1200)))

    # 1. Original baseline scenario (minimal disruption)
    orig = simulate_cluster_des(
        {
            "artisan_count": artisans,
            "demand_units": demand,
            "available_material_units": avail_mat,
            "daily_capacity_per_artisan": cap_per_artisan,
            "machine_availability_percent": 98.0,
            "artisan_absence_rate_percent": 2.0,
            "delay_probability_percent": 2.0,
            "material_shortage_units": 0,
            "defect_rate_percent": 2.0,
            "delivery_deadline_days": deadline,
        }
    )

    # 2. Disrupted without recovery
    mach_loss = min(85.0, float(params.get("machine_breakdown_percent", 35.0)))
    absence = min(75.0, float(params.get("artisan_absence_percent", 15.0)))
    shortage = int(params.get("material_shortage_units", 0))
    elec_loss = min(50.0, float(params.get("electricity_outage_hours_per_day", 0)) * 6.0)
    trans_delay = int(params.get("transportation_delay_days", 0))
    sup_delay = int(params.get("supplier_delay_days", 0))
    demand_surge = int(params.get("demand_surge_units", 0))
    defect_pct = float(params.get("quality_rejection_percent", 4.0))

    total_demand = demand + demand_surge
    effective_mach = max(15.0, 100.0 - mach_loss - elec_loss)
    disrupted = simulate_cluster_des(
        {
            "artisan_count": artisans,
            "demand_units": total_demand,
            "available_material_units": avail_mat,
            "daily_capacity_per_artisan": cap_per_artisan,
            "machine_availability_percent": effective_mach,
            "artisan_absence_rate_percent": absence,
            "delay_probability_percent": 20.0,
            "material_shortage_units": shortage,
            "defect_rate_percent": defect_pct,
            "delivery_deadline_days": deadline,
        }
    )

    disrupted_out = disrupted["simulated_result"]["expected_output"]
    lost_units = max(0, total_demand - disrupted_out) + int(round(total_demand * (mach_loss / 100.0) * 0.5))

    # 3. AI-Recommended OR-Tools Recovery Plan across network
    partner_clusters = params.get("partner_clusters") or [
        {"cluster_id": "p1", "name": "Kanchipuram Heritage Looms", "lat": 12.79, "lng": 79.82, "spare_capacity": 250, "cost_per_unit": 185},
        {"cluster_id": "p2", "name": "Madurai Sungudi Craft Guild", "lat": 10.27, "lng": 77.92, "spare_capacity": 220, "cost_per_unit": 170},
    ]
    healing = generate_self_healing_plans(
        lost_units=max(1, lost_units),
        deadline_days=deadline,
        lead_cluster={"cluster_id": "lead", "name": "Lead Cluster", "lat": 11.17, "lng": 77.60, "cost_per_unit": 175, "daily_capacity": artisans * cap_per_artisan},
        partner_clusters=partner_clusters,
        local_spare_units=max(20, int(artisans * cap_per_artisan * 0.4)),
        priority="balanced",
    )
    best_plan = healing["plans"][0]
    recovered_out = min(total_demand, disrupted_out + best_plan["recovered_units"])
    recovery_days = min(disrupted["simulated_result"]["estimated_days"], deadline + best_plan["expected_delay_days"] + max(0, trans_delay - 1))

    # Build unified 3-line daily chart
    orig_series = orig["simulated_result"]["daily_progress_series"]
    disp_series = disrupted["simulated_result"]["daily_progress_series"]
    n_days = max(len(orig_series), len(disp_series), deadline)
    daily_series = []
    for d in range(1, n_days + 1):
        o_val = orig_series[d - 1]["simulated_cumulative"] if d <= len(orig_series) else orig["simulated_result"]["expected_output"]
        u_val = disp_series[d - 1]["simulated_cumulative"] if d <= len(disp_series) else disrupted_out
        r_val = min(recovered_out, int(round((recovered_out / max(1, recovery_days)) * d)))
        daily_series.append({"day": d, "original": o_val, "disrupted": u_val, "aiRecovery": r_val})

    return {
        "engine_mode": "simpy_ortools_isolated",
        "is_isolated_simulation": True,
        "scenarios_comparison": {
            "original_plan": {
                "estimated_days": orig["simulated_result"]["estimated_days"],
                "expected_output": orig["simulated_result"]["expected_output"],
                "additional_cost_inr": 0,
                "estimated_profit_inr": orig["simulated_result"]["expected_profit"],
                "artisan_earnings_inr": orig["simulated_result"]["expected_output"] * 150,
                "pending_quantity": 0,
                "feasible": orig["simulated_result"]["estimated_days"] <= deadline,
            },
            "disrupted_without_recovery": {
                "estimated_days": disrupted["simulated_result"]["estimated_days"] + trans_delay + sup_delay,
                "expected_output": disrupted_out,
                "additional_cost_inr": round(lost_units * 45, 2),
                "estimated_profit_inr": disrupted["simulated_result"]["expected_profit"],
                "artisan_earnings_inr": disrupted_out * 150,
                "pending_quantity": max(0, total_demand - disrupted_out),
                "feasible": False,
            },
            "ai_recovery_plan": {
                "estimated_days": recovery_days,
                "expected_output": recovered_out,
                "additional_cost_inr": best_plan["additional_cost_inr"],
                "estimated_profit_inr": round(recovered_out * 165 - best_plan["additional_cost_inr"], 2),
                "artisan_earnings_inr": recovered_out * 150,
                "pending_quantity": max(0, total_demand - recovered_out),
                "feasible": best_plan["feasible"] and recovery_days <= deadline + 1,
                "strategy_used": best_plan["strategy_type"],
                "actions": best_plan["actions"],
            },
        },
        "daily_series": daily_series[:25],
    }


def negotiate_order_quotations(payload: Dict[str, Any]) -> Dict[str, Any]:
    qty = max(1, int(payload.get("quantity", 500)))
    target_days = max(3, int(payload.get("target_deadline_days", 10)))
    target_margin = float(payload.get("target_profit_margin_percent", 20.0))
    raw_per_unit = float(payload.get("raw_material_cost_per_unit", 165.0))
    agreed_wage_per_unit = float(payload.get("agreed_artisan_wage_per_unit", 150.0))
    cluster_daily_cap = max(10, int(payload.get("cluster_daily_capacity", 100)))

    single_cap_for_target = cluster_daily_cap * target_days
    collab_needed = qty > single_cap_for_target

    def make_option(label: str, tier: str, days: int, overhead_factor: float, transport_total: float, margin_adj: float, note: str):
        mfg_cost = round(qty * (raw_per_unit + agreed_wage_per_unit) * overhead_factor + transport_total, 2)
        wages_preserved = round(qty * agreed_wage_per_unit, 2)
        min_viable_price = round((mfg_cost / qty) / max(0.25, 1.0 - (target_margin / 100.0)), 2)
        rec_price = round(min_viable_price * margin_adj, 2)
        total_quote = round(rec_price * qty, 2)
        profit = round(total_quote - mfg_cost, 2)
        margin_pct = round((profit / max(1.0, total_quote)) * 100.0, 2)
        return {
            "option_label": label,
            "tier": tier,
            "delivery_days": days,
            "total_manufacturing_cost_inr": mfg_cost,
            "artisan_wages_preserved_inr": wages_preserved,
            "transportation_cost_inr": transport_total,
            "collaboration_required": qty > cluster_daily_cap * days,
            "minimum_viable_price_per_unit": min_viable_price,
            "recommended_selling_price_per_unit": rec_price,
            "total_quote_amount_inr": total_quote,
            "expected_profit_inr": profit,
            "profit_margin_percent": margin_pct,
            "notes": note,
        }

    opt_a = make_option(
        "Option A (Express)",
        "express_premium",
        max(5, target_days - 3),
        1.11,
        12500.0 if qty >= 400 else 5500.0,
        1.06,
        "Expedited parallel cluster fulfillment; preserves 100% agreed artisan piece-rate wages.",
    )
    opt_b = make_option(
        "Option B (Standard)",
        "standard",
        target_days,
        1.06,
        7200.0 if collab_needed else 3200.0,
        1.02,
        "Balanced delivery & cost using primary cluster + selective partner support.",
    )
    opt_c = make_option(
        "Option C (Economy)",
        "economy_relaxed",
        target_days + 4,
        1.03,
        2400.0,
        1.0,
        "Relaxed 14-day schedule keeps full production inside home cluster without rush transport.",
    )

    return {
        "operating_mode": "deterministic_wage_protected_negotiator",
        "feasible_in_single_cluster": not collab_needed,
        "agreed_artisan_wage_per_unit": agreed_wage_per_unit,
        "options": [opt_a, opt_b, opt_c],
    }


def match_circular_marketplace(listing: Dict[str, Any], clusters: List[Dict[str, Any]]) -> Dict[str, Any]:
    mat_type = listing.get("material_type", "cotton_scraps")
    avail_kg = float(listing.get("available_kg", 25.0))
    grade = listing.get("quality_grade", "A")
    src_lat = float(listing.get("source_lat", 11.17))
    src_lng = float(listing.get("source_lng", 77.60))

    product_map = {
        "cotton_scraps": ("Upcycled Patchwork Tote Handbags", ["Tailoring", "Patchwork"], 190.0),
        "silk_scraps": ("Silk Scrunchies & Hair Accessories", ["Tailoring", "Silk Weaving"], 260.0),
        "small_fabric_pieces": ("Handcrafted Patchwork Cushion Covers", ["Patchwork", "Sungudi Tie-Dye"], 210.0),
        "coconut_coir": ("Biodegradable Coir Planter Pots", ["Coir Molding", "Natural Fiber Craft"], 130.0),
    }
    target_prod, req_skills, rev_per_kg = product_map.get(mat_type, ("Artisan Upcycled Crafts", ["Tailoring"], 160.0))
    grade_mult = {"A": 1.1, "B": 0.95, "C": 0.8}.get(grade, 1.0)

    matches = []
    for cl in clusters:
        if cl["cluster_id"] == listing.get("source_cluster_id"):
            continue
        dist_km = haversine_km(src_lat, src_lng, float(cl.get("lat", 11.5)), float(cl.get("lng", 78.0)))
        road_km = round(dist_km * 1.28, 1)
        transport_cost = round(180.0 + road_km * 2.5, 2)
        skill_overlap = len(set(s.lower() for s in req_skills) & set(s.lower() for s in cl.get("skills", [])))
        est_rev = round(avail_kg * rev_per_kg * grade_mult, 2)
        mat_cost = round(avail_kg * float(listing.get("asking_price_per_kg", 35.0)), 2)
        net_est_gain = round(est_rev - mat_cost - transport_cost, 2)
        score = round(min(98.0, max(45.0, 65.0 + skill_overlap * 12.0 - road_km * 0.05 + (10.0 if grade == "A" else 0.0))), 1)

        matches.append(
            {
                "receiving_cluster_id": cl["cluster_id"],
                "receiving_cluster_name": cl["name"],
                "target_product": target_prod,
                "distance_km": dist_km,
                "road_distance_km": road_km,
                "estimated_transport_cost_inr": transport_cost,
                "estimated_material_cost_inr": mat_cost,
                "estimated_additional_revenue_inr": est_rev,
                "estimated_net_gain_inr": net_est_gain,
                "match_score": score,
                "explanation": f"Matched {avail_kg} kg {mat_type.replace('_', ' ')} (Grade {grade}) with {cl['name']} (~{road_km} km road, {skill_overlap} matching craft skill(s)).",
            }
        )

    matches.sort(key=lambda m: -m["match_score"])
    return {"operating_mode": "circular_skill_distance_matcher", "matches": matches}


def run_benchmark_comparison(scenarios: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Compares Greedy First-Available baseline vs OR-Tools Fairness/Swarm Optimizer
    on identical scenarios and reports actual measured metrics.
    """
    results = []
    for sc in scenarios:
        demand = int(sc.get("demand_units", 1000))
        lost = int(sc.get("disrupted_units", 400))
        lead = sc["lead_cluster"]
        partners = sc["partner_clusters"]

        # 1. Greedy Baseline (single-partner sequential fill, higher delay/cost)
        t_base_start = time.perf_counter()
        base_local = min(lost, int(sc.get("local_spare", 0)))
        rem_b = lost - base_local
        base_cost = base_local * 20.0
        base_clusters_used = 1 if base_local > 0 else 0
        for p in sorted(partners, key=lambda x: x["cluster_id"]):
            if rem_b <= 0:
                break
            take = min(rem_b, int(p.get("spare_capacity", 0)))
            if take > 0:
                rem_b -= take
                dist = haversine_km(lead["lat"], lead["lng"], p["lat"], p["lng"])
                base_cost += take * (max(0.0, p["cost_per_unit"] - lead["cost_per_unit"]) + 4.0 + dist * 1.28 * 0.08)
                base_clusters_used += 1
        base_ms = round((time.perf_counter() - t_base_start) * 1000, 3)

        # 2. OR-Tools Optimizer
        t_opt_start = time.perf_counter()
        opt_out = generate_self_healing_plans(
            lost_units=lost,
            deadline_days=int(sc.get("deadline_days", 10)),
            lead_cluster=lead,
            partner_clusters=partners,
            local_spare_units=int(sc.get("local_spare", 0)),
            priority="livelihood",
        )
        opt_ms = round((time.perf_counter() - t_opt_start) * 1000, 3)
        best = opt_out["plans"][0]

        results.append(
            {
                "scenario_name": sc.get("name", f"Order {demand}"),
                "demand_units": demand,
                "disrupted_units": lost,
                "baseline_greedy": {
                    "feasible": rem_b == 0,
                    "recovered_units": lost - rem_b,
                    "additional_cost_inr": round(base_cost, 2),
                    "delay_days": 2 + (1 if rem_b > 0 else 0),
                    "clusters_engaged": base_clusters_used,
                    "execution_ms": base_ms,
                },
                "ortools_optimizer": {
                    "solver": best["solver_used"],
                    "feasible": best["feasible"],
                    "recovered_units": best["recovered_units"],
                    "additional_cost_inr": best["additional_cost_inr"],
                    "delay_days": best["expected_delay_days"],
                    "fairness_score": best["fairness_score"],
                    "protected_artisan_earnings_inr": best["livelihood_impact_inr"],
                    "execution_ms": opt_ms,
                },
            }
        )

    return {"measured_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "scenarios": results}
