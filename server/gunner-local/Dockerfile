FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN pip install --no-cache-dir mem0ai==2.2.1 ollama==0.6.1 && mkdir -p /data/mem0 && chown -R 10001:10001 /data
COPY uniform-ai/ /app/uniform-ai/
COPY gunner-local/runtime.py gunner-local/web_research.py gunner-local/persona.txt gunner-local/test_runtime.py gunner-local/benchmark.py gunner-local/install-pilot.py /app/
USER 10001:10001
EXPOSE 8789
CMD ["python","runtime.py"]
