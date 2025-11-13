
# 진척도/체크리스트 최소 데모

## 로컬 실행 (Node.js 18+ 권장)
```bash
cd progress-checklist-demo
npm i
npm run start
# http://localhost:3000 접속
```
- **진행률 공식**: `(2*완료태스크 + 완료체크항목) / (2*전체태스크 + 전체체크항목) * 100`
- 엔드포인트: `/api/projects`, `/api/tasks`, `/api/checklist`, `/api/summary`
- DB: SQLite(`data.sqlite`). 최초 실행 시 `schema.sql`로 자동 초기화.
