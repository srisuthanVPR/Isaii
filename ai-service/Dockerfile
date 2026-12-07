FROM python:3.11-slim

WORKDIR /app

COPY ai-service/requirements.txt .

RUN python -m pip install --upgrade pip --timeout 120

RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --timeout 120 --retries 10 -r requirements.txt

COPY ai-service/ .

EXPOSE 8000

CMD ["python", "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]