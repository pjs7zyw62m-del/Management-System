FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN mkdir -p /data && chown 10001:10001 /data
COPY evaluate.py test_evaluate.py fixture.json /app/
USER 10001:10001
RUN python -m unittest -v
ENTRYPOINT ["python", "/app/evaluate.py"]
CMD ["--input", "/app/fixture.json"]
