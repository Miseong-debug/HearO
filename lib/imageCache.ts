// 이미지 캐싱 유틸리티
// 키 형식: theme-eventType-seed (예: "dungeon-battle-1001")

const CACHE_PREFIX = "hearo-image-cache:"
const CACHE_EXPIRY_DAYS = 7 // 7일 후 만료

interface CachedImage {
  url: string
  createdAt: number
}

// 캐시 키 생성 (테마 + 이벤트타입 + seed)
export function generateCacheKey(theme: string, eventType: string, seed: number): string {
  return `${CACHE_PREFIX}${theme}-${eventType}-${seed}`
}

// seed 생성 (테마, 이벤트타입, 이벤트인덱스 기반 - 항상 동일한 seed)
export function generateSeed(theme: string, eventType: string, eventIndex: number): number {
  // 해시 함수로 일관된 seed 생성
  const str = `${theme}-${eventType}-${eventIndex}`
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash // Convert to 32bit integer
  }
  // 양수로 변환하고 적절한 범위로 제한
  return Math.abs(hash) % 1000000
}

// 캐시에서 이미지 가져오기
export function getCachedImage(theme: string, eventType: string, seed: number): string | null {
  if (typeof window === "undefined") return null

  try {
    const key = generateCacheKey(theme, eventType, seed)
    const cached = localStorage.getItem(key)

    if (!cached) return null

    const data: CachedImage = JSON.parse(cached)

    // 만료 체크
    const expiryTime = CACHE_EXPIRY_DAYS * 24 * 60 * 60 * 1000
    if (Date.now() - data.createdAt > expiryTime) {
      localStorage.removeItem(key)
      return null
    }

    return data.url
  } catch (error) {
    console.error("캐시 읽기 오류:", error)
    return null
  }
}

// 캐시에 이미지 저장
export function setCachedImage(theme: string, eventType: string, seed: number, url: string): void {
  if (typeof window === "undefined") return

  try {
    const key = generateCacheKey(theme, eventType, seed)
    const data: CachedImage = {
      url,
      createdAt: Date.now()
    }
    localStorage.setItem(key, JSON.stringify(data))
  } catch (error) {
    console.error("캐시 저장 오류:", error)
    // localStorage 용량 초과 시 오래된 캐시 삭제
    clearOldCache()
  }
}

// 오래된 캐시 삭제
export function clearOldCache(): void {
  if (typeof window === "undefined") return

  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(CACHE_PREFIX)) {
        keys.push(key)
      }
    }

    // 만료된 항목 삭제
    const expiryTime = CACHE_EXPIRY_DAYS * 24 * 60 * 60 * 1000
    keys.forEach(key => {
      try {
        const cached = localStorage.getItem(key)
        if (cached) {
          const data: CachedImage = JSON.parse(cached)
          if (Date.now() - data.createdAt > expiryTime) {
            localStorage.removeItem(key)
          }
        }
      } catch {
        localStorage.removeItem(key)
      }
    })
  } catch (error) {
    console.error("캐시 정리 오류:", error)
  }
}

// 모든 이미지 캐시 삭제
export function clearAllImageCache(): void {
  if (typeof window === "undefined") return

  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(CACHE_PREFIX)) {
        keys.push(key)
      }
    }
    keys.forEach(key => localStorage.removeItem(key))
  } catch (error) {
    console.error("캐시 삭제 오류:", error)
  }
}
