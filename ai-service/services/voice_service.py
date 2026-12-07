import re
from typing import Any, Dict


def process_multilingual_voice(text: str, language: str = "auto", role: str = "artisan") -> Dict[str, Any]:
    cleaned = (text or "").strip()
    lower = cleaned.lower()
    has_tamil_chars = bool(re.search(r"[\u0B80-\u0BFF]", cleaned))
    detected_lang = "ta" if (has_tamil_chars or language == "ta") else "en"

    qty_match = re.search(r"\d+", cleaned)
    quantity = int(qty_match.group(0)) if qty_match else 0

    intent = "unknown"
    if any(k in lower for k in ["சம்பளம்", "ஊதியம்", "salary", "earning", "wage", "payment", "pay"]):
        intent = "query_earnings"
    elif any(k in lower for k in ["வேலை", "பணி", "task", "work", "assigned"]):
        intent = "query_tasks"
    elif any(k in lower for k in ["நெய்", "முடி", "தயார்", "completed", "finished", "woven", "produced", "units", "saree", "புடவை"]):
        intent = "update_production"
    elif any(k in lower for k in ["வருகை", "வந்துவிட்டேன்", "attendance", "present", "check in", "checkin"]):
        intent = "mark_attendance"
    elif any(k in lower for k in ["சிக்கல்", "பழுது", "problem", "issue", "difficulty", "broken", "loom"]):
        intent = "report_difficulty"
    elif any(k in lower for k in ["இருப்பு", "stock", "inventory", "material"]):
        intent = "query_inventory"
    elif quantity > 0:
        intent = "update_production"

    requires_confirmation = intent in {"update_production", "mark_attendance", "report_difficulty"}

    return {
        "operating_mode": "multilingual_tamil_english_nlu",
        "whisper_status": "browser_web_speech_or_text_with_nlu_parser",
        "detected_language": detected_lang,
        "intent": intent,
        "entities": {
            "quantity": quantity,
            "raw_text": cleaned,
            "role": role,
        },
        "requires_confirmation": requires_confirmation,
    }
