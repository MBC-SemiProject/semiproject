# 파이썬 3.13 가벼운 버전 이미지를 기반으로 사용
FROM python:3.13-slim

# 컨테이너 안에서 작업할 폴더
WORKDIR /app

# 라이브러리 설치
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 백엔드 폴더 내부의 모든 파일 및 폴더(models 등)를 컨테이너로 복사
COPY . .

# FastAPI 서버 실행
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]