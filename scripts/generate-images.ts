/**
 * Gemini API (Imagen 3)를 사용한 스토리 이미지 자동 생성 스크립트
 *
 * 사용법:
 *   npx tsx scripts/generate-images.ts
 *   또는
 *   npm run generate-images
 *
 * 옵션:
 *   --theme=fantasy    특정 테마만 생성
 *   --exercise=armRaise  특정 운동만 생성
 *   --chapter=1        특정 챕터만 생성
 *   --dry-run          실제 생성 없이 프롬프트만 출력
 *   --force            이미 존재하는 이미지도 다시 생성
 */

import { GoogleGenerativeAI } from "@google/generative-ai"
import * as fs from "fs"
import * as path from "path"

// 환경변수 로드 (.env.local)
function loadEnv() {
  const envPath = path.join(process.cwd(), ".env.local")
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, "utf-8")
    envContent.split("\n").forEach((line) => {
      const [key, ...valueParts] = line.split("=")
      if (key && valueParts.length > 0) {
        process.env[key.trim()] = valueParts.join("=").trim()
      }
    })
  }
}

loadEnv()

// 타입 정의
interface Chapter {
  chapter: number
  title: string
  story: string
  action: string
}

interface ExerciseStory {
  title: string
  chapters: Chapter[]
}

interface ThemeExercises {
  [exerciseId: string]: ExerciseStory
}

interface ThemeData {
  name: string
  imageStyle: string
  exercises: ThemeExercises
}

interface StoriesData {
  version: string
  themes: string[]
  exercises: string[]
  chaptersPerStory: number
  stories: {
    [themeId: string]: ThemeData
  }
}

// 설정
const CONFIG = {
  outputDir: path.join(process.cwd(), "public", "images", "story"),
  storiesPath: path.join(process.cwd(), "data", "stories.json"),
  maxRetries: 3,
  retryDelay: 2000, // ms
  delayBetweenRequests: 1500, // ms (API 레이트 리밋 방지)
}

// CLI 인자 파싱
function parseArgs(): {
  theme?: string
  exercise?: string
  chapter?: number
  dryRun: boolean
  force: boolean
} {
  const args = process.argv.slice(2)
  const result: ReturnType<typeof parseArgs> = { dryRun: false, force: false }

  args.forEach((arg) => {
    if (arg.startsWith("--theme=")) {
      result.theme = arg.split("=")[1]
    } else if (arg.startsWith("--exercise=")) {
      result.exercise = arg.split("=")[1]
    } else if (arg.startsWith("--chapter=")) {
      result.chapter = parseInt(arg.split("=")[1], 10)
    } else if (arg === "--dry-run") {
      result.dryRun = true
    } else if (arg === "--force") {
      result.force = true
    }
  })

  return result
}

// 스토리를 이미지 프롬프트로 변환
function createImagePrompt(
  themeData: ThemeData,
  exerciseId: string,
  chapter: Chapter
): string {
  const exerciseData = themeData.exercises[exerciseId]

  // 운동별 추가 키워드
  const exerciseKeywords: Record<string, string> = {
    armRaise:
      "character raising arms upward, reaching to the sky, powerful stance",
    squat: "character in squat position, strong legs, low stance",
    pushup: "character doing push-up, on the ground, upper body strength",
    lunge: "character lunging forward, dynamic movement, forward step",
  }

  // 프롬프트 구성
  const prompt = [
    // 기본 스타일
    themeData.imageStyle,
    // 스토리 상황
    chapter.story,
    // 액션
    chapter.action,
    // 운동 관련 키워드
    exerciseKeywords[exerciseId] || "",
    // 품질 관련 키워드
    "high quality, detailed illustration, vibrant colors, game art style, 16:9 aspect ratio",
    // 네거티브 (Imagen에서는 직접 지원 안 되지만 참고용)
    "no text, no watermark, no signature",
  ]
    .filter(Boolean)
    .join(", ")

  return prompt
}

// 파일명 생성
function getImageFileName(
  themeId: string,
  exerciseId: string,
  chapterNum: number
): string {
  return `${themeId}-${exerciseId}-ch${chapterNum}.png`
}

// 파일 경로 생성
function getImagePath(
  themeId: string,
  exerciseId: string,
  chapterNum: number
): string {
  return path.join(
    CONFIG.outputDir,
    getImageFileName(themeId, exerciseId, chapterNum)
  )
}

// 이미지 존재 여부 확인
function imageExists(
  themeId: string,
  exerciseId: string,
  chapterNum: number
): boolean {
  return fs.existsSync(getImagePath(themeId, exerciseId, chapterNum))
}

