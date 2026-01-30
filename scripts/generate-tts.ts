/**
 * 스토리 TTS 자동 생성 스크립트
 *
 * 사용법:
 *   npx tsx scripts/generate-tts.ts
 *   또는
 *   npm run generate-tts
 *
 * 옵션:
 *   --theme=fantasy      특정 테마만 생성
 *   --exercise=armRaise  특정 운동만 생성
 *   --chapter=1          특정 챕터만 생성
 *   --dry-run            실제 생성 없이 텍스트만 출력
 *   --force              이미 존재하는 파일도 다시 생성
 *
 * Windows: PowerShell SpeechSynthesis 사용 (한국어 음성 패키지 필요)
 * macOS: say 명령어 사용
 */

import * as fs from "fs"
import * as path from "path"
import { execSync } from "child_process"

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
  outputDir: path.join(process.cwd(), "public", "audio", "story"),
  storiesPath: path.join(process.cwd(), "data", "stories.json"),
  tempDir: path.join(process.cwd(), ".temp"),
  maxRetries: 2,
  retryDelay: 500,
  delayBetweenRequests: 100,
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
  const result: ReturnType<typeof parseArgs> = {
    dryRun: false,
    force: false,
  }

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

// 스토리 텍스트 생성 (story + action)
function createTTSText(chapter: Chapter): string {
  return `${chapter.story} ${chapter.action}`
}

// 파일명 생성
function getAudioFileName(
  themeId: string,
  exerciseId: string,
  chapterNum: number
): string {
  return `${themeId}-${exerciseId}-ch${chapterNum}.wav`
}

// 파일 경로 생성
function getAudioPath(
  themeId: string,
  exerciseId: string,
  chapterNum: number
): string {
  return path.join(
    CONFIG.outputDir,
    getAudioFileName(themeId, exerciseId, chapterNum)
  )
}

// 파일 존재 여부 확인
function audioExists(
  themeId: string,
  exerciseId: string,
  chapterNum: number
): boolean {
  return fs.existsSync(getAudioPath(themeId, exerciseId, chapterNum))
}

// 지연 함수
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Windows PowerShell TTS (텍스트 파일 방식)
function generateWithWindowsTTS(text: string, outputPath: string): boolean {
  try {
    // 출력 디렉토리 생성
    const dir = path.dirname(outputPath)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }

    // 임시 디렉토리 생성
    if (!fs.existsSync(CONFIG.tempDir)) {
      fs.mkdirSync(CONFIG.tempDir, { recursive: true })
    }

    // 텍스트를 임시 파일에 저장 (UTF-8 BOM 포함)
    const textPath = path.join(CONFIG.tempDir, "tts_text.txt")
    const bom = Buffer.from([0xEF, 0xBB, 0xBF])
    fs.writeFileSync(textPath, Buffer.concat([bom, Buffer.from(text, "utf8")]))

    // PowerShell 스크립트 파일 생성
    const scriptPath = path.join(CONFIG.tempDir, "tts_script.ps1")
    const psScript = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer

# 한국어 음성 찾기
$voices = $synth.GetInstalledVoices()
$koreanVoice = $voices | Where-Object { $_.VoiceInfo.Culture.Name -like "ko-*" } | Select-Object -First 1

if ($koreanVoice) {
    $synth.SelectVoice($koreanVoice.VoiceInfo.Name)
}

# 텍스트 파일 읽기
$text = Get-Content -Path "${textPath.replace(/\\/g, "\\\\")}" -Encoding UTF8 -Raw

$synth.Rate = -1
$synth.SetOutputToWaveFile("${outputPath.replace(/\\/g, "\\\\")}")
$synth.Speak($text)
$synth.SetOutputToNull()
$synth.Dispose()
`

    fs.writeFileSync(scriptPath, psScript, { encoding: "utf8" })

    // PowerShell 스크립트 실행
    execSync(
      `powershell -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"`,
      {
        encoding: "utf8",
        timeout: 60000,
        stdio: ["pipe", "pipe", "pipe"],
      }
    )

    // 임시 파일 삭제
    try {
      if (fs.existsSync(scriptPath)) fs.unlinkSync(scriptPath)
      if (fs.existsSync(textPath)) fs.unlinkSync(textPath)
    } catch {
      // 무시
    }

    return fs.existsSync(outputPath)
  } catch (error: any) {
    console.error(`  TTS 오류: ${error.message}`)
    return false
  }
}

// macOS say 명령어 TTS
function generateWithMacTTS(text: string, outputPath: string): boolean {
  try {
    const dir = path.dirname(outputPath)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }

    // 임시 디렉토리 생성
    if (!fs.existsSync(CONFIG.tempDir)) {
      fs.mkdirSync(CONFIG.tempDir, { recursive: true })
    }

    // 텍스트를 임시 파일에 저장
    const textPath = path.join(CONFIG.tempDir, "tts_text.txt")
    fs.writeFileSync(textPath, text, { encoding: "utf8" })

    // AIFF로 먼저 생성
    const aiffPath = outputPath.replace(/\.wav$/, ".aiff")

    execSync(`say -f "${textPath}" -o "${aiffPath}"`, { timeout: 60000 })

    // AIFF를 WAV로 변환
    execSync(`afconvert -f WAVE -d LEI16 "${aiffPath}" "${outputPath}"`, {
      timeout: 30000,
    })

    // 임시 파일 삭제
    try {
      if (fs.existsSync(aiffPath)) fs.unlinkSync(aiffPath)
      if (fs.existsSync(textPath)) fs.unlinkSync(textPath)
    } catch {
      // 무시
    }

    return fs.existsSync(outputPath)
  } catch (error: any) {
    console.error(`  macOS TTS 오류: ${error.message}`)
    return false
  }
}

