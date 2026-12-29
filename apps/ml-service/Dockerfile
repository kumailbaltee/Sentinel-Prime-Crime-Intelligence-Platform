FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Download NLTK data (optional depending on if it's done at runtime)
RUN python -m nltk.downloader punkt stopwords wordnet

COPY . .

EXPOSE 8000

CMD ["python", "app.py"]