// 지연 함수
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Gemini API로 이미지 생성
async function generateImage(
  apiKey: string,
  prompt: string,
  retryCount = 0
): Promise<Buffer | null> {
  try {
    // Gemini 2.0 Flash Experimental 모델 사용 (이미지 생성 지원)
    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({
      model: "gemini-2.0-flash-exp-image-generation",
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"],
      } as any,
    })

    const result = await model.generateContent(
      `Generate a high-quality illustration image based on this description. Do not include any text in the image: ${prompt}`
    )

    const response = result.response
    const parts = response.candidates?.[0]?.content?.parts

    if (parts) {
      for (const part of parts) {
        if ((part as any).inlineData) {
          const imageData = (part as any).inlineData.data
          return Buffer.from(imageData, "base64")
        }
      }
    }

    console.error("  이미지 데이터를 찾을 수 없습니다.")
    return null
  } catch (error: any) {
    console.error(`이미지 생성 오류 (시도 ${retryCount + 1}):`, error.message)

    // 재시도
    if (retryCount < CONFIG.maxRetries - 1) {
      console.log(`  ${CONFIG.retryDelay}ms 후 재시도...`)
      await delay(CONFIG.retryDelay * (retryCount + 1))
      return generateImage(apiKey, prompt, retryCount + 1)
    }

    return null
  }
}

// 이미지 저장
function saveImage(imagePath: string, imageBuffer: Buffer): void {
  const dir = path.dirname(imagePath)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  fs.writeFileSync(imagePath, imageBuffer)
}

// 메인 함수
async function main() {
  const args = parseArgs()

  // API 키 확인
  const apiKey = process.env.GOOGLE_AI_API_KEY
  if (!apiKey) {
    console.error("오류: GOOGLE_AI_API_KEY가 설정되지 않았습니다.")
    console.error(".env.local 파일에 GOOGLE_AI_API_KEY를 추가해주세요.")
    process.exit(1)
  }

  // 스토리 데이터 로드
  if (!fs.existsSync(CONFIG.storiesPath)) {
    console.error(`오류: 스토리 파일을 찾을 수 없습니다: ${CONFIG.storiesPath}`)
    process.exit(1)
  }

  const storiesData: StoriesData = JSON.parse(
    fs.readFileSync(CONFIG.storiesPath, "utf-8")
  )

  // 출력 디렉토리 생성
  if (!fs.existsSync(CONFIG.outputDir)) {
    fs.mkdirSync(CONFIG.outputDir, { recursive: true })
  }

  // API 키 준비 (클라이언트 초기화는 필요할 때 함수 내에서)

  // 생성할 이미지 목록 수집
  interface ImageTask {
    themeId: string
    exerciseId: string
    chapter: Chapter
    prompt: string
    filePath: string
  }

  const tasks: ImageTask[] = []

  for (const themeId of storiesData.themes) {
    if (args.theme && args.theme !== themeId) continue

    const themeData = storiesData.stories[themeId]
    if (!themeData) continue

    for (const exerciseId of storiesData.exercises) {
      if (args.exercise && args.exercise !== exerciseId) continue

      const exerciseData = themeData.exercises[exerciseId]
      if (!exerciseData) continue

      for (const chapter of exerciseData.chapters) {
        if (args.chapter && args.chapter !== chapter.chapter) continue

        const filePath = getImagePath(themeId, exerciseId, chapter.chapter)

        // 이미 존재하는 이미지 스킵 (--force 옵션이 없으면)
        if (!args.force && imageExists(themeId, exerciseId, chapter.chapter)) {
          console.log(`스킵: ${path.basename(filePath)} (이미 존재)`)
          continue
        }

        const prompt = createImagePrompt(themeData, exerciseId, chapter)

        tasks.push({
          themeId,
          exerciseId,
          chapter,
          prompt,
          filePath,
        })
      }
    }
  }

  console.log(`\n총 ${tasks.length}개의 이미지를 생성합니다.\n`)

  if (tasks.length === 0) {
    console.log("생성할 이미지가 없습니다.")
    return
  }

  // Dry run 모드
  if (args.dryRun) {
    console.log("=== DRY RUN 모드 ===\n")
    tasks.forEach((task, index) => {
      console.log(`[${index + 1}/${tasks.length}] ${path.basename(task.filePath)}`)
      console.log(`테마: ${task.themeId}, 운동: ${task.exerciseId}, 챕터: ${task.chapter.chapter}`)
      console.log(`제목: ${task.chapter.title}`)
      console.log(`프롬프트: ${task.prompt.substring(0, 200)}...`)
      console.log("")
    })
    return
  }

  // 이미지 생성
  let successCount = 0
  let failCount = 0

  for (let i = 0; i < tasks.length; i++) {
    const task = tasks[i]
    const fileName = path.basename(task.filePath)

    console.log(`\n[${i + 1}/${tasks.length}] ${fileName} 생성 중...`)
    console.log(`  테마: ${task.themeId}, 운동: ${task.exerciseId}, 챕터: ${task.chapter.chapter}`)
    console.log(`  제목: ${task.chapter.title}`)

    const imageBuffer = await generateImage(apiKey, task.prompt)

    if (imageBuffer) {
      saveImage(task.filePath, imageBuffer)
      console.log(`  성공! 저장됨: ${task.filePath}`)
      successCount++
    } else {
      console.log(`  실패: 이미지 생성 불가`)
      failCount++
    }

    // API 레이트 리밋 방지를 위한 딜레이
    if (i < tasks.length - 1) {
      await delay(CONFIG.delayBetweenRequests)
    }
  }

  // 결과 요약
  console.log("\n========== 결과 요약 ==========")
  console.log(`성공: ${successCount}개`)
  console.log(`실패: ${failCount}개`)
  console.log(`총계: ${tasks.length}개`)
  console.log(`저장 위치: ${CONFIG.outputDir}`)
}

// 실행
main().catch(console.error)
