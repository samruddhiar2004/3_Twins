FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m -u 10001 app && mkdir data && chown app:app data
COPY --chown=app:app app app
COPY --chown=app:app config config
COPY --chown=app:app schemas schemas
COPY --chown=app:app static static
COPY --chown=app:app worker_entry.py worker_entry.py
USER app
EXPOSE 8000
CMD ["uvicorn","app.main:app","--host","0.0.0.0","--port","8000"]
