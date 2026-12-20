FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN pip install --no-cache-dir mem0ai==2.2.1 ollama==0.6.1 && mkdir -p /data/mem0 && chown -R 10001:10001 /data
COPY uniform-ai/ /app/uniform-ai/
COPY --chmod=0644 gunner-local/*.py gunner-local/persona.txt /app/
USER 10001:10001
EXPOSE 8789
CMD ["python","runtime.py"]
