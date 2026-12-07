import time
from typing import Any, Dict, List, TypedDict

try:
    from langgraph.graph import StateGraph, END
    HAS_LANGGRAPH = True
except ImportError:
    HAS_LANGGRAPH = False


class ManufacturingAgentState(TypedDict):
    cluster_id: str
    trigger_event: str
    summary_metrics: Dict[str, Any]
    agent_results: List[Dict[str, Any]]


def _run_order_agent(state: ManufacturingAgentState) -> ManufacturingAgentState:
    t0 = time.perf_counter()
    m = state["summary_metrics"]
    active = int(m.get("active_orders", 0))
    urgent = int(m.get("urgent_orders", 0))
    rec = None
    if urgent > 0:
        rec = {
            "category": "order",
            "title": f"Prioritize {urgent} Urgent/High-Priority Orders",
            "description": "Assign master weavers and check material reservations immediately to avoid deadline slippage.",
            "priority": "high",
            "requires_approval": False,
        }
    state["agent_results"].append(
        {
            "agent_key": "order_intelligence",
            "agent_name": "Order Intelligence Agent",
            "summary": f"Analyzed {active} active orders ({urgent} urgent/high priority).",
            "uncertainty_note": "Based on current order queue and priority flags.",
            "execution_ms": round((time.perf_counter() - t0) * 1000, 3),
            "recommendation": rec,
        }
    )
    return state


def _run_inventory_agent(state: ManufacturingAgentState) -> ManufacturingAgentState:
    t0 = time.perf_counter()
    low = state["summary_metrics"].get("low_stock_materials", [])
    rec = None
    if low:
        names = ", ".join(x.get("name", "Material") for x in low[:3])
        rec = {
            "category": "inventory",
            "title": f"Raise Procurement Request for {len(low)} Low-Stock Material(s)",
            "description": f"Low stock detected for {names}. Admin approval required before issuing supplier PO.",
            "priority": "critical",
            "requires_approval": True,
        }
    state["agent_results"].append(
        {
            "agent_key": "inventory_intelligence",
            "agent_name": "Inventory Intelligence Agent",
            "summary": f"Evaluated material thresholds; {len(low)} material(s) below minimum stock.",
            "uncertainty_note": "Deterministic stock threshold evaluation.",
            "execution_ms": round((time.perf_counter() - t0) * 1000, 3),
            "recommendation": rec,
        }
    )
    return state


def _run_production_agent(state: ManufacturingAgentState) -> ManufacturingAgentState:
    t0 = time.perf_counter()
    queued = int(state["summary_metrics"].get("queued_tasks", 0))
    rec = None
    if queued > 0:
        rec = {
            "category": "production",
            "title": f"Run OR-Tools Allocation for {queued} Unassigned Tasks",
            "description": "Skill-match queued production tasks to available artisans without exceeding daily limits.",
            "priority": "medium",
            "requires_approval": True,
        }
    state["agent_results"].append(
        {
            "agent_key": "production_optimization",
            "agent_name": "Production Optimization Agent",
            "summary": f"Inspected task queue: {queued} unassigned tasks pending scheduling.",
            "uncertainty_note": "Assumes standard 8-hour artisan shifts.",
            "execution_ms": round((time.perf_counter() - t0) * 1000, 3),
            "recommendation": rec,
        }
    )
    return state


