FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN mkdir -p /data && chown 10001:10001 /data
COPY engine.py service.py archive_jobs.py daily_reports.py test_engine.py test_archive_jobs.py test_daily_reports.py /app/
USER 10001:10001
EXPOSE 8765
CMD ["python","service.py"]
