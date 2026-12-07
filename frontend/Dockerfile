# ---------- 1단계: React 빌드 ----------
# Node.js 이미지에서 React 코드를 HTML/JS 파일로 빌드한다
FROM node:24-alpine AS build
WORKDIR /app

# 라이브러리 설치
COPY package.json .
RUN npm install

# 소스 복사 후 빌드 → /app/dist 폴더에 결과 파일이 생성된다
COPY . .
RUN npm run build

# 1단계: React 빌드 (slim 이미지 사용으로 빌드 안정성 확보)
FROM node:20-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# ---------- 2단계: nginx로 화면 제공 ----------
# 빌드 결과물만 nginx 이미지로 복사한다 (Node.js는 최종 이미지에 포함되지 않아 가볍다)
FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]