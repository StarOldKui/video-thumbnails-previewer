import type { PreviewData, PreviewThumbnail } from "~runtime/types"

export interface SpriteGridData {
  columns: number
  frameCount?: number
  frameHeight: number
  frameWidth: number
  rows: number
  sampleRate: number
  urls: string[]
  videoDuration?: number
  seekToTime?: (timestamp: number) => void | Promise<void>
}

export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }
  return `${minutes}:${secs.toString().padStart(2, "0")}`
}

export async function waitForVideoDuration(
  video: HTMLVideoElement | null,
  timeout = 5000
): Promise<number | undefined> {
  if (!video) return undefined
  if (Number.isFinite(video.duration) && video.duration > 0) {
    return video.duration
  }

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      video.removeEventListener("loadedmetadata", onLoaded)
      resolve(undefined)
    }, timeout)

    const onLoaded = () => {
      clearTimeout(timer)
      video.removeEventListener("loadedmetadata", onLoaded)
      resolve(video.duration > 0 ? video.duration : undefined)
    }

    video.addEventListener("loadedmetadata", onLoaded)
  })
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error("Image failed to load"))
    img.src = src
  })
}

export function createSpriteGridPreview(data: SpriteGridData): PreviewData {
  const thumbnails: PreviewThumbnail[] = []
  const framesPerSprite = data.rows * data.columns
  const imageWidth = data.frameWidth * data.columns
  const imageHeight = data.frameHeight * data.rows
  const validUrls = data.urls.filter(Boolean)
  const availableFrameCount = validUrls.length * framesPerSprite
  const frameCount =
    data.frameCount && data.frameCount > 0
      ? Math.min(data.frameCount, availableFrameCount)
      : availableFrameCount

  for (let spriteIndex = 0; spriteIndex < validUrls.length; spriteIndex++) {
    const url = validUrls[spriteIndex]

    for (let gridIndex = 0; gridIndex < framesPerSprite; gridIndex++) {
      const frameIndex = spriteIndex * framesPerSprite + gridIndex
      if (frameIndex >= frameCount) break
      if (data.sampleRate !== 0 && gridIndex % (data.sampleRate + 1) !== 0) {
        continue
      }

      const index = thumbnails.length
      const col = gridIndex % data.columns
      const row = Math.floor(gridIndex / data.columns)

      thumbnails.push({
        dataUrl: url,
        index,
        sprite: {
          imageHeight,
          imageWidth,
          sourceHeight: data.frameHeight,
          sourceWidth: data.frameWidth,
          sourceX: col * data.frameWidth,
          sourceY: row * data.frameHeight
        },
        timestamp:
          data.videoDuration && frameCount > 0
            ? (frameIndex / frameCount) * data.videoDuration
            : undefined
      })
    }
  }

  return {
    thumbnails,
    metadata: {
      totalThumbnails: thumbnails.length,
      videoDuration: data.videoDuration
    },
    seekToTime: data.seekToTime
  }
}
