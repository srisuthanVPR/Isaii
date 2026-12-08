import logging
import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))
load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

from routes.ai_routes import router as ai_router

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

app = FastAPI(
    title="GramaForge AI Microservice",
    version="1.0.0",
    description="FastAPI AI engine for forecasting, OR-Tools optimization, SimPy Digital Twin, OpenCV defect checks, multilingual voice NLU, and LangGraph multi-agent orchestration.",
)

backend_url = os.getenv("BACKEND_INTERNAL_URL", "http://127.0.0.1:5000")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[backend_url, "http://127.0.0.1:5000", "http://localhost:5000", "http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ai_router)


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "gramaforge-ai-service",
        "revision": os.getenv("VERCEL_GIT_COMMIT_SHA"),
        "yolo_weights_configured": bool(os.getenv("YOLO_WEIGHTS_PATH")),
        "operating_mode": os.getenv("AI_EXECUTION_MODE", "hybrid_fallback"),
    }
