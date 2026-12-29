# The film worker with everything it needs, so your own computer needs no Python or ffmpeg.
FROM python:3.13-slim
RUN apt-get update -q && apt-get install -y -q --no-install-recommends ffmpeg fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /film
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY clock.py scoreboard.py plays.py worker.py ./
RUN python -c "import scoreboard; scoreboard.reader()"
USER nobody
ENTRYPOINT ["python", "-u", "worker.py"]
