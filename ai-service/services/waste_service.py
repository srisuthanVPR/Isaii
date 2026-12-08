from typing import Any, Dict, List

WASTE_KNOWLEDGE_BASE = {
    "cotton_scraps": [
        {
            "product": "Upcycled Patchwork Tote Handbags",
            "kg_per_unit": 0.25,
            "required_skills": ["Tailoring", "Patchwork"],
            "mfg_cost_per_unit": 45,
            "selling_price_per_unit": 180,
        },
        {
            "product": "Quilted Cotton Pot Holders & Trivets",
            "kg_per_unit": 0.15,
            "required_skills": ["Stitching", "Embroidery"],
            "mfg_cost_per_unit": 28,
            "selling_price_per_unit": 110,
        },
    ],
    "silk_scraps": [
        {
            "product": "Kanchipuram Silk Scrunchies & Hair Accessories",
            "kg_per_unit": 0.05,
            "required_skills": ["Tailoring", "Hand Finishing"],
            "mfg_cost_per_unit": 20,
            "selling_price_per_unit": 95,
        },
        {
            "product": "Silk Brocade Potli Gift Pouches",
            "kg_per_unit": 0.12,
            "required_skills": ["Embroidery", "Tailoring"],
            "mfg_cost_per_unit": 55,
            "selling_price_per_unit": 220,
        },
    ],
    "small_fabric_pieces": [
        {
            "product": "Handcrafted Patchwork Cushion Covers",
            "kg_per_unit": 0.35,
            "required_skills": ["Patchwork", "Handloom Weaving"],
            "mfg_cost_per_unit": 65,
            "selling_price_per_unit": 240,
        }
    ],
    "coconut_coir": [
        {
            "product": "Biodegradable Coir Nursery Plant Pots",
            "kg_per_unit": 0.3,
            "required_skills": ["Coir Molding", "Natural Fiber Craft"],
            "mfg_cost_per_unit": 18,
            "selling_price_per_unit": 75,
        }
    ],
    "wood_scraps": [
        {
            "product": "Carved Village Wood Coasters & Key Holders",
            "kg_per_unit": 0.25,
            "required_skills": ["Woodcraft", "Finishing"],
            "mfg_cost_per_unit": 35,
            "selling_price_per_unit": 150,
        }
    ],
    "yarn_ends": [
        {
            "product": "Hand-Braided Durrie Mini Mats",
            "kg_per_unit": 0.4,
            "required_skills": ["Handloom Weaving", "Natural Dyeing"],
            "mfg_cost_per_unit": 50,
            "selling_price_per_unit": 190,
        }
    ],
}


def recommend_waste_products(material_type: str, reusable_kg: float, cluster_skills: List[str]) -> Dict[str, Any]:
    catalog = WASTE_KNOWLEDGE_BASE.get(material_type, WASTE_KNOWLEDGE_BASE["small_fabric_pieces"])
    skill_set = set(s.lower() for s in cluster_skills)
    recommendations = []

    for item in catalog:
        qty = int(reusable_kg / item["kg_per_unit"])
        if qty == 0:
            continue
        consumed_kg = round(qty * item["kg_per_unit"], 2)
        total_cost = round(qty * item["mfg_cost_per_unit"], 2)
        total_revenue = round(qty * item["selling_price_per_unit"], 2)
        profit = round(total_revenue - total_cost, 2)
        skill_overlap = [s for s in item["required_skills"] if s.lower() in skill_set]

        recommendations.append(
            {
                "recommended_product": item["product"],
                "required_skills": item["required_skills"],
                "matched_cluster_skills": skill_overlap,
                "producible_quantity": qty,
                "estimated_manufacturing_cost": total_cost,
                "estimated_selling_price": total_revenue,
                "potential_profit": profit,
                "waste_reduction_kg": consumed_kg,
                "savings_classification": "estimated",
                "rationale": f"Uses {consumed_kg} kg {material_type.replace('_', ' ')} at {item['kg_per_unit']} kg/unit. Profit is estimated pending sales realization.",
            }
        )

    recommendations.sort(key=lambda r: (-len(r["matched_cluster_skills"]), -r["potential_profit"]))
    return {"operating_mode": "knowledge_base_skill_matcher", "recommendations": recommendations}
