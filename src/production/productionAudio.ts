import type { EpisodeAudioConfig, CalmSceneMood } from '../audio/soundEngine';
import type { SfxCue } from '../episode/timelineData';
import { beatAt } from './ProductionStage';
import type { EpisodePlan } from './schema';

export function productionAudioConfig(plan: EpisodePlan): EpisodeAudioConfig {
  const sfxCues: SfxCue[] = [];
  plan.beats.forEach((beat, index) => {
    const { action, start, end } = beat;
    const span = end - start;
    const add = (clip: string, fraction: number, gain: number, rate = 1) =>
      sfxCues.push({ id: `xero-${index}-${sfxCues.length}`, at: start + span * fraction, clip, gain, rate });
    if (action === 'walk' || action === 'enter' || action === 'run' || action === 'stop') {
      const frequency = action === 'run' ? .27 : .48;
      const limit = action === 'stop' ? .61 : .91;
      for (let elapsed = .13; elapsed < limit * span; elapsed += frequency) {
        add('step-60144e17.mp3', elapsed / span, .3, action === 'run' ? 1.08 : .94);
      }
    }
    if (action === 'phone') add('buzzer-0dc58156.mp3', .09, .2);
    if (action === 'knock') {
      add('clink-169430e3.mp3', .22, .31, .8);
      add('clink-169430e3.mp3', .65, .28, .8);
    }
    if (action === 'open') add('clink-169430e3.mp3', .23, .32);
    if (action === 'write' || action === 'read') add('paper_land-e0d75d32.mp3', .22, .32);
    if (action === 'fall') add('land-c5089052.mp3', .73, .48);
    if (action === 'rescue' || action === 'rest') add('shades-cdedb72d.mp3', .66, .2);
  });
  const moodResolver = (time: number): CalmSceneMood => {
    const mood = plan.beats[beatAt(plan, time)].mood;
    const sad = mood === 'sad';
    const tense = mood === 'tense';
    return {
      label: mood, genre: tense ? 'restrained-suspense' : sad ? 'emotional-warm' : 'noir-stillness',
      droneHz: tense ? 49 : 55, padRootHz: sad ? 110 : 130.81, padFifthHz: sad ? 164.81 : 196,
      padAirHz: 261.63, padGain: tense ? .07 : .09, droneGain: tense ? .09 : .04, stringGain: sad ? .11 : .035,
      filterHz: tense ? 320 : 430, pianoNotesHz: tense ? [] : sad ? [220, 261.63, 329.63] : [261.63, 329.63, 392],
      pianoSpacingSec: sad ? 5 : 6.4, pianoGain: .12, ambienceGain: .075,
    };
  };
  return { id: 'xero-generated', mode: 'noir-procedural', sfxCues, moodResolver };
}
