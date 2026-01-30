# HearO AI 호출 최적화 계획서

## 1. 현황 vs 개선 후 비교표

| 항목 | 현재 | 개선 후 | 절감률 |
|------|------|---------|--------|
| **OpenAI 토큰/게임** | ~2,950 | ~500 | **83%** |
| **이미지 생성 호출/게임** | 4-8회 | 0-2회 | **75%** |
| **응답 시간 (첫 화면)** | 5-10초 | 0.5초 | **95%** |
| **월간 비용 (10게임/일)** | $75-375 | $10-50 | **85%** |

## 2. 스토리라인 구조 설계

### 2.1 게임 세션 흐름

```
┌─────────────────────────────────────────────────────────────┐
│                    게임 세션 흐름                             │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  [시작]                                                       │
│    │                                                          │
│    ├─→ 템플릿에서 챕터 구조 선택                              │
│    │   (테마 + 이벤트수 + 운동종류 조합)                       │
│    │                                                          │
│    ├─→ 동적 변수 주입                                         │
│    │   {nickname}, {exerciseName}, {targetReps}               │
│    │                                                          │
│    └─→ 캐시된 이미지 로드 또는 프리셋 사용                     │
│                                                               │
│  [진행] - 이벤트 루프                                         │
│    │                                                          │
│    ├─→ 이벤트 타입별 템플릿 선택                              │
│    │   story | battle | obstacle | treasure | boss            │
│    │                                                          │
│    ├─→ 캐시된 이미지 확인                                     │
│    │   ├─ 있음: 즉시 표시                                     │
│    │   └─ 없음: 프리셋 이미지 사용                            │
│    │                                                          │
│    └─→ 운동 진행 → 다음 이벤트                                │
│                                                               │
│  [완료]                                                       │
│    │                                                          │
│    ├─→ 결과 스토리 템플릿 선택                                │
│    │   (성공률, 점수 기반)                                    │
│    │                                                          │
│    └─→ 캐시된 결과 이미지 사용                                │
│                                                               │
│  [특수 케이스: AI 호출 필요]                                   │
│    │                                                          │
│    ├─→ 사용자 최초 플레이 시                                  │
│    ├─→ 특별 이벤트 (보스, 레어 이벤트)                        │
│    └─→ 캐시 만료 후 갱신                                      │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 이벤트 타입별 콘텐츠 분류

| 이벤트 | 동적 요소 | 정적 요소 | AI 필요 |
|--------|----------|----------|---------|
| story | {nickname} | 배경 설명 | 최초 1회 |
| battle | {nickname}, {reps} | 전투 묘사 | 불필요 |
| obstacle | {nickname}, {exercise} | 장애물 묘사 | 불필요 |
| treasure | {nickname}, {item} | 발견 묘사 | 불필요 |
| boss | {nickname}, {reps} | 보스 묘사 | 불필요 |

## 3. 캐싱 전략 상세

### 3.1 무엇을 캐싱할 것인가

```typescript
// 캐싱 대상 분류
const CACHING_STRATEGY = {
  // 영구 캐싱 (거의 변하지 않음)
  permanent: [
    'theme_backgrounds',      // 테마별 배경 이미지 (4개)
    'character_portraits',    // 캐릭터 초상화 (4개 x 5표정 = 20개)
    'ui_assets',              // UI 이미지들
    'common_tts',             // 공통 TTS (시작, 완료, 격려 등)
  ],

  // 세션 캐싱 (게임 세션 동안)
  session: [
    'generated_chapter',      // 생성된 챕터 데이터
    'event_images',           // 이벤트별 이미지
  ],

  // 조건부 캐싱 (조건 충족 시)
  conditional: [
    'result_story',           // 점수대별 결과 스토리
    'special_events',         // 특별 이벤트 콘텐츠
  ]
};
```

### 3.2 캐시 키 네이밍 컨벤션

```typescript
// 캐시 키 형식
const CACHE_KEY_FORMAT = {
  // 이미지: hearo:img:{theme}:{eventType}:{variation}
  image: 'hearo:img:dungeon:battle:01',

  // 스토리: hearo:story:{theme}:{eventCount}:{hash}
  story: 'hearo:story:dungeon:5:abc123',

  // TTS: hearo:tts:{category}:{id}
  tts: 'hearo:tts:encourage:start_01',

  // 챕터: hearo:chapter:{theme}:{eventCount}:{exercise}:{hash}
  chapter: 'hearo:chapter:dungeon:5:armRaise:def456',
};
```

### 3.3 캐시 저장소 선택

| 저장소 | 용도 | 용량 | 만료 |
|--------|------|------|------|
| **메모리 (Map)** | 세션 내 임시 데이터 | 제한 없음 | 세션 종료 시 |
| **localStorage** | 이미지 URL, 설정 | 5-10MB | 7일 |
| **IndexedDB** | 대용량 캐시 (이미지 blob) | 50MB+ | 30일 |
| **서버 캐시** | 공통 프리셋 | 무제한 | 영구 |

### 3.4 캐시 만료/갱신 정책

```typescript
const CACHE_EXPIRY = {
  // 이미지 캐시: 7일
  image: 7 * 24 * 60 * 60 * 1000,

  // 스토리 캐시: 30일 (잘 변하지 않음)
  story: 30 * 24 * 60 * 60 * 1000,

  // 챕터 캐시: 24시간 (다양성 유지)
  chapter: 24 * 60 * 60 * 1000,

  // TTS 캐시: 영구 (갱신 시에만 삭제)
  tts: Infinity,
};

