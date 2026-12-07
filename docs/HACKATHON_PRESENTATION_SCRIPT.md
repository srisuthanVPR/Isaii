# GramaForge AI 2.0 – Hackathon Presentation Script (3–5 Minutes)

> **Positioning:** A Self-Healing, Collaborative and Livelihood-Aware Rural Manufacturing Ecosystem.  
> **Tagline:** *One Village. Many Skills. One Intelligent Manufacturing Network.*

## 1. Opening Hook (30 seconds)
"In India's rural textile clusters, when a single loom motor fails or a monsoon cuts transport in one village, an entire export order fails—buyers penalize the cooperative and artisans lose daily wages. GramaForge AI 2.0 turns neighboring villages into one **Self-Healing Virtual Factory**."

## 2. Live Interactive Demo on `/demo-command-center` (2 minutes)
1. **Incoming Order (Click `1. Initialize Order`):** Show the 1,000-garment order (₹5,20,000, 10-day deadline) initially split across Village A (600), Village B (250), and Village C (150).
2. **Trigger Disruption (Click `2. Simulate Machine Failure`):** Reduce Village A capacity by 400 garments. Highlight the critical deadline alert and ₹2,08,000 revenue at risk.
3. **Self-Healing Engine & Trade-Offs:** Show the 3 ranked Google OR-Tools CP-SAT plans (`Fastest`, `Lowest Cost`, `Livelihood-Friendly`) transferring +200 to Village B and +200 to Village C.
4. **Human Approval & Animated Recovery (Click `Approve & Execute Plan`):** Watch the React Flow swarm network animate the redistribution, restoring 100% deadline feasibility, protecting ₹60,000 in artisan wages, and recommending Waste-to-Wealth tote bags from leftover scraps.

## 3. Technical Honesty & Architecture Slide (`/judges-view`) (60 seconds)
- **Mathematical Optimization (Google OR-Tools CP-SAT & MIP):** Solves Self-Healing recovery, Swarm allocation, and Fairness-aware Livelihood scheduling under hard capacity/hour constraints—and honestly reports shortages when capacity is exceeded.
- **Discrete-Event Simulation (SimPy):** Isolated 3-scenario Crisis Simulator (Original vs Disrupted vs AI Recovery) without mutating live ERP records.
- **Machine Learning & CV (Scikit-learn & OpenCV):** Ridge demand forecasting, IsolationForest anomaly detection, and clearly labelled OpenCV quality demonstration mode with a separate YOLO training pipeline.
- **Deterministic Business Rules:** 100% deterministic backend math for payroll, quotations (preserving agreed artisan wages), and negative-stock/idempotent guards.
