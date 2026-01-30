import { NextResponse } from "next/server"
import storiesData from "@/data/stories.json"

// 테마 매핑 (앱 테마 → JSON 파일 테마)
const themeMapping: Record<string, string> = {
  dungeon: "fantasy",
  space: "scifi",
  zombie: "martial",
  healing: "healing"
}

// 운동 매핑 (새 어깨 운동 → JSON 파일 운동)
const exerciseMapping: Record<string, string> = {
  shoulderFlexion: "armRaise",
  shoulderAbduction: "armRaise",
  shoulderInternalRotation: "armRaise",
  shoulderExternalRotation: "armRaise",
}

// JSON 파일 타입 정의
interface StoryChapter {
  chapter: number
  title: string
  story: string
  action: string
}

interface ExerciseStory {
  title: string
  chapters: StoryChapter[]
}

interface ThemeStory {
  name: string
  imageStyle: string
  exercises: Record<string, ExerciseStory>
}

interface StoriesJson {
  stories: Record<string, ThemeStory>
}

export async function POST(req: Request) {
  try {
    const { theme = "dungeon", eventCount = 5, nickname = "영웅", exerciseId = "shoulderFlexion" } = await req.json()

    console.log("[CHAPTER API] 요청:", { theme, eventCount, nickname, exerciseId })

    // 테마와 운동 매핑
    const jsonTheme = themeMapping[theme] || "fantasy"
    const jsonExercise = exerciseMapping[exerciseId] || "armRaise"

    console.log("[CHAPTER API] 매핑:", { jsonTheme, jsonExercise })

    // 타입 캐스팅
    const stories = (storiesData as StoriesJson).stories

    // 해당 테마와 운동의 스토리 가져오기
    const themeStory = stories[jsonTheme]
    if (!themeStory) {
      console.error("[CHAPTER API] 테마를 찾을 수 없음:", jsonTheme)
      throw new Error(`테마 "${jsonTheme}"를 찾을 수 없습니다.`)
    }

    const exerciseStory = themeStory.exercises[jsonExercise]
    if (!exerciseStory) {
      console.error("[CHAPTER API] 운동을 찾을 수 없음:", jsonExercise)
      throw new Error(`운동 "${jsonExercise}"를 찾을 수 없습니다.`)
    }

    console.log("[CHAPTER API] 스토리 찾음:", exerciseStory.title)

    // eventCount만큼 챕터 선택 (최대 9개)
    const chaptersToUse = exerciseStory.chapters.slice(0, Math.min(eventCount, 9))

    // 이벤트 타입 결정 함수
    const getEventType = (index: number, total: number): string => {
      if (index === 0) return "story" // 첫 번째는 도입부
      if (index === total - 1) return "boss" // 마지막은 보스
      // 중간은 battle, obstacle, treasure 중 하나
      const types = ["battle", "obstacle", "treasure"]
      return types[index % types.length]
    }

    // 챕터를 이벤트 형식으로 변환
    const events = chaptersToUse.map((chapter, index) => {
      const eventType = getEventType(index, chaptersToUse.length)
      const isStoryOnly = eventType === "story"

      // 닉네임을 스토리에 삽입
      const narrative = `${chapter.story} "${nickname}, ${chapter.action}"`

      const event: {
        type: string
        narrative: string
        exerciseTarget?: number
        reward?: { exp: number }
      } = {
        type: eventType,
        narrative
      }

      // story 타입이 아닌 경우 운동 목표와 보상 추가
      if (!isStoryOnly) {
        event.exerciseTarget = eventType === "boss" ? 12 : 8
        event.reward = {
          exp: eventType === "boss" ? 30 : eventType === "treasure" ? 20 : 15
        }
      }

      return event
    })

    const chapter = {
      title: exerciseStory.title,
      events
    }

    console.log("[CHAPTER API] 응답 생성 완료:", chapter.title, "이벤트 수:", events.length)

    return NextResponse.json(chapter)
  } catch (error) {
    console.error("CHAPTER API ERROR:", error)
    return NextResponse.json(
      { error: "챕터 생성 실패" },
      { status: 500 }
    )
  }
}
