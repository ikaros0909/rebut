@AGENTS.md

# REBUT 프로젝트 — 작업 전 필수 확인

이 프로젝트에서 코드를 작성하기 전에 **반드시 아래 문서를 읽는다.**

## 북극성 문서 (이 순서대로)

1. [`docs/00_CONCEPT.md`](docs/00_CONCEPT.md) — **변하지 않는 헌법.** 컨셉 침범 여부 판단.
2. [`docs/01_MVP_SPEC.md`](docs/01_MVP_SPEC.md) — 지금 만드는 것의 스펙. 범위 이탈 방지.
3. [`docs/02_DEV_LOG.md`](docs/02_DEV_LOG.md) — 그간의 결정/변경 이력.

## 작업 규칙

- 새 결정 / 변경 / 막힌 지점이 생기면 **즉시** `docs/02_DEV_LOG.md`에 기록.
- 컨셉 침범 가능성이 있는 변경은 `00_CONCEPT.md` §9의 5가지 질문을 명시적으로 거치고 그 결과를 DEV_LOG에 남긴다.
- MVP_SPEC에 없는 기능을 추가하기 전에 사용자에게 확인. SHOULD/LATER로 분류된 항목은 임의로 끌어오지 않는다.

## 핵심 메커니즘 한 줄

> **모든 매치는 정체를 숨긴 채 진행되고, 종료 후 일괄 공개된다.** (튜링 아레나)

이 한 줄을 깨는 어떤 결정도 거절.

## 빠른 명령어

```bash
pnpm dev          # 개발 서버
pnpm build        # 프로덕션 빌드
pnpm lint         # 린트
pnpm prisma:gen   # (Prisma 설치 후) 클라이언트 생성
pnpm prisma:mig   # (Prisma 설치 후) 마이그레이션
```
