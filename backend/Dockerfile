FROM python:3.11-slim

WORKDIR /app

# Prevent Python from writing bytecode and buffer stdout
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt gunicorn \
    && addgroup --system tripdna \
    && adduser --system --ingroup tripdna tripdna

COPY --chown=tripdna:tripdna . .

USER tripdna

EXPOSE 5000

CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "3", "app:app"]
