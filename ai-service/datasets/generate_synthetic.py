"""
Synthetic dataset generator for GramaForge AI initial demonstrations.
All generated records are explicitly tagged as synthetic demonstration data.
"""
import csv
import os
import random


def generate_historical_production_csv(output_path: str, days: int = 90) -> str:
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    rng = random.Random(2026)
    clusters = ["Kanchipuram Silk Looms", "Erode Cotton Collective", "Madurai Sungudi Craft"]

    with open(output_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["day_index", "cluster", "units_produced", "defect_units", "scrap_kg", "is_synthetic_demo"])
        for day in range(1, days + 1):
            for c in clusters:
                base = 140 if "Erode" in c else (110 if "Kanchipuram" in c else 95)
                produced = base + rng.randint(-15, 25)
                defects = max(0, int(round(produced * rng.uniform(0.01, 0.045))))
                scrap = round(produced * rng.uniform(0.08, 0.16), 2)
                writer.writerow([day, c, produced, defects, scrap, True])
    return output_path


if __name__ == "__main__":
    out = os.path.join(os.path.dirname(__file__), "synthetic_production_90d.csv")
    path = generate_historical_production_csv(out)
    print(f"Generated synthetic 90-day dataset at: {path}")
