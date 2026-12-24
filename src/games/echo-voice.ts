// The voice that says "Pass it!". It's the device's own voice if it has one, and a small recording if it doesn't.
import clipFile from './pass-it.mp3?url';
import { soundIsOn, speaker } from './shared';

let clip: Promise<AudioBuffer> | undefined;
let late = 0;
const talker = 'speechSynthesis' in window ? speechSynthesis : undefined;

/** An English voice that lives on this device. Some browsers also list voices that send the words over the internet, so skip those. */
function voice() {
  const all = talker?.getVoices().filter((v) => v.localService && /^en\b/i.test(v.lang)) ?? [];
  return all.find((v) => v.default) ?? all.find((v) => /^en.US/i.test(v.lang)) ?? all[0];
}

/** Get ready while the players are choosing. Voices and the recording both take a moment to load. */
export function warmUp() {
  voice();
  const audio = speaker();
  if (audio) clip ??= fetch(clipFile).then((r) => r.arrayBuffer()).then((data) => audio.decodeAudioData(data));
  clip?.catch(() => (clip = undefined));
}

async function recording() {
  const audio = speaker();
  const sound = await clip?.catch(() => undefined);
  if (!audio || !sound || !soundIsOn()) return;
  const from = audio.createBufferSource();
  from.buffer = sound;
  from.connect(audio.destination);
  from.start();
}

/** Say something out loud. `spare` plays the "Pass it!" recording if the device can't talk. */
export function speak(text: string, spare = false) {
  if (!soundIsOn()) return;
  const who = voice();
  if (!talker || !who) return void (spare && recording());
  hush();
  const words = new SpeechSynthesisUtterance(text);
  words.voice = who;
  words.lang = who.lang;
  words.pitch = 1.15;
  // If it hasn't started soon, it isn't going to.
  late = window.setTimeout(() => {
    talker.cancel();
    if (spare) void recording();
  }, 700);
  words.onstart = () => clearTimeout(late);
  talker.speak(words);
}
export function hush() {
  clearTimeout(late);
  if (talker?.speaking || talker?.pending) talker.cancel();
}
