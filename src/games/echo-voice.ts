// The voices in Echo Lights: a recording of real people shouting "Pass it!", and the device's own voice for everything else.
import clipFile from './pass-it.mp3?url';
import { soundIsOn, speaker } from './shared';

let clip: Promise<AudioBuffer> | undefined;
let playing: AudioBufferSourceNode | undefined;
let turn = 0; // goes up each time something is said or stopped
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

/** Everyone shouts "Pass it!" */
export async function shoutPassIt() {
  hush();
  if (!soundIsOn()) return;
  warmUp();
  const mine = turn;
  const audio = speaker();
  const sound = await clip?.catch(() => undefined);
  if (mine !== turn || !soundIsOn()) return; // they've moved on while it loaded
  if (!audio || !sound) return speak('Pass it!');
  playing = audio.createBufferSource();
  playing.buffer = sound;
  playing.connect(audio.destination);
  playing.start();
}

/** Say something in the device's own voice, if it has one. */
export function speak(text: string) {
  const who = voice();
  if (!soundIsOn() || !talker || !who) return;
  hush();
  const words = new SpeechSynthesisUtterance(text);
  words.voice = who;
  words.lang = who.lang;
  words.pitch = 1.15;
  talker.speak(words);
}
export function hush() {
  turn++;
  playing?.stop();
  playing = undefined;
  if (talker?.speaking || talker?.pending) talker.cancel();
}
