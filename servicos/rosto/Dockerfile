FROM python:3.12-slim

# O OpenCV precisa destas bibliotecas de sistema mesmo sem tela.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /srv
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UNIFACE_CACHE_DIR=/srv/modelos

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY motor.py app.py ./
# Os pesos descem no build: a primeira selfie não espera download, e o contêiner roda sem internet.
RUN python -c "from motor import Motor; Motor()"

RUN useradd --system --no-create-home rosto && chown -R rosto /srv
USER rosto

EXPOSE 8090
CMD ["uvicorn", "app:app_de_producao", "--factory", "--host", "0.0.0.0", "--port", "8090"]
