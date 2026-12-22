/** A short, quiet interaction sound. Created only after a user adds an item. */
let context: AudioContext | undefined;
export function playCampaignPop(enabled: boolean) {
  if (!enabled || typeof window === 'undefined' || !window.AudioContext) return;
  try {
    context ??= new AudioContext();
    const audio = context;
    void audio.resume().then(() => {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      const now = audio.currentTime;
      tone.type = 'sine';
      tone.frequency.setValueAtTime(580, now);
      tone.frequency.exponentialRampToValueAtTime(240, now + 0.09);
      volume.gain.setValueAtTime(0.0001, now);
      volume.gain.exponentialRampToValueAtTime(0.025, now + 0.008);
      volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      tone.connect(volume);
      volume.connect(audio.destination);
      tone.onended = () => { tone.disconnect(); volume.disconnect(); };
      tone.start(now);
      tone.stop(now + 0.13);
    }).catch(() => { /* Audio unavailable: selection still succeeds. */ });
  } catch { /* Unsupported or blocked audio must never interrupt curation. */ }
}
