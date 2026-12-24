# Mo's voice server. The model is inside, so it starts without downloading anything.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY get_model.py .
RUN python get_model.py model

COPY words.py speech.py server.py ./
RUN useradd --system --no-create-home voice
USER voice

# VOICE_KEY has to be set. PORT is 8080 unless the host sets another one.
EXPOSE 8080
CMD ["python", "server.py"]