// 캐시 갱신 조건
const CACHE_REFRESH_CONDITIONS = {
  // 앱 업데이트 시
  appVersion: true,

  // 사용자 요청 시 (설정에서)
  userRequest: true,

  // 서버 푸시 시 (새 콘텐츠)
  serverPush: true,
};
```

## 4. 동적 변수 시스템

### 4.1 변수 목록과 타입 정의

```typescript
// lib/templates/variables.ts

interface StoryVariables {
  // 사용자 정보
  nickname: string;           // 플레이어 닉네임

  // 운동 정보
  exerciseName: string;       // 운동 이름 (한글)
  exerciseNameEn: string;     // 운동 이름 (영문)
  exerciseAction: string;     // 동작 설명
  targetReps: number;         // 목표 횟수
  currentRep: number;         // 현재 횟수

  // 게임 진행
  eventIndex: number;         // 현재 이벤트 인덱스
  totalEvents: number;        // 전체 이벤트 수
  currentExp: number;         // 현재 경험치

  // 결과
  completionRate: number;     // 완료율 (0-100)
  score: number;              // 점수
  duration: number;           // 소요 시간 (초)

  // 테마별
  npcName: string;            // NPC 이름
  enemyName: string;          // 적 이름
  locationName: string;       // 장소 이름
}

// 테마별 NPC/적/장소 매핑
const THEME_ENTITIES = {
  dungeon: {
    npcName: '현자 아르카나',
    enemyNames: ['고블린', '오크', '드래곤'],
    locationName: '마법의 던전',
  },
  space: {
    npcName: 'AI 동료 노바',
    enemyNames: ['외계인', '운석', '적대 AI'],
    locationName: '우주 정거장',
  },
  zombie: {
    npcName: '생존자 리더',
    enemyNames: ['좀비', '감염자', '뮤턴트'],
    locationName: '폐허가 된 도시',
  },
  healing: {
    npcName: '마을 어르신',
    enemyNames: ['잡초', '해충', '더러운 빨래'],
    locationName: '평화로운 마을',
  },
};
```

### 4.2 변수 주입 시점과 방법

```typescript
// lib/templates/inject.ts

function injectVariables(template: string, vars: StoryVariables): string {
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    return vars[key as keyof StoryVariables]?.toString() || match;
  });
}

// 사용 예시
const template = "{nickname}님, {exerciseName}을 {targetReps}회 수행하세요!";
const result = injectVariables(template, {
  nickname: "영웅",
  exerciseName: "팔 들어올리기",
  targetReps: 10,
});
// 결과: "영웅님, 팔 들어올리기를 10회 수행하세요!"
```

### 4.3 템플릿 예시

```typescript
// lib/templates/event-templates.ts

const EVENT_TEMPLATES = {
  dungeon: {
    battle: {
      narratives: [
        "{npcName}가 외쳤다. \"{nickname}! 저기 {enemyName}이 나타났다! {exerciseAction}으로 물리쳐라!\"",
        "어둠 속에서 {enemyName}의 눈이 빛난다. {nickname}은 {exerciseName}를 준비한다.",
        "\"조심해, {nickname}!\" {npcName}의 경고와 함께 {enemyName}이 돌진한다!",
      ],
      successMessages: [
        "멋지다, {nickname}! {currentRep}회의 {exerciseName}으로 {enemyName}을 물리쳤다!",
        "{nickname}의 강력한 {exerciseAction}! {enemyName}이 쓰러졌다!",
      ],
    },
    treasure: {
      narratives: [
        "반짝이는 무언가가 보인다. {npcName}가 말했다. \"{nickname}, 저건 보물 상자야!\"",
        "숨겨진 방에서 {nickname}은 황금빛 상자를 발견했다.",
      ],
    },
    // ... 더 많은 템플릿
  },
  // ... 다른 테마들
};
```

## 5. AI 호출 최적화 규칙

### 5.1 AI 호출 결정 로직

```typescript
// lib/ai-service/aiDecisionEngine.ts

