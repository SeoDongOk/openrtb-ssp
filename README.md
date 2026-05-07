# OpenRTB SSP Prototype

NestJS + TypeScript + Fastify + AWS ElastiCache for Redis + SQLite로 구현하는 SSP 실험 프로젝트입니다. 목표는 OpenRTB 형태의 요청을 받아 간단한 광고 경매를 수행하고, 운영 환경에서는 ElastiCache를 활용해 응답 시간을 줄이며 로컬에서는 Redis로 동일 흐름을 검증하는 것입니다.

## 목표

- OpenRTB 스타일의 `bid request`를 수신한다.
- 로컬 DB(SQLite)에 저장된 캠페인 데이터를 기준으로 경매를 수행한다.
- 운영 환경에서는 AWS ElastiCache를 이용해 반복 요청 결과를 짧게 캐시한다.
- 경매 결과와 레이턴시를 기록해 추후 최적화 포인트를 확인한다.
- 이후 예산 소진, 페이싱, 타임아웃 제어, 실험용 랭킹 로직을 확장하기 쉽게 만든다.

## 스택

- `NestJS`
- `TypeScript`
- `Fastify`
- `AWS ElastiCache for Redis` via `ioredis`
- `SQLite` via `TypeORM`

## 현재 포함된 기능

- `POST /api/openrtb/bid` OpenRTB 스타일의 최소 경매 엔드포인트
- `GET /api/health` 헬스체크
- SQLite 자동 초기화 및 샘플 캠페인 시드
- ElastiCache 또는 Redis 캐시가 죽어도 메모리 캐시로 폴백하는 구조
- 경매 이력(`auction_events`) 기록
- 도메인, 포맷, 예산 소진 여부, 페이싱 가중치를 반영한 단순 우승자 선택

## 프로젝트 구조

```text
src
├─ app.module.ts
├─ main.ts
├─ health
│  ├─ health.controller.ts
│  └─ health.module.ts
├─ auction
│  ├─ auction.controller.ts
│  ├─ auction.module.ts
│  ├─ auction.service.ts
│  ├─ redis.service.ts
│  ├─ dto
│  │  └─ openrtb-bid-request.dto.ts
│  └─ entities
│     ├─ campaign.entity.ts
│     └─ event.entity.ts
└─ scripts
   └─ seed.ts
```

## 실행 방법

### 1. 의존성 설치

```bash
npm install
```

### 2. 환경 변수 준비

```bash
cp .env.example .env
mkdir -p data
```

### 3. 로컬 Redis 실행

운영 환경에서는 AWS ElastiCache를 사용하고, 로컬 개발에서는 Docker Redis로 동일한 캐시 흐름을 검증합니다.

```bash
docker compose up -d redis
```

### 4. 개발 서버 실행

```bash
npm run start:dev
```

서버 기본 주소:

- API: `http://localhost:3000/api`
- Health: `http://localhost:3000/api/health`

## 예시 요청

```bash
curl -X POST http://localhost:3000/api/openrtb/bid \
  -H "Content-Type: application/json" \
  -d '{
    "id": "req-1001",
    "imp": [
      {
        "id": "imp-1",
        "bidfloor": 1.5,
        "banner": {
          "w": 300,
          "h": 250,
          "format": ["banner"]
        }
      }
    ],
    "site": {
      "domain": "news.example.com"
    },
    "device": {
      "ua": "Mozilla/5.0",
      "ip": "127.0.0.1"
    },
    "cur": "KRW"
  }'
```

예시 응답:

```json
{
  "id": "req-1001",
  "seatbid": [
    {
      "seat": "FoodApp",
      "bid": [
        {
          "id": "req-1001-FOODAPP_RETARGET",
          "impid": "imp-1",
          "price": 2.4914,
          "adomain": ["news.example.com"],
          "adm": "https://cdn.example.com/foodapp-300x250.png",
          "crid": "FOODAPP_RETARGET",
          "w": 300,
          "h": 250
        }
      ]
    }
  ],
  "cur": "KRW",
  "meta": {
    "cacheHit": false,
    "candidates": 2,
    "latencyMs": 7
  }
}
```

## 경매 흐름

1. 요청을 받으면 첫 번째 `imp`를 기준으로 최소 경매를 수행합니다.
2. SQLite에서 활성 캠페인을 조회합니다.
3. 도메인, 포맷, 예산 소진 여부를 필터링합니다.
4. `bidCpm`에 `pacingWeight`와 예산 사용 비율을 반영해 보정 입찰가를 계산합니다.
5. 보정 입찰가가 `bidfloor` 이상인 캠페인 중 최고가를 승자로 선택합니다.
6. 결과를 ElastiCache에 짧게 캐시하고, 이력은 SQLite에 기록합니다.

## 로컬 DB를 쓰는 이유

- SSP 핵심 흐름을 빠르게 검증하기 쉽습니다.
- 캠페인, 경매 이력, 페이싱 테스트를 하나의 파일 DB로 반복 실험할 수 있습니다.
- 추후 PostgreSQL 같은 운영 DB로 옮길 때도 `TypeORM` 계층을 유지할 수 있습니다.

## 다음 확장 추천

- `imp` 여러 개를 동시에 처리하는 멀티 슬롯 경매
- 광고주별 일 예산 / 시간대별 페이싱
- 클릭/노출 로그 적재와 정산 기초 로직
- 유저 세그먼트 타겟팅
- 타임아웃 이내 응답을 보장하는 비동기 후보 평가
- ElastiCache sorted set 기반의 랭킹 / 빈도 제한
- 성능 측정을 위한 `autocannon` 또는 `k6` 부하 테스트

## 운영 캐시 기준

- 운영 환경 캐시는 `AWS ElastiCache for Redis`를 사용한다.
- 애플리케이션은 `REDIS_URL` 환경 변수로 ElastiCache 엔드포인트에 연결한다.
- 로컬 개발 환경에서는 `docker compose`로 띄운 Redis를 사용한다.
- 캐시 장애 시 개발 편의를 위해 메모리 캐시로 폴백하지만, 운영 환경에서는 장애 감지와 무효화 정책을 별도로 추가해야 한다.

## 참고

현재 코드는 "실험 가능한 최소 SSP 골격"에 초점을 둡니다. 실제 운영용 SSP로 가려면 아래 항목이 추가로 필요합니다.

- 광고 검수 및 크리에이티브 안전성 검사
- 다중 DSP 연결
- 예외 상황별 OpenRTB 응답 코드 처리
- 관측성(로그, 메트릭, 트레이싱)
- 운영 DB 마이그레이션 전략