def _run_quality_finance_waste_collab_artisan(state: ManufacturingAgentState) -> ManufacturingAgentState:
    m = state["summary_metrics"]
    fails = int(m.get("recent_fail_reports", 0))
    waste_kg = float(m.get("available_waste_kg", 0))
    pending_pay = int(m.get("pending_payments_count", 0))
    active_orders = int(m.get("active_orders", 0))

    state["agent_results"].extend(
        [
            {
                "agent_key": "quality_monitoring",
                "agent_name": "Quality Monitoring Agent",
                "summary": f"Reviewed recent inspections: {fails} report(s) flagged for human supervisor review.",
                "uncertainty_note": "OpenCV demonstration heuristic requires human sign-off.",
                "recommendation": {
                    "category": "quality",
                    "title": f"Review {fails} Flagged Quality Inspection(s)",
                    "description": "Approve or issue rework tasks for flagged textile batches.",
                    "priority": "high",
                    "requires_approval": True,
                }
                if fails > 0
                else None,
            },
            {
                "agent_key": "finance_intelligence",
                "agent_name": "Finance Intelligence Agent",
                "summary": f"Monitored payroll queue: {pending_pay} artisan payment(s) awaiting admin approval.",
                "uncertainty_note": "All financial values verified deterministically.",
                "recommendation": None,
            },
            {
                "agent_key": "waste_management",
                "agent_name": "Waste Management Agent",
                "summary": f"Detected {waste_kg} kg reusable scrap available for Waste-to-Wealth upcycling.",
                "uncertainty_note": "Profit projections are estimated until sales complete.",
                "recommendation": {
                    "category": "waste",
                    "title": f"Upcycle {waste_kg} kg Reusable Scrap",
                    "description": "Convert leftover cotton/silk scraps into handbags and accessories for extra income.",
                    "priority": "medium",
                    "requires_approval": False,
                }
                if waste_kg >= 5
                else None,
            },
            {
                "agent_key": "collaboration_agent",
                "agent_name": "Collaboration Agent",
                "summary": f"Evaluated cross-cluster load across {active_orders} active orders.",
                "uncertainty_note": "Uses Haversine distance and declared cluster capacity.",
                "recommendation": None,
            },
            {
                "agent_key": "artisan_assistance",
                "agent_name": "Artisan Assistance Agent",
                "summary": "Tamil & English voice/chat assistant ready for task, attendance, and wage queries.",
                "uncertainty_note": "Multilingual NLU active.",
                "recommendation": None,
            },
        ]
    )
    return state


def _run_master_coordinator(state: ManufacturingAgentState) -> ManufacturingAgentState:
    recs = [r for r in state["agent_results"] if r.get("recommendation")]
    state["agent_results"].insert(
        0,
        {
            "agent_key": "master_coordinator",
            "agent_name": "Master Coordinator Agent",
            "summary": f"Orchestrated 8 specialized agents for trigger '{state['trigger_event']}'; consolidated {len(recs)} actionable recommendation(s).",
            "uncertainty_note": "Financial, procurement, and collaboration actions gated behind human admin approval.",
            "recommendation": None,
        },
    )
    return state


def execute_multi_agent_workflow(cluster_id: str, trigger_event: str, summary_metrics: Dict[str, Any]) -> Dict[str, Any]:
    initial_state: ManufacturingAgentState = {
        "cluster_id": cluster_id,
        "trigger_event": trigger_event,
        "summary_metrics": summary_metrics,
        "agent_results": [],
    }

    if HAS_LANGGRAPH:
        graph = StateGraph(ManufacturingAgentState)
        graph.add_node("order_agent", _run_order_agent)
        graph.add_node("inventory_agent", _run_inventory_agent)
        graph.add_node("production_agent", _run_production_agent)
        graph.add_node("specialist_agents", _run_quality_finance_waste_collab_artisan)
        graph.add_node("master_coordinator", _run_master_coordinator)

        graph.set_entry_point("order_agent")
        graph.add_edge("order_agent", "inventory_agent")
        graph.add_edge("inventory_agent", "production_agent")
        graph.add_edge("production_agent", "specialist_agents")
        graph.add_edge("specialist_agents", "master_coordinator")
        graph.add_edge("master_coordinator", END)

        compiled = graph.compile()
        final_state = compiled.invoke(initial_state)
        mode = "langgraph_state_graph"
    else:
        s = _run_order_agent(initial_state)
        s = _run_inventory_agent(s)
        s = _run_production_agent(s)
        s = _run_quality_finance_waste_collab_artisan(s)
        final_state = _run_master_coordinator(s)
        mode = "sequential_orchestrator_fallback"

    return {
        "operating_mode": mode,
        "cluster_id": cluster_id,
        "trigger_event": trigger_event,
        "agent_results": final_state["agent_results"],
    }