interface AIDecisionResult {
  shouldCallAI: boolean;
  reason: string;
  fallbackTemplate?: string;
}

function shouldCallStoryAI(params: {
  theme: Theme;
  eventCount: number;
  exerciseId: string;
  cacheExists: boolean;
  userPlayCount: number;
}): AIDecisionResult {

  // 캐시 있으면 AI 호출 불필요
  if (params.cacheExists) {
    return { shouldCallAI: false, reason: 'cache_hit' };
  }

  // 첫 번째 플레이는 AI로 신선한 경험 제공
  if (params.userPlayCount === 0) {
    return { shouldCallAI: true, reason: 'first_play' };
  }

  // 20% 확률로 AI 호출 (다양성 유지)
  if (Math.random() < 0.2) {
    return { shouldCallAI: true, reason: 'variety' };
  }

  // 나머지는 템플릿 사용
  return {
    shouldCallAI: false,
    reason: 'template_sufficient',
    fallbackTemplate: getRandomTemplate(params.theme, params.exerciseId)
  };
}

function shouldCallImageAI(params: {
  theme: Theme;
  eventType: EventType;
  cacheExists: boolean;
  presetExists: boolean;
}): AIDecisionResult {

  // 캐시 있으면 사용
  if (params.cacheExists) {
    return { shouldCallAI: false, reason: 'cache_hit' };
  }

  // 프리셋 있으면 사용
  if (params.presetExists) {
    return { shouldCallAI: false, reason: 'preset_available' };
  }

  // 보스 이벤트만 AI 생성
  if (params.eventType === 'boss') {
    return { shouldCallAI: true, reason: 'boss_event' };
  }

  // 나머지는 프리셋 폴백
  return { shouldCallAI: false, reason: 'use_fallback_preset' };
}
```

### 5.2 호출 판단 플로우차트

```
┌─────────────────────────────────────────────────────────────┐
│                   AI 호출 결정 플로우                         │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  [요청 수신]                                                  │
│       │                                                       │
│       ▼                                                       │
│  ┌─────────────┐                                             │
│  │ 캐시 확인   │                                             │
│  └──────┬──────┘                                             │
│         │                                                     │
│    ┌────┴────┐                                               │
│    │         │                                                │
│    ▼         ▼                                                │
│  [있음]    [없음]                                             │
│    │         │                                                │
│    ▼         ▼                                                │
│  캐시 반환  ┌─────────────┐                                  │
│            │ 프리셋 확인  │                                  │
│            └──────┬──────┘                                   │
│                   │                                           │
│              ┌────┴────┐                                     │
│              │         │                                      │
│              ▼         ▼                                      │
│            [있음]    [없음]                                   │
│              │         │                                      │
│              ▼         ▼                                      │
│          프리셋 반환  ┌─────────────┐                        │
│                      │ AI 호출 필요? │                       │
│                      └──────┬──────┘                         │
│                             │                                 │
│                        ┌────┴────┐                           │
│                        │         │                            │
│                        ▼         ▼                            │
│                      [예]      [아니오]                       │
│                        │         │                            │
│                        ▼         ▼                            │
│                    AI 호출    템플릿 사용                     │
│                        │         │                            │
│                        ▼         ▼                            │
│                    캐시 저장   결과 반환                      │
│                        │                                      │
│                        ▼                                      │
│                    결과 반환                                  │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

### 5.3 하이브리드 접근법

```typescript
// 템플릿 + AI 보완 예시

async function generateChapterHybrid(params: ChapterParams): Promise<Chapter> {
  // 1. 기본 구조는 템플릿에서 가져오기
  const baseChapter = getChapterTemplate(params.theme, params.eventCount);

  // 2. 동적 변수 주입
  const injectedChapter = injectVariables(baseChapter, {
    nickname: params.nickname,
    exerciseName: getExerciseName(params.exerciseId),
    // ...
  });

  // 3. 특별 이벤트만 AI로 보강 (선택적)
  if (shouldEnhanceWithAI(params)) {
    const bossEvent = injectedChapter.events.find(e => e.type === 'boss');
    if (bossEvent) {
      bossEvent.narrative = await enhanceNarrativeWithAI(bossEvent.narrative, params);
    }
  }

  return injectedChapter;
}
```

## 6. 코드 수정 계획

### 6.1 새로 생성할 파일

