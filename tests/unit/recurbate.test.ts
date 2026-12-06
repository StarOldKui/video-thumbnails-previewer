import { afterEach, describe, expect, it, vi } from "vitest"

import {
  createRecurbateSeekToTime,
  getRecurbateTimelineDuration,
  loadRecurbatePreview
} from "~recurbate"
import type { PreviewContext } from "~runtime/types"

const STRIPE_URL = "https://cdn.mediafront.club/thumbs/abc-stripe.jpg"

function stubRecurbatePage(imageLoads: boolean): string[] {
  const loadedSources: string[] = []
  const timeline = {
    dataset: { duration: "3600" },
    getAttribute: (name: string) =>
      name === "data-background-image" ? STRIPE_URL : null,
    style: { backgroundImage: "" }
  }

  vi.stubGlobal("document", {
    getElementById: (id: string) => (id === "timeline" ? timeline : null),
    querySelector: () => null
  })
  vi.stubGlobal(
    "Image",
    class {
      onerror: (() => void) | null = null
      onload: (() => void) | null = null

      set src(value: string) {
        loadedSources.push(value)
        queueMicrotask(() => (imageLoads ? this.onload?.() : this.onerror?.()))
      }
    }
  )

  return loadedSources
}

function createPreviewContext(): PreviewContext {
  return {
    afterThumbnailSeek: vi.fn(),
    runProviderAction: vi.fn()
  } as unknown as PreviewContext
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("recurbate", () => {
  it("uses timeline duration plus preroll as a fallback video duration", () => {
    expect(
      getRecurbateTimelineDuration({
        dataset: {
          duration: "4529.999333",
          prerollDuration: "2.37"
        }
      } as unknown as HTMLElement)
    ).toBeCloseTo(4532.369333)
  })

  it("seeks through the recurbate action before running after-seek UX", async () => {
    const afterThumbnailSeek = vi.fn()
    const runProviderAction = vi.fn(async () => null)
    const seekToTime = createRecurbateSeekToTime({
      afterThumbnailSeek,
      runProviderAction
    })

    await seekToTime(120)

    expect(runProviderAction).toHaveBeenCalledWith("seek", { timestamp: 120 })
    expect(afterThumbnailSeek).toHaveBeenCalledOnce()
  })

  it("falls back to direct video seeking when the recurbate action fails", async () => {
    const video = { currentTime: 0 }
    const afterThumbnailSeek = vi.fn()
    const runProviderAction = vi.fn(async () => {
      throw new Error("failed")
    })
    vi.stubGlobal("document", {
      querySelector: vi.fn(() => video)
    })

    const seekToTime = createRecurbateSeekToTime({
      afterThumbnailSeek,
      runProviderAction
    })

    await seekToTime(240)

    expect(video.currentTime).toBe(240)
    expect(afterThumbnailSeek).toHaveBeenCalledOnce()
  })

  it("previews the stripe as 128 sprite frames over the page stripe URL", async () => {
    const loadedSources = stubRecurbatePage(true)
    const context = createPreviewContext()

    const data = await loadRecurbatePreview(context)

    expect(loadedSources).toEqual([STRIPE_URL])
    expect(data.metadata).toEqual({ totalThumbnails: 128, videoDuration: 3600 })
    expect(
      data.thumbnails.every((thumbnail) => thumbnail.dataUrl === STRIPE_URL)
    ).toBe(true)
    expect(data.thumbnails[5].sprite).toEqual({
      imageHeight: 90,
      imageWidth: 20480,
      sourceHeight: 90,
      sourceWidth: 160,
      sourceX: 800,
      sourceY: 0
    })
    expect(data.thumbnails[127].timestamp).toBeCloseTo((127 / 128) * 3600)
  })

  it("fails the preview when the stripe image cannot load", async () => {
    stubRecurbatePage(false)

    await expect(loadRecurbatePreview(createPreviewContext())).rejects.toThrow(
      "Recurbate stripe image failed to load"
    )
  })
})
