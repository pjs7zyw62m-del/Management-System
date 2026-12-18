FROM python:3.11-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libportaudio2 && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir --only-binary=:all: mediapipe==0.10.32 numpy==2.2.6 pillow==12.0.0 && pip check
WORKDIR /app
COPY --chmod=0444 perception.py test_perception.py /app/
RUN chmod 0555 /app
USER 65534:65534
ENTRYPOINT ["python","-B"]