```
lib/
├── templates/
│   ├── story-templates.ts      # 챕터 스토리 템플릿 (4 테마 x 3 길이)
│   ├── event-templates.ts      # 이벤트 내러티브 템플릿
│   ├── result-templates.ts     # 결과 스토리 템플릿
│   ├── variables.ts            # 동적 변수 타입 정의
│   └── inject.ts               # 변수 주입 유틸리티
│
├── cache/
│   ├── storyCache.ts           # 스토리 캐싱
│   └── cacheManager.ts         # 통합 캐시 매니저
│
├── ai-service/
│   ├── storyGenerator.ts       # 하이브리드 스토리 생성기
│   ├── imageGenerator.ts       # 최적화된 이미지 생성기
│   └── aiDecisionEngine.ts     # AI 호출 결정 엔진
│
└── presets/
    └── imagePresets.ts         # 프리셋 이미지 URL 목록
```

### 6.2 수정할 기존 파일

| 파일 | 변경 내용 |
|------|----------|
| `app/play/hooks/useGameState.ts` | 캐싱 로직 강화, 템플릿 우선 사용 |
| `app/api/generate/chapter/route.ts` | 템플릿 폴백 추가, 캐시 확인 |
| `app/api/generate/image/route.ts` | 프리셋 확인 로직 추가 |
| `app/result/result-content.tsx` | 템플릿 기반 결과 생성 |
| `lib/imageCache.ts` | 캐시 기능 확장 (IndexedDB) |

### 6.3 마이그레이션 순서

```
Phase 1: 템플릿 시스템 (1-2일)
├── lib/templates/*.ts 파일 생성
├── 기존 프롬프트에서 템플릿 추출
└── 변수 주입 시스템 구현

Phase 2: 캐싱 강화 (1일)
├── storyCache.ts 구현
├── cacheManager.ts 구현
└── 기존 imageCache.ts 확장

Phase 3: AI 결정 엔진 (1일)
├── aiDecisionEngine.ts 구현
├── 호출 로직 리팩토링
└── 폴백 메커니즘 추가

Phase 4: 프리셋 시스템 (1-2일)
├── 프리셋 이미지 생성 (테마별 10-20개)
├── imagePresets.ts 구현
└── API 라우트 수정

Phase 5: 테스트 및 최적화 (1일)
├── 전체 흐름 테스트
├── 성능 측정
└── 미세 조정
```

## 7. 예상 효과

### 7.1 비용 절감

| 항목 | 현재 (월) | 개선 후 (월) | 절감 |
|------|----------|-------------|------|
| OpenAI | $3-5 | $0.5-1 | **80%** |
| Replicate | $75-375 | $10-50 | **85%** |
| **총 비용** | **$78-380** | **$10-51** | **~87%** |

### 7.2 성능 개선

| 항목 | 현재 | 개선 후 | 개선 |
|------|------|---------|------|
| 첫 화면 로딩 | 5-10초 | 0.5초 | **95%** |
| 이벤트 전환 | 3-5초 | 0.1초 | **98%** |
| 결과 페이지 | 5-8초 | 0.5초 | **94%** |

### 7.3 사용자 경험

- 즉각적인 응답으로 몰입감 향상
- 일관된 스토리 품질 보장
- 오프라인 플레이 가능성 (캐시 활용)

---

## 8. 즉시 적용 가능한 빠른 개선

### 8.1 이미지 생성 비용 90% 절감 (1시간 내 적용)

```typescript
// 현재 문제: 매 이벤트마다 Replicate 호출 ($0.01-0.05/회)
// 해결: Pollinations 우선 사용 (무료)

// app/api/generate/image/route.ts 수정
export async function POST(req: Request) {
  const { prompt, seed } = await req.json();

  // 변경: Pollinations를 기본으로 사용
  const imageUrl = generateWithPollinations(prompt);

  return NextResponse.json({
    image: imageUrl,
    provider: "pollinations",
  });
}
```

### 8.2 챕터 캐싱 (30분 내 적용)

```typescript
// lib/cache/chapterCache.ts

const CHAPTER_CACHE_KEY = 'hearo:chapters';

export function getCachedChapter(
  theme: string,
  eventCount: number,
  exerciseId: string
): Chapter | null {
  const key = `${theme}:${eventCount}:${exerciseId}`;
  const cache = JSON.parse(localStorage.getItem(CHAPTER_CACHE_KEY) || '{}');
  return cache[key] || null;
}

export function setCachedChapter(
  theme: string,
  eventCount: number,
  exerciseId: string,
  chapter: Chapter
): void {
  const key = `${theme}:${eventCount}:${exerciseId}`;
  const cache = JSON.parse(localStorage.getItem(CHAPTER_CACHE_KEY) || '{}');
  cache[key] = { ...chapter, cachedAt: Date.now() };
  localStorage.setItem(CHAPTER_CACHE_KEY, JSON.stringify(cache));
}
```

---

*이 문서는 HearO 프로젝트의 AI 호출 최적화를 위한 종합 계획서입니다.*
*작성일: 2026-01-09*
