/**
 * The visitor's microphone, cleaned up by the browser before anything listens.
 *
 * Left to itself Chrome's recogniser opens the microphone raw: the hum of the
 * room, a fan, a keyboard and the agent's own voice from the speakers all go
 * to the speech service along with the visitor. Asked for through
 * getUserMedia, the same microphone comes through the browser's own audio
 * processing (the one video calls use): noise suppression, echo cancellation,
 * which takes out what the page itself is playing, and gain control. Where the
 * hardware offers voice isolation it is asked for too.
 *
 * One microphone serves a whole voice session: Chrome's recogniser listens to
 * its track, and so does hosted listening if the loop moves there.
 */

export interface CleanMicrophone {
  readonly stream: MediaStream
  readonly track: MediaStreamTrack
  close(): void
}

export async function openCleanMicrophone(media: MediaDevices = navigator.mediaDevices): Promise<CleanMicrophone> {
  const stream = await media.getUserMedia({
    audio: {
      channelCount: 1,
      noiseSuppression: true,
      echoCancellation: true,
      autoGainControl: true,
      // Not in every browser's types yet; ignored where it is not offered.
      ...({ voiceIsolation: true } as MediaTrackConstraints),
    },
  })
  const [track] = stream.getAudioTracks()
  let closed = false
  return {
    stream,
    track,
    close() {
      if (closed) return
      closed = true
      stream.getTracks().forEach((t) => t.stop())
    },
  }
}

/** A failure to open the microphone, in the words the recogniser uses for the same thing. */
export function micErrorCode(e: unknown): 'not-allowed' | 'audio-capture' | 'unknown' {
  const name = (e as { name?: unknown })?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'not-allowed'
  if (name === 'NotFoundError' || name === 'NotReadableError' || name === 'OverconstrainedError') return 'audio-capture'
  return 'unknown'
}