// 플랫폼별 TTS 선택
async function generateTTS(
  text: string,
  outputPath: string,
  retryCount = 0
): Promise<boolean> {
  const platform = process.platform

  let success = false

  if (platform === "win32") {
    success = generateWithWindowsTTS(text, outputPath)
  } else if (platform === "darwin") {
    success = generateWithMacTTS(text, outputPath)
  } else {
    console.error("  지원하지 않는 플랫폼입니다. Windows 또는 macOS에서 실행하세요.")
    return false
  }

  if (!success && retryCount < CONFIG.maxRetries - 1) {
    console.log(`  ${CONFIG.retryDelay}ms 후 재시도...`)
    await delay(CONFIG.retryDelay)
    return generateTTS(text, outputPath, retryCount + 1)
  }

  return success
}

// 메인 함수
async function main() {
  const args = parseArgs()

  const platform = process.platform
  const platformName =
    platform === "win32"
      ? "Windows (SAPI)"
      : platform === "darwin"
      ? "macOS (say)"
      : "Unknown"

  console.log("\n=== 스토리 TTS 생성 스크립트 ===\n")
  console.log(`플랫폼: ${platformName}`)
  console.log(`출력 형식: WAV`)

  if (platform === "win32") {
    console.log("\n[참고] Windows에서 한국어 TTS를 사용하려면:")
    console.log("  설정 > 시간 및 언어 > 음성 에서 '한국어' 음성을 추가하세요.\n")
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

  // 생성할 TTS 목록 수집
  interface TTSTask {
    themeId: string
    exerciseId: string
    chapter: Chapter
    text: string
    filePath: string
  }

  const tasks: TTSTask[] = []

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

        const filePath = getAudioPath(themeId, exerciseId, chapter.chapter)

        // 이미 존재하는 파일 스킵 (--force 옵션이 없으면)
        if (!args.force && audioExists(themeId, exerciseId, chapter.chapter)) {
          continue
        }

        const text = createTTSText(chapter)

        tasks.push({
          themeId,
          exerciseId,
          chapter,
          text,
          filePath,
        })
      }
    }
  }

  console.log(`총 ${tasks.length}개의 TTS를 생성합니다.\n`)

  if (tasks.length === 0) {
    console.log("생성할 TTS가 없습니다.")
    return
  }

  // Dry run 모드
  if (args.dryRun) {
    console.log("=== DRY RUN 모드 ===\n")
    tasks.forEach((task, index) => {
      console.log(`[${index + 1}/${tasks.length}] ${path.basename(task.filePath)}`)
      console.log(`테마: ${task.themeId}, 운동: ${task.exerciseId}, 챕터: ${task.chapter.chapter}`)
      console.log(`제목: ${task.chapter.title}`)
      console.log(`텍스트: ${task.text.substring(0, 80)}...`)
      console.log(`글자 수: ${task.text.length}`)
      console.log("")
    })

    const totalChars = tasks.reduce((sum, t) => sum + t.text.length, 0)
    console.log(`\n총 글자 수: ${totalChars.toLocaleString()}자`)
    console.log(`예상 비용: 무료 (시스템 TTS)`)
    console.log(`예상 시간: ~${Math.ceil(tasks.length * 3 / 60)}분`)
    return
  }

  // TTS 생성
  let successCount = 0
  let failCount = 0
  const startTime = Date.now()

  for (let i = 0; i < tasks.length; i++) {
    const task = tasks[i]
    const fileName = path.basename(task.filePath)

    process.stdout.write(`[${i + 1}/${tasks.length}] ${fileName}...`)

    const success = await generateTTS(task.text, task.filePath)

    if (success) {
      console.log(` ✓`)
      successCount++
    } else {
      console.log(` ✗`)
      failCount++
    }

    // 딜레이
    if (i < tasks.length - 1) {
      await delay(CONFIG.delayBetweenRequests)
    }
  }

  const elapsedTime = Math.round((Date.now() - startTime) / 1000)

  // 임시 디렉토리 정리
  if (fs.existsSync(CONFIG.tempDir)) {
    try {
      fs.rmSync(CONFIG.tempDir, { recursive: true })
    } catch {
      // 무시
    }
  }

  // 결과 요약
  console.log("\n========== 결과 요약 ==========")
  console.log(`성공: ${successCount}개`)
  console.log(`실패: ${failCount}개`)
  console.log(`총계: ${tasks.length}개`)
  console.log(`소요 시간: ${Math.floor(elapsedTime / 60)}분 ${elapsedTime % 60}초`)
  console.log(`비용: 무료`)
  console.log(`저장 위치: ${CONFIG.outputDir}`)
}

// 실행
main().catch(console.error)
