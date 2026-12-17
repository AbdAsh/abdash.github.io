import { describe, it, expect } from 'vitest'
import { micErrorCode, openCleanMicrophone } from './mic'

function fakeMedia(result: 'ok' | Error) {
  const asked: MediaStreamConstraints[] = []
  const stopped: string[] = []
  const track = { kind: 'audio', readyState: 'live', stop: () => stopped.push('track') }
  const media = {
    getUserMedia: (constraints: MediaStreamConstraints) => {
      asked.push(constraints)
      if (result instanceof Error) return Promise.reject(result)
      return Promise.resolve({ getAudioTracks: () => [track], getTracks: () => [track] } as unknown as MediaStream)
    },
  }
  return { media: media as unknown as MediaDevices, asked, stopped, track }
}

describe('the cleaned microphone', () => {
  it('asks the browser to take out noise and echo before anything listens', async () => {
    const { media, asked, track } = fakeMedia('ok')
    const mic = await openCleanMicrophone(media)
    expect(asked).toHaveLength(1)
    expect(asked[0].audio).toMatchObject({
      channelCount: 1,
      noiseSuppression: true,
      echoCancellation: true,
      autoGainControl: true,
    })
    expect(mic.track).toBe(track)
  })

  it('lets go of the microphone when closed, once', async () => {
    const { media, stopped } = fakeMedia('ok')
    const mic = await openCleanMicrophone(media)
    mic.close()
    mic.close()
    expect(stopped).toEqual(['track'])
  })

  it('says a refused microphone and a missing one in the recogniser’s words', () => {
    expect(micErrorCode(new DOMException('no', 'NotAllowedError'))).toBe('not-allowed')
    expect(micErrorCode(new DOMException('no', 'SecurityError'))).toBe('not-allowed')
    expect(micErrorCode(new DOMException('none', 'NotFoundError'))).toBe('audio-capture')
    expect(micErrorCode(new DOMException('busy', 'NotReadableError'))).toBe('audio-capture')
    expect(micErrorCode(new Error('something else'))).toBe('unknown')
  })

  it('fails as the browser did', async () => {
    const { media } = fakeMedia(new DOMException('no', 'NotAllowedError'))
    await expect(openCleanMicrophone(media)).rejects.toMatchObject({ name: 'NotAllowedError' })
  })
})
