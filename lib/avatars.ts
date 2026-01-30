export interface AvatarOption {
  id: string
  name: string
  emoji: string
  image: string
  category: "fantasy" | "scifi" | "horror" | "other"
  description: string
  gradient: string
  unlockLevel: number
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  {
    id: "knight",
    name: "던전 기사",
    emoji: "🛡️",
    image: "/avatars/knight.png",
    category: "fantasy",
    description: "용감한 기사",
    gradient: "from-amber-500 to-orange-600",
    unlockLevel: 1,
  },
  {
    id: "survivor",
    name: "생존자",
    emoji: "🏃",
    image: "/avatars/survivor.png",
    category: "horror",
    description: "끝까지 살아남는 자",
    gradient: "from-red-500 to-rose-700",
    unlockLevel: 1,
  },
  {
    id: "archer",
    name: "궁수",
    emoji: "🏹",
    image: "/avatars/archer.png",
    category: "fantasy",
    description: "정확한 명사수",
    gradient: "from-lime-500 to-green-600",
    unlockLevel: 3,
  },
  {
    id: "healer",
    name: "힐러",
    emoji: "💚",
    image: "/avatars/healer.png",
    category: "fantasy",
    description: "치유의 마법사",
    gradient: "from-emerald-400 to-teal-600",
    unlockLevel: 5,
  },
  {
    id: "ninja",
    name: "닌자",
    emoji: "🥷",
    image: "/avatars/ninja.png",
    category: "other",
    description: "그림자 암살자",
    gradient: "from-violet-500 to-purple-700",
    unlockLevel: 7,
  },
  {
    id: "astronaut",
    name: "우주비행사",
    emoji: "🚀",
    image: "/avatars/astronaut.png",
    category: "scifi",
    description: "우주 탐험가",
    gradient: "from-blue-400 to-cyan-600",
    unlockLevel: 10,
  },
  {
    id: "zombie",
    name: "좀비",
    emoji: "🧟",
    image: "/avatars/zombie.png",
    category: "horror",
    description: "언데드 전사",
    gradient: "from-green-600 to-lime-700",
    unlockLevel: 15,
  },
  {
    id: "robot",
    name: "로봇",
    emoji: "🤖",
    image: "/avatars/robot.png",
    category: "scifi",
    description: "기계 전사",
    gradient: "from-slate-400 to-zinc-600",
    unlockLevel: 20,
  },
]

export const AVATAR_CATEGORIES = [
  { id: "all", name: "전체" },
  { id: "fantasy", name: "판타지" },
  { id: "scifi", name: "SF" },
  { id: "horror", name: "호러" },
  { id: "other", name: "기타" },
] as const

export const DEFAULT_AVATAR_ID = "knight"

export function getAvatar(id: string): AvatarOption {
  return AVATAR_OPTIONS.find((a) => a.id === id) || AVATAR_OPTIONS[0]
}

// =============================================
// 레벨 시스템
// =============================================

export interface LevelInfo {
  level: number
  title: string
  minExp: number
  maxExp: number
}

export const LEVEL_TABLE: LevelInfo[] = [
  { level: 1, title: "초보 재활러", minExp: 0, maxExp: 100 },
  { level: 2, title: "견습 재활러", minExp: 100, maxExp: 250 },
  { level: 3, title: "숙련 재활러", minExp: 250, maxExp: 500 },
  { level: 4, title: "베테랑 재활러", minExp: 500, maxExp: 800 },
  { level: 5, title: "엘리트 재활러", minExp: 800, maxExp: 1200 },
  { level: 6, title: "마스터 재활러", minExp: 1200, maxExp: 1700 },
  { level: 7, title: "그랜드마스터", minExp: 1700, maxExp: 2300 },
  { level: 8, title: "챔피언", minExp: 2300, maxExp: 3000 },
  { level: 9, title: "레전드", minExp: 3000, maxExp: 4000 },
  { level: 10, title: "신화", minExp: 4000, maxExp: 5500 },
  { level: 11, title: "초월자", minExp: 5500, maxExp: 7000 },
  { level: 12, title: "수호자", minExp: 7000, maxExp: 9000 },
  { level: 13, title: "정복자", minExp: 9000, maxExp: 11500 },
  { level: 14, title: "파괴자", minExp: 11500, maxExp: 14500 },
  { level: 15, title: "불멸자", minExp: 14500, maxExp: 18000 },
  { level: 16, title: "천상인", minExp: 18000, maxExp: 22000 },
  { level: 17, title: "반신", minExp: 22000, maxExp: 27000 },
  { level: 18, title: "신", minExp: 27000, maxExp: 33000 },
  { level: 19, title: "창조자", minExp: 33000, maxExp: 40000 },
  { level: 20, title: "전설의 시작", minExp: 40000, maxExp: Infinity },
]

export interface CalculatedLevel {
  level: number
  title: string
  currentExp: number
  nextLevelExp: number
  progress: number // 0~1
  totalExp: number
}

export function calculateLevel(totalExp: number): CalculatedLevel {
  let currentLevel = LEVEL_TABLE[0]

  for (const levelInfo of LEVEL_TABLE) {
    if (totalExp >= levelInfo.minExp) {
      currentLevel = levelInfo
    } else {
      break
    }
  }

  const expInLevel = totalExp - currentLevel.minExp
  const expForLevel = currentLevel.maxExp === Infinity
    ? 1
    : currentLevel.maxExp - currentLevel.minExp
  const progress = currentLevel.maxExp === Infinity
    ? 1
    : Math.min(1, expInLevel / expForLevel)

  return {
    level: currentLevel.level,
    title: currentLevel.title,
    currentExp: expInLevel,
    nextLevelExp: currentLevel.maxExp === Infinity ? expInLevel : expForLevel,
    progress,
    totalExp,
  }
}

// 레벨 색상 (레벨 뱃지 테두리 등)
export function getLevelColor(level: number): string {
  if (level >= 20) return "from-yellow-300 via-amber-400 to-yellow-500"
  if (level >= 15) return "from-red-400 via-rose-500 to-pink-500"
  if (level >= 10) return "from-purple-400 via-violet-500 to-indigo-500"
  if (level >= 7) return "from-blue-400 via-cyan-500 to-teal-400"
  if (level >= 5) return "from-green-400 via-emerald-500 to-teal-500"
  if (level >= 3) return "from-sky-400 to-blue-500"
  return "from-gray-400 to-slate-500"
}

// 레벨별 테두리 색상 (border용 단색) - 브론즈/실버/골드 티어
export function getLevelBorderClass(level: number): string {
  if (level >= 11) return "border-yellow-400 shadow-yellow-400/50"
  if (level >= 6) return "border-slate-300 shadow-slate-300/40"
  return "border-amber-600 shadow-amber-600/30"
}

// 운동으로 얻는 경험치
export const EXP_REWARDS = {
  repComplete: 5,
  setComplete: 50,
  dailyGoal: 200,
  streakBonus: 100,
}
