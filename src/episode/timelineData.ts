import {
  resolveSubtitleAt,
  SubtitleCue,
  SubtitlePolicy,
  THIRTY_SECOND_CUTOFF_POLICY,
} from '../engine/subtitles';

export type { SubtitleCue, SubtitlePolicy };

export const EPISODE_DURATION = 484.58;
/** Original untouched Arabic master voiceover recording */
export const VOICEOVER_ORIGINAL_URL = '/assets/aistudio/___1___5d770d8c.mp3';
/** Non-destructive FFmpeg copy applying speaker profiles strictly on verified dialogue segments */
export const VOICEOVER_VOICED_URL = '/assets/aistudio/___1___5d770d8c_voiced.mp3';
export const VOICEOVER_URL = VOICEOVER_VOICED_URL;

/** Verified exact time-freeze onset from waveform pause analysis (19.97s-20.06s pause before «كل شيء يتجمد») */
export const VERIFIED_FREEZE_TIME = 20.0;
/** Default per-episode subtitle policy for «الرجعة الرابعة» acceptance test (configurable per episode) */
export const DEFAULT_EPISODE_SUBTITLE_POLICY: SubtitlePolicy = THIRTY_SECOND_CUTOFF_POLICY;

export type ShotSize =
  | 'Wide'
  | 'Medium'
  | 'Close-Up'
  | 'Macro'
  | 'Split'
  | 'OTS'
  | 'Schematic';

export type ActId = 'opening' | 'freeze' | 'loop1' | 'loop2' | 'vault' | 'loop3' | 'finale';

export interface ShotMeta {
  id: string;
  start: number;
  end: number;
  act: ActId;
  loopLabel: string;
  size: ShotSize;
  title: string;
  note: string;
}

export type SpeakerId = 'tariq' | 'olderTariq' | 'sara' | 'officer' | 'child';
export type DialogueChannel = 'direct' | 'phone' | 'intercom' | 'glass' | 'silent';

export interface DialogueCue {
  speaker: SpeakerId;
  start: number;
  end: number;
  channel?: DialogueChannel;
  silent?: boolean; // true for Older Self mouthing "اتبع الشنطة" silently through glass
  line?: string;
}

export interface SfxCue {
  id: string;
  at: number;
  clip: string; // filename in /assets/sfx/ or synth:*
  gain?: number; // relative multiplier (scaled by master SFX 14%)
  rate?: number;
}

export const ACTS: { id: ActId; label: string; arLabel: string; start: number; color: string }[] = [
  { id: 'opening', label: 'Opening', arLabel: 'الافتتاحية', start: 0, color: '#F59E0B' },
  { id: 'freeze', label: 'Freeze & Watch', arLabel: 'التجمّد والساعة', start: 18.5, color: '#E23B3B' },
  { id: 'loop1', label: 'Loop 1', arLabel: 'الرجعة الأولى', start: 37.2, color: '#D97706' },
  { id: 'loop2', label: 'Loop 2', arLabel: 'الرجعة الثانية', start: 130.5, color: '#3B82F6' },
  { id: 'vault', label: 'The Vault', arLabel: 'القبو والنسخة', start: 182.8, color: '#60A5FA' },
  { id: 'loop3', label: 'Loop 3 Climax', arLabel: 'الرجعة الأخيرة', start: 301.8, color: '#EF4444' },
  { id: 'finale', label: '4th Return', arLabel: 'الرجعة الرابعة', start: 433.0, color: '#F59E0B' },
];

export const SHOTS: ShotMeta[] = [
  // ACT 0: OPENING HOOK & DERAILMENT (00:00 - 00:18.5)
  { id: 'S01', start: 0.0, end: 2.6, act: 'opening', loopLabel: 'Original Timeline', size: 'Wide', title: 'Platform Wait (09:16)', note: 'Tariq checks phone on inhabited dusk platform; train headlights sweep from left tunnel.' },
  { id: 'S02', start: 2.6, end: 4.5, act: 'opening', loopLabel: 'Original Timeline', size: 'Medium', title: 'Face in Last Car (<3s)', note: 'Train glides left-to-right; unsettling scarred double stares from the last carriage window.' },
  { id: 'S03', start: 4.5, end: 8.8, act: 'opening', loopLabel: 'Original Timeline', size: 'Close-Up', title: '+15 Years & Bloodied Hand', note: 'Same face & eyes 15 years older with brow scar; bloody palm presses against glass.' },
  { id: 'S04', start: 8.8, end: 11.8, act: 'opening', loopLabel: 'Original Timeline', size: 'Close-Up', title: 'Warning Scream (Lip Sync)', note: 'Older Tariq pounds window and screams: لا ترجع بالزمن!' },
  { id: 'S05', start: 11.8, end: 15.8, act: 'opening', loopLabel: 'Original Timeline', size: 'Wide', title: 'Derailment & Wall Impact', note: 'Continuous train track path; sparks erupt, train jumps rail and slams concrete wall.' },
  { id: 'S06', start: 15.8, end: 18.5, act: 'opening', loopLabel: 'Original Timeline', size: 'Medium', title: 'Fireball Surge', note: 'Sara screams off-screen; orange fireball and shattered glass race toward Tariq.' },

  // ACT 1: EXACT FREEZE & BLACK WATCH REVEAL (00:18.5 - 00:37.2)
  { id: 'S07', start: 18.5, end: 26.2, act: 'freeze', loopLabel: 'Time Frozen (09:17)', size: 'Wide', title: 'Exact Freeze Frame (00:20)', note: 'Motion cuts dead at 00:20.0: train, shards, passengers & clock lock; only Tariq moves.' },
  { id: 'S08', start: 26.2, end: 35.0, act: 'freeze', loopLabel: 'Time Frozen (09:17)', size: 'Macro', title: 'Black Watch Reveal', note: 'Close-up on matte black wrist watch: ثلاث رجعات + pulsing red heartbeat button.' },
  { id: 'S09', start: 35.0, end: 37.2, act: 'freeze', loopLabel: 'Rewind #1', size: 'Close-Up', title: 'Red Button & Rewind', note: 'Thumb presses red button; world tears backward in reverse motion.' },

  // ACT 2: LOOP 1 — SAVING SARA AT PREVIOUS STATION (00:37.2 - 02:10.5)
  { id: 'S10', start: 37.2, end: 43.2, act: 'loop1', loopLabel: 'Loop 1 (09:09)', size: 'Wide', title: 'Reset Landmark: 09:09', note: 'Tariq snaps eyes open at arched entrance; station clock reads 09:09 (8 min to crash).' },
  { id: 'S11', start: 43.2, end: 50.5, act: 'loop1', loopLabel: 'Loop 1 (09:09)', size: 'Macro', title: 'Phone Buzz: Sara SMS', note: 'Identical message arrives from Sara: أنا بالقطار، باقي شوي وأوصل.' },
  { id: 'S12', start: 50.5, end: 55.0, act: 'loop1', loopLabel: 'Loop 1 (09:09)', size: 'Macro', title: 'Watch: 2 Returns Left', note: 'Wrist watch updates to باقي رجعتين.' },
  { id: 'S13', start: 55.0, end: 68.0, act: 'loop1', loopLabel: 'Loop 1 (09:10)', size: 'Split', title: 'Urgent Call to Sara', note: 'Split screen Tariq & Sara on train; lip-synced urgent plea to get off next station.' },
  { id: 'S14', start: 68.0, end: 74.0, act: 'loop1', loopLabel: 'Loop 1 (09:11)', size: 'Medium', title: 'Officer Rejects Warning', note: 'Tariq runs to Control Room door; station officer refuses to believe switch fault.' },
  { id: 'S15', start: 74.0, end: 82.0, act: 'loop1', loopLabel: 'Loop 1 (09:13)', size: 'Wide', title: 'False Relief: Sara Safe', note: 'Big monitor shows train stopping early; SMS arrives نزلت; Tariq smiles.' },
  { id: 'S16', start: 82.0, end: 90.8, act: 'loop1', loopLabel: 'Loop 1 (Fracture)', size: 'Medium', title: 'Watch Glitch & Sky Cracks', note: 'Watch digits scramble; blue fractures crack across station ceiling like glass.' },
  { id: 'S17', start: 90.8, end: 99.2, act: 'loop1', loopLabel: 'Loop 1 (Fracture)', size: 'Wide', title: 'Platform Vanishes & Rift', note: 'Officer shouts الأرض!; floor edge vanishes, blue rift drags distant train into tunnel.' },
  { id: 'S18', start: 99.2, end: 111.8, act: 'loop1', loopLabel: 'Loop 1 (Fracture)', size: 'Close-Up', title: 'Ad Screen: Rift Reaches Sara', note: 'Station screen shows Sara at Station 2 with blue rift tearing behind her.' },
  { id: 'S19', start: 111.8, end: 122.2, act: 'loop1', loopLabel: 'Loop 1 (Clue)', size: 'Close-Up', title: 'Older Self: Follow the Bag', note: 'Behind control room glass, Older Tariq silently mouths: اتبع الشنطة.' },
  { id: 'S20', start: 122.2, end: 130.5, act: 'loop1', loopLabel: 'Rewind #2', size: 'Medium', title: 'Grey Coat & Silver Case', note: 'Spots man in grey coat with glowing silver briefcase; hits red button for Loop 2.' },

  // ACT 3: LOOP 2 — FOLLOWING UNDERGROUND (02:10.5 - 03:02.8)
  { id: 'S21', start: 130.5, end: 137.8, act: 'loop2', loopLabel: 'Loop 2 (09:09)', size: 'Wide', title: 'Reset #2: 1 Return Left', note: 'Same 09:09 entrance landmark, watch reads باقي رجعة واحدة; Tariq immediately scans crowd.' },
  { id: 'S22', start: 137.8, end: 145.2, act: 'loop2', loopLabel: 'Loop 2 (Pursuit)', size: 'Medium', title: 'Shadowing to Door 6', note: 'Ignores officer and follows Grey Coat Man to steel Maintenance Door 6.' },
  { id: 'S23', start: 145.2, end: 151.2, act: 'loop2', loopLabel: 'Loop 2 (Pursuit)', size: 'Close-Up', title: 'Blue Glow & Countdown', note: 'Before Door 6 clicks shut, blue glow leaks from silver case with countdown beep.' },
  { id: 'S24', start: 151.2, end: 158.0, act: 'loop2', loopLabel: 'Loop 2 (Descent)', size: 'Wide', title: 'Underground Stairwell', note: 'Tariq descends claustrophobic concrete stairs as phantom train rumble grows louder.' },
  { id: 'S25', start: 158.0, end: 170.5, act: 'loop2', loopLabel: 'Loop 2 (Vault)', size: 'Wide', title: '10-Monitor Vault', note: 'Chamber of 10 monitors showing alternate station timelines: safe, fire, pounding door.' },
  { id: 'S26', start: 170.5, end: 175.5, act: 'loop2', loopLabel: 'Loop 2 (Vault)', size: 'Medium', title: 'Grey Coat Flees', note: 'Grey Coat Man drops the silver briefcase and bolts out the rear door.' },
  { id: 'S27', start: 175.5, end: 182.8, act: 'loop2', loopLabel: 'Loop 2 (Core)', size: 'Macro', title: 'Metallic Heart (+15 Years)', note: 'Briefcase opens on pulsing metallic heart glowing blue with future date +15 years.' },

  // ACT 4: MEETING OLDER SELF & THE TRUTH (03:02.8 - 05:01.8)
  { id: 'S28', start: 182.8, end: 188.5, act: 'vault', loopLabel: 'Vault Confrontation', size: 'Close-Up', title: 'Intercom Warning', note: 'Wall speaker crackles with Tariq’s own older voice warning not to touch the core.' },
  { id: 'S29', start: 188.5, end: 200.5, act: 'vault', loopLabel: 'Vault Confrontation', size: 'Medium', title: 'Older Self Behind Glass', note: 'Turns to see Older Tariq with matching brow scar behind thick glass; halts him with raised hand.' },
  { id: 'S30', start: 200.5, end: 215.0, act: 'vault', loopLabel: 'Vault Confrontation', size: 'OTS', title: 'Why Were You on the Train?', note: 'Shot/reverse-shot dialogue: Older Tariq tried to warn him; original timeline took Sara.' },
  { id: 'S31', start: 215.0, end: 227.0, act: 'vault', loopLabel: 'Timeline Truth', size: 'Schematic', title: '15 Years & Split Worlds', note: 'Visual diagram: every rewind spawns an abandoned world trapped behind rather than erasing it.' },
  { id: 'S32', start: 227.0, end: 241.8, act: 'vault', loopLabel: 'Timeline Truth', size: 'Wide', title: 'Three Tragic Worlds', note: 'Monitors isolate Worlds 1, 2 & 3 — Sara dying, rift chasing her, then reality erasing around them.' },
  { id: 'S33', start: 241.8, end: 247.8, act: 'vault', loopLabel: 'The Plan', size: 'Close-Up', title: 'One Way Out — Together', note: 'Tariq asks if any survival path exists; Older Self answers they must do it together.' },
  { id: 'S34', start: 247.8, end: 261.5, act: 'vault', loopLabel: 'The Plan', size: 'Schematic', title: 'Glass Blueprint Schematic', note: 'Plan etched on glass: stop train from Control Room + hold rift shut with Dead-Man’s Key.' },
  { id: 'S35', start: 261.5, end: 267.8, act: 'vault', loopLabel: 'The Sacrifice', size: 'Close-Up', title: 'No Return for Key Holder', note: 'Older Self reveals whoever holds the key on his side can never come back.' },
  { id: 'S36', start: 267.8, end: 277.5, act: 'vault', loopLabel: 'Vault Collapse', size: 'Wide', title: 'Power Cut & Access Card', note: 'Lights die, screens shatter, countdown plunges; Older Self slides Control Room card under glass.' },
  { id: 'S37', start: 277.5, end: 287.0, act: 'vault', loopLabel: 'Vault Collapse', size: 'Close-Up', title: 'Save Everyone — Never Let Go', note: 'Older Self urges: save everyone on the train and never release the emergency lever.' },
  { id: 'S38', start: 287.0, end: 295.0, act: 'vault', loopLabel: 'Vault Collapse', size: 'Close-Up', title: 'Farewell Smile', note: 'Bittersweet smile: I wasted 15 years for one day — don’t waste what you have left.' },
  { id: 'S39', start: 295.0, end: 301.8, act: 'vault', loopLabel: 'Final Rewind', size: 'Macro', title: 'Final Return & Blue Wave', note: 'Older Self grips key; watch flashes رجعة أخيرة; blue wave engulfs him on rewind.' },

  // ACT 5: LOOP 3 CLIMAX — CONTROL ROOM & GHOST TRAIN (05:01.8 - 07:13.0)
  { id: 'S40', start: 301.8, end: 315.5, act: 'loop3', loopLabel: 'Loop 3 (09:09)', size: 'Split', title: 'Reset #3: Sprint & Warning', note: '09:09 entrance again; zero hesitation — sprints while telling Sara to stay away from doors/windows.' },
  { id: 'S41', start: 315.5, end: 323.2, act: 'loop3', loopLabel: 'Loop 3 (Control)', size: 'Wide', title: 'Card Swipe Into Control Room', note: 'Swipes access card, door slides open; huge wall radar shows train hurtling toward switch.' },
  { id: 'S42', start: 323.2, end: 336.8, act: 'loop3', loopLabel: 'Loop 3 (Control)', size: 'Medium', title: 'Auto Offline → Smash Glass Box', note: 'Console flashes التحكم الآلي مفصول; Tariq smashes glass and hauls red emergency lever.' },
  { id: 'S43', start: 336.8, end: 354.0, act: 'loop3', loopLabel: 'Loop 3 (Control)', size: 'Medium', title: 'Officer Enters & Radios Driver', note: 'Officer bursts in, sees radar truth, orders emergency brakes via radio; <1 minute left.' },
  { id: 'S44', start: 354.0, end: 369.5, act: 'loop3', loopLabel: 'Loop 3 (Rift)', size: 'Wide', title: 'Rift Inside Control Room!', note: 'Blue rift rips open in room; Tariq catches sliding Officer with one hand, holds lever with other.' },
  { id: 'S45', start: 369.5, end: 374.2, act: 'loop3', loopLabel: 'Loop 3 (Rift)', size: 'Close-Up', title: 'Older Self: Seconds Left!', note: 'Intercom shout from Older Self straining on the far side: لا تترك الذراع!' },
  { id: 'S46', start: 374.2, end: 386.2, act: 'loop3', loopLabel: 'Loop 3 (Ghost Train)', size: 'Wide', title: 'Spectral Reverse Train', note: 'Translucent ghost train glides backwards out of rift; dead Tariq & weeping Sara in last car.' },
  { id: 'S47', start: 386.2, end: 394.2, act: 'loop3', loopLabel: 'Loop 3 (Rift)', size: 'Split', title: 'Sara on Speaker: Hold Your Seat!', note: 'Real Sara calls as train shudders; Tariq screams for her to hold onto the seat.' },
  { id: 'S48', start: 394.2, end: 401.5, act: 'loop3', loopLabel: 'Loop 3 (Climax)', size: 'Close-Up', title: 'Bleeding Hands & Joint Pull', note: 'Lever bucks violently, bloodying Tariq’s knuckles; Officer climbs up to pull with him.' },
  { id: 'S49', start: 401.5, end: 413.0, act: 'loop3', loopLabel: 'Loop 3 (Resolution)', size: 'Split', title: 'Forgive Me — Iron Key Locks', note: 'Fading voice from Older Self: سامحني...; Tariq replies: أنت اللي قاعد تنهيه; iron key locks!' },
  { id: 'S50', start: 413.0, end: 424.5, act: 'loop3', loopLabel: 'Timeline Stabilized', size: 'Wide', title: 'Rift Seals & Train Halts!', note: 'Ghost train & blue rift vanish; calm air returns; radar shows train stopped meters before switch!' },
  { id: 'S51', start: 424.5, end: 433.0, act: 'loop3', loopLabel: 'Timeline Stabilized', size: 'Macro', title: 'Watch: Timelines Closed', note: 'Survivors cheer over radio; watch displays تم إغلاق المسارات and powers dark.' },

  // ACT 6: REUNION & THE FOURTH RETURN TWIST (07:13.0 - 08:04.6)
  { id: 'S52', start: 433.0, end: 448.0, act: 'finale', loopLabel: 'Aftermath', size: 'Wide', title: 'Tunnel Rescue & Reunion', note: 'Rescue crews open emergency passage; Tariq runs to Sara and embraces her through tears.' },
  { id: 'S53', start: 448.0, end: 454.2, act: 'finale', loopLabel: 'Aftermath', size: 'Medium', title: 'Unspoken Weight', note: 'Walking out calmly with Sara; Tariq glances back toward the silent Control Room glass.' },
  { id: 'S54', start: 454.2, end: 462.8, act: 'finale', loopLabel: 'The Twist', size: 'Close-Up', title: 'Station Clock Ticks Backwards', note: 'Child asks mother why the clock runs backwards; red second hand jerks backward twice!' },
  { id: 'S55', start: 462.8, end: 470.2, act: 'finale', loopLabel: 'The Twist', size: 'Macro', title: 'Unknown Number SMS', note: 'Phone lights up alone: مبروك أنقذت سارة... مين عطاك أول ساعة؟' },
  { id: 'S56', start: 470.2, end: 478.0, act: 'finale', loopLabel: 'The Twist', size: 'Macro', title: 'Watch Reignites: 4th Return', note: 'Dead black watch wakes up glowing: الرجعة الرابعة.' },
  { id: 'S57', start: 478.0, end: 484.6, act: 'finale', loopLabel: 'الرجعة الرابعة', size: 'Wide', title: 'Child With Second Watch', note: 'At far end of platform, child holds a second black watch, smiles calmly, and presses red button.' },
];

/**
 * WAVEFORM-VERIFIED STRICT LIP-SYNC & CHARACTER VOICE MAP:
 * - Every interval below is aligned to measured speech pauses in `___1___5d770d8c.mp3`.
 * - Outside these intervals, narration is strictly off-screen: narrator audio stays 100% untouched
 *   and all character mouths remain static (`mouthOpen = 0`).
 * - `silent: true` marks visual lip-reading (Older Self mouthing «اتبع الشنطة» through glass)
 *   so lip animation runs while narrator audio remains untouched.
 */
export const DIALOGUE_CUES: DialogueCue[] = [
  { speaker: 'olderTariq', start: 10.89, end: 11.79, channel: 'glass', line: 'لا ترجع بالزمن!' },
  { speaker: 'sara', start: 57.6, end: 60.22, channel: 'phone', line: 'وش فيك؟ أقول لك باقي شوي' },
  { speaker: 'tariq', start: 60.53, end: 63.66, channel: 'direct', line: 'انزلي بالمحطة الجاية، الحين، ولا تسأليني ليش' },
  { speaker: 'sara', start: 66.84, end: 67.95, channel: 'phone', line: 'طيب، بنزل' },
  { speaker: 'officer', start: 91.72, end: 92.37, channel: 'direct', line: 'الأرض!' },
  { speaker: 'olderTariq', start: 118.2, end: 121.8, channel: 'silent', silent: true, line: 'اتبع الشنطة' },
  { speaker: 'olderTariq', start: 184.5, end: 186.58, channel: 'intercom', line: 'لا تلمس الجهاز، كل مرة يشتغل يفتح مسار جديد' },
  { speaker: 'olderTariq', start: 195.22, end: 197.29, channel: 'glass', line: 'أنا أنت، بس بعد خمسطعش عام' },
  { speaker: 'tariq', start: 200.81, end: 203.4, channel: 'direct', line: 'إذا أنت أنا، ليش كنت بالقطار؟' },
  { speaker: 'olderTariq', start: 203.4, end: 207.51, channel: 'glass', line: 'لأني حاولت أحذرك. كل مرة أرجع فيها أشوفك تموت بطريقة مختلفة' },
  { speaker: 'tariq', start: 207.51, end: 209.57, channel: 'direct', line: 'أبي أنقذ سارة، وبس' },
  { speaker: 'olderTariq', start: 210.24, end: 226.89, channel: 'glass', line: 'وأنا هذا اللي كنت أبيه... كل رجعة تسويها ما تمسح اللي قبلها' },
  { speaker: 'tariq', start: 242.64, end: 244.18, channel: 'direct', line: 'يعني ما فيه طريق تنجو فيه؟' },
  { speaker: 'olderTariq', start: 244.7, end: 247.34, channel: 'glass', line: 'فيه طريق واحد. بس لازم نسويه سوا' },
  { speaker: 'tariq', start: 261.73, end: 262.88, channel: 'direct', line: 'طيب، خلصنا' },
  { speaker: 'olderTariq', start: 264.75, end: 267.34, channel: 'glass', line: 'اللي يمسك المفتاح من جهتي، ما يقدر يرجع' },
  { speaker: 'olderTariq', start: 277.79, end: 286.91, channel: 'glass', line: 'هذي تفتح غرفة التحكم... لا تتركه مهما صار' },
  { speaker: 'olderTariq', start: 289.88, end: 294.59, channel: 'glass', line: 'أنا ضيعت خمسطعش عام من عمري... لا تضيع اللي باقي لك' },
  { speaker: 'tariq', start: 306.58, end: 311.83, channel: 'direct', line: 'لا تنزلين قبل ما القطار يوقف بالكامل...' },
  { speaker: 'sara', start: 312.4, end: 313.39, channel: 'phone', line: 'ليش؟' },
  { speaker: 'tariq', start: 313.39, end: 315.14, channel: 'direct', line: 'بس ثقي فيني، أنا جايك' },
  { speaker: 'officer', start: 339.13, end: 340.64, channel: 'direct', line: 'وش تسوي هنا؟' },
  { speaker: 'tariq', start: 340.64, end: 344.94, channel: 'direct', line: 'التحويلة خربانة! ناد السايق...' },
  { speaker: 'olderTariq', start: 372.16, end: 374.41, channel: 'intercom', line: 'لا تترك الذراع! أنا باقي لي ثواني!' },
  { speaker: 'sara', start: 389.97, end: 391.79, channel: 'phone', line: 'أنا هنا! القطار يهتز! وش أسوي؟' },
  { speaker: 'tariq', start: 392.37, end: 394.32, channel: 'direct', line: 'امسكي الكرسي، لا تتحركين!' },
  { speaker: 'olderTariq', start: 405.23, end: 407.83, channel: 'intercom', line: 'سامحني، أنا اللي بدأت كل هذا' },
  { speaker: 'tariq', start: 407.83, end: 408.97, channel: 'direct', line: 'أنت اللي قاعد تنهيه' },
  { speaker: 'sara', start: 441.86, end: 444.23, channel: 'direct', line: 'وش فيك؟ كأنك ما شفتني من زمان' },
  { speaker: 'tariq', start: 446.45, end: 447.88, channel: 'direct', line: 'أكثر مما تتخيلين' },
  { speaker: 'child', start: 456.57, end: 459.8, channel: 'direct', line: 'يمه، ليش ساعة المحطة تمشي بالعكس؟' },
];

export const getActiveSpeakerAt = (t: number): DialogueCue | null =>
  DIALOGUE_CUES.find((c) => t >= c.start && t <= c.end) ?? null;

export const isSpeakerTalking = (speaker: SpeakerId, t: number): boolean =>
  DIALOGUE_CUES.some((c) => c.speaker === speaker && t >= c.start && t <= c.end);

export const getShotAt = (t: number): ShotMeta => {
  for (let i = 0; i < SHOTS.length; i++) {
    if (t < SHOTS[i].end) return SHOTS[i];
  }
  return SHOTS[SHOTS.length - 1];
};

/** Timed Arabic RTL subtitles aligned directly to the recording timestamps. */
export const SUBTITLES: SubtitleCue[] = [
  { start: 0.0, end: 4.5, text: 'تخيل تنتظر أختك سارة في محطة قطار، وفجأة تشوف نفسك داخل آخر عربة...' },
  { start: 4.5, end: 8.8, text: 'نفس الوجه ونفس العيون، بس أكبر منك بخمسطعش عام، ويده كلها دم.' },
  { start: 8.8, end: 11.8, text: 'يضرب زجاج القطار ويصرخ: «لا ترجع بالزمن!»' },
  { start: 11.8, end: 15.8, text: 'بعدها بثانية، القطار ينحرف عن السكة، ويضرب الجدار قدامك.' },
  { start: 15.8, end: 18.8, text: 'تسمع صرخة سارة، وتشوف النار تجي باتجاهك...' },
  { start: 18.8, end: 22.0, text: 'لكن قبل ما تلمسك النار... كل شيء يتجمد.' },
  { start: 22.0, end: 26.2, text: 'قطع الزجاج توقف بالهوا، والناس تثبت في أماكنها، وحتى صوت الانفجار يختفي.' },
  { start: 26.2, end: 30.5, text: 'تطالع يدك وتلقى ساعة سودا، أول مرة تشوفها بحياتك.' },
  { start: 30.5, end: 35.0, text: 'على شاشتها مكتوب: «ثلاث رجعات»، وتحت الكلام زر أحمر ينبض كأنه قلب.' },
  { start: 35.0, end: 37.4, text: 'تضغطه... وينقلب كل شيء حولك للخلف.' },
  { start: 37.4, end: 43.2, text: 'تفتح عيونك عند مدخل المحطة. الساعة على الجدار ٩:٠٩... باقي ثمان دقايق على الحادث.' },
  { start: 43.2, end: 50.2, text: 'جوالك يهتز. رسالة من سارة: «أنا بالقطار، باقي شوي وأوصل» — نفس الرسالة قبل الانفجار.' },
  { start: 50.2, end: 55.0, text: 'تحاول تستوعب، لكن ساعتك السودا تغيرت. مكتوب عليها: «باقي رجعتين».' },
  { start: 55.0, end: 60.4, text: 'أول شيء تسويه إنك تتصل على سارة. ترد وهي تضحك: «وش فيك؟ أقول لك باقي شوي».' },
  { start: 60.4, end: 64.0, text: 'تقاطعها: «انزلي بالمحطة الجاية، الحين، ولا تسأليني ليش!»' },
  { start: 64.0, end: 68.0, text: 'تسمع الخوف في صوتك وتسكت، بعد لحظة تقول: «طيب، بنزل».' },
  { start: 68.0, end: 74.0, text: 'تركض لغرفة المراقبة وتبلغ الموظف إن فيه عطل بالتحويلة. ما يصدقك ويطلب تبعد عن الباب.' },
  { start: 74.0, end: 82.0, text: 'قطار سارة يدخل المحطة اللي قبل محطتك، وتوصل رسالة منها: «نزلت». تبتسم وتحس إنك غيّرت كل شيء.' },
  { start: 82.0, end: 90.8, text: 'بس فجأة، الأرقام على ساعتك تتقلب وحدها... خطوط زرقا تبدأ تتشقق فوق الرصيف مثل زجاج ينكسر بالهوا.' },
  { start: 90.8, end: 99.2, text: 'الموظف يصرخ: «الأرض!» طرف الرصيف يختفي تحت رجوله، والشق يتمدد ويسحب قطار كامل داخل النفق.' },
  { start: 99.2, end: 105.5, text: 'وعلى شاشة الإعلانات تطلع صورة سارة في المحطة الثانية، وخلفها نفس الضوء الأزرق يفتح!' },
  { start: 105.5, end: 111.8, text: 'تدق عليها، لكن ما يجيك غير صوت صراخ. أنقذتها من الحادث، بس الكارثة لحقتها في مكان ثاني.' },
  { start: 111.8, end: 122.0, text: 'قبل يبتلعك الضوء، تشوف خلف زجاج غرفة التحكم وجهك الكبير يحرك شفايفه: «اتبع الشنطة».' },
  { start: 122.0, end: 130.5, text: 'شخص بمعطف رمادي يركض حامل شنطة فضية تلمع من أطرافها. تحفظ شكله وتضغط الزر الأحمر مرة ثانية.' },
  { start: 130.5, end: 137.8, text: 'ترجع لـ ٩:٠٩. نفس الرسالة توصل، وهالمرة ساعتك تقول: «باقي رجعة واحدة». ما عندك مجال لغلط ثاني.' },
  { start: 137.8, end: 145.2, text: 'تتجاهل الموظفين وتمشي ورا الرجل صاحب الشنطة. يدخل من باب صيانة مكتوب فوقه رقم ٦.' },
  { start: 145.2, end: 151.2, text: 'قبل ما يقفل الباب، تشوف ضوء أزرق يطلع من داخل شنطته، وتسمع صوت جهاز يعد تنازلي.' },
  { start: 151.2, end: 158.0, text: 'تدفع الباب وراه وتنزل درج ضيق تحت المحطة. كل درج تنزله، صوت القطار يصير أقرب.' },
  { start: 158.0, end: 170.5, text: 'توصل غرفة فيها عشر شاشات تعرض نفس المحطة بأحداث مختلفة: سارة سالمة، القطار يحترق، وأنت تضرب الباب.' },
  { start: 170.5, end: 175.5, text: 'الرجل الرمادي يلتفت لك، يرمي الشنطة على الأرض ويهرب من باب ثاني.' },
  { start: 175.5, end: 182.8, text: 'تفتحها وتلقى جهاز يشبه قلب من معدن ينبض بضوء أزرق، وفوقه تاريخ من المستقبل بعد خمسطعش عام.' },
  { start: 182.8, end: 188.5, text: 'فجأة يشتغل مكبر صوت قديم ويطلع منه صوتك: «لا تلمس الجهاز. كل مرة يشتغل، يفتح مسار جديد».' },
  { start: 188.5, end: 200.5, text: 'وراء زجاج سميك رجل أكبر منك بنفس الجرح فوق حاجبك: «أنا أنت، بس بعد خمسطعش عام».' },
  { start: 200.5, end: 207.5, text: '«إذا أنت أنا، ليش كنت بالقطار؟» — «لأني حاولت أحذرك... كل مرة أرجع أشوفك تموت بطريقة مختلفة».' },
  { start: 207.5, end: 215.2, text: '«أبي أنقذ سارة وبس» — «وأنا هذا اللي كنت أبيه. في الزمن الأصلي تعطلت التحويلة وماتت سارة».' },
  { start: 215.2, end: 227.0, text: '«قضيت خمسطعش عام أبني هالجهاز. كل رجعة تسويها ما تمسح اللي قبلها، تترك عالم كامل وراك فيه ناس عالقين».' },
  { start: 227.0, end: 241.8, text: 'العالم الأول: سارة ماتت بالقطار. الثاني: الشق لحقها. والثالث: تضحكون سوا، ثم يختفي كل شيء حولكم.' },
  { start: 241.8, end: 247.8, text: '«يعني ما فيه طريق تنجو فيه؟» — «فيه طريق واحد... بس لازم نسويه سوا».' },
  { start: 247.8, end: 261.5, text: 'لازم توقف القطار من غرفة التحكم قبل النفق المسكر، وبنفس اللحظة أحد يقفل الشق الأزرق بالمفتاح من الجهة الثانية.' },
  { start: 261.5, end: 267.8, text: '«طيب، خلصنا» — «اللي يمسك المفتاح من جهتي... ما يقدر يرجع».' },
  { start: 267.8, end: 277.5, text: 'اللمبات تطفي، الشاشات تتكسر، والعداد ينزل بسرعة. النسخة الكبيرة ترمي لك بطاقة دخول غرفة التحكم.' },
  { start: 277.5, end: 287.0, text: '«لا تحاول تنقذ سارة لحالها، أنقذ كل اللي معها. وإذا سحبت ذراع الطوارئ، لا تتركه مهما صار».' },
  { start: 287.0, end: 295.0, text: 'يبتسم ويقول: «أنا ضيعت خمسطعش عام عشان أرجع يوم واحد. لا تضيع اللي باقي لك».' },
  { start: 295.0, end: 301.8, text: 'يمسك المفتاح، وساعتك تعلن: «رجعة أخيرة». تضغط الزر وتشوف صورته تختفي خلف موجة زرقا.' },
  { start: 301.8, end: 315.5, text: '٩:٠٩. ما تضيع ثانية. تتصل بسارة: «لا تنزلين قبل ما يوقف القطار بالكامل... بس ثقي فيني، أنا جايك».' },
  { start: 315.5, end: 323.2, text: 'تركض لغرفة التحكم، تمرر البطاقة والباب ينفتح فوراً. قدامك القطار يتقدم باتجاه التحويلة.' },
  { start: 323.2, end: 336.8, text: '«التحكم الآلي مفصول». تكسر صندوق الزجاج وتسحب ذراع الطوارئ بكل قوتك. الحديد يصرخ والإشارة لا زالت حمرا.' },
  { start: 336.8, end: 354.0, text: 'يدخل الموظف، يرى الشاشة ويصدقك فوراً، يعطي أمر فرامل الطوارئ باللاسلكي... باقي أقل من دقيقة!' },
  { start: 354.0, end: 369.5, text: 'ينفتح شق أزرق داخل الغرفة! تمسك يد الموظف قبل يطيح وبيدك الثانية تتشبث بالذراع. «الجانب الثاني مفتوح».' },
  { start: 369.5, end: 374.2, text: 'صوت نفسك الكبير من السماعة يصرخ: «لا تترك الذراع! أنا باقي لي ثواني!»' },
  { start: 374.2, end: 386.2, text: 'من وسط الشق يطلع قطار شفاف يمشي بالعكس... وفي آخر عربة نسخة منك ميتة وبجنبها سارة تبكي.' },
  { start: 386.2, end: 394.2, text: 'صوت سارة الحقيقية من جوالك: «القطار يهتز! وش أسوي؟» — تصرخ: «امسكي الكرسي، لا تتحركين!»' },
  { start: 394.2, end: 401.5, text: 'الذراع يرجع بالقوة ويدك تنزف، الموظف يقوم يساعدك وتتمسك بالذراع بيدينك الثنتين.' },
  { start: 401.5, end: 413.0, text: '«سامحني، أنا اللي بدأت كل هذا» — «أنت اللي قاعد تنهيه». يضحك ضحكة قصيرة... وينقفل مفتاح الحديد.' },
  { start: 413.0, end: 424.5, text: 'في لحظة واحدة يختفي القطار الشفاف ويتسكر الشق... وقطار سارة واقف قبل التحويلة بثواني!' },
  { start: 424.5, end: 433.0, text: 'لا انفجار ولا نفق ينهار. بس أصوات الناجين، وعلى ساعتك يظهر: «تم إغلاق المسارات».' },
  { start: 433.0, end: 448.0, text: 'تفتح فرق الإنقاذ ممر الطوارئ. تشوف سارة وتحضنها: «وش فيك؟ كأنك ما شفتني من زمان» — «أكثر مما تتخيلين».' },
  { start: 448.0, end: 454.2, text: 'ما تقدر تقول لها إنك شفت موتها، وإن نسخة منك قضت عمرها كله تحاول ترجعها لك.' },
  { start: 454.2, end: 462.8, text: 'قبل تطلعون، طفل يقول لأمه: «يمه، ليش ساعة المحطة تمشي بالعكس؟» عقرب الثواني يرجع خطوة... ثم ثانية.' },
  { start: 462.8, end: 470.2, text: 'جوالك يشتغل لحاله برسالة من رقم مجهول: «مبروك. أنقذت سارة. بس نسيت تسأل نفسك: مين عطاك أول ساعة؟»' },
  { start: 470.2, end: 478.0, text: 'تنزل عينك لساعتك السودا... شاشتها تضيء من جديد وتظهر كلمتين: «الرجعة الرابعة».' },
  { start: 478.0, end: 484.6, text: 'وفي آخر الرصيف، طفل ماسك ساعة سودا ثانية، يرفع راسه ويبتسم لك... ويضغط زرها الأحمر.' },
];

export const getSubtitleAt = (
  t: number,
  policy: SubtitlePolicy = DEFAULT_EPISODE_SUBTITLE_POLICY,
  enabled = true,
): SubtitleCue | null => resolveSubtitleAt(SUBTITLES, t, policy, enabled);

/**
 * Synced SFX Cues using real AmberFrame library clips (/assets/sfx/*.mp3)
 * and procedural train/heart/rift accents. Master SFX defaults to 14%.
 */
export const SFX_CUES: SfxCue[] = [
  { id: 'open_train_whoosh', at: 2.4, clip: 'fall_whoosh-07978690.mp3', gain: 0.75, rate: 0.78 },
  { id: 'glass_pound_1', at: 8.9, clip: 'big_step-3a4b1795.mp3', gain: 0.9, rate: 0.95 },
  { id: 'glass_pound_2', at: 9.6, clip: 'crack-3cbd3c57.mp3', gain: 0.7, rate: 1.05 },
  { id: 'derail_boom', at: 12.6, clip: 'title_boom-91f4f23e.mp3', gain: 1.0, rate: 0.85 },
  { id: 'derail_shatter', at: 14.3, clip: 'shatter-cde6184c.mp3', gain: 0.95 },
  { id: 'fire_whoosh', at: 17.0, clip: 'drone_hit-75f05067.mp3', gain: 0.85 },
  // 00:20.0 EXACT FREEZE -> abrupt power-down cut into dead silence!
  { id: 'freeze_cut', at: 19.95, clip: 'power_down-46ef6bed.mp3', gain: 0.85, rate: 1.35 },
  // Watch heartbeat & button press
  { id: 'watch_appear', at: 27.2, clip: 'counter_tick-37ca9370.mp3', gain: 0.65 },
  { id: 'watch_press_1', at: 35.0, clip: 'copy_click-6f20900a.mp3', gain: 1.0 },
  { id: 'rewind_1', at: 35.2, clip: 'rewind-d66d6ba6.mp3', gain: 1.0 },
  // Loop 1
  { id: 'reset_1_gasp', at: 37.3, clip: 'gasp-372b408b.mp3', gain: 0.7 },
  { id: 'phone_sms_1', at: 43.4, clip: 'ding-a322cf81.mp3', gain: 0.85 },
  { id: 'run_steps_1', at: 68.2, clip: 'step-60144e17.mp3', gain: 0.75 },
  { id: 'run_steps_2', at: 69.0, clip: 'step-60144e17.mp3', gain: 0.75 },
  { id: 'sara_safe_ding', at: 78.5, clip: 'ding-a322cf81.mp3', gain: 0.8 },
  { id: 'watch_glitch', at: 83.0, clip: 'glitch-4bc7163d.mp3', gain: 0.9 },
  { id: 'ceiling_crack', at: 85.8, clip: 'crack-3cbd3c57.mp3', gain: 0.95 },
  { id: 'air_shatter', at: 88.2, clip: 'shatter-cde6184c.mp3', gain: 0.9 },
  { id: 'rift_roar_1', at: 93.2, clip: 'drone_hit-75f05067.mp3', gain: 0.95 },
  { id: 'watch_press_2', at: 128.4, clip: 'copy_click-6f20900a.mp3', gain: 1.0 },
  { id: 'rewind_2', at: 128.6, clip: 'rewind-d66d6ba6.mp3', gain: 1.0 },
  // Loop 2
  { id: 'phone_sms_2', at: 132.4, clip: 'ding-a322cf81.mp3', gain: 0.8 },
  { id: 'door6_beep', at: 148.5, clip: 'counter_tick-37ca9370.mp3', gain: 0.8 },
  { id: 'stair_step_1', at: 152.0, clip: 'big_step-3a4b1795.mp3', gain: 0.75 },
  { id: 'stair_step_2', at: 153.6, clip: 'big_step-3a4b1795.mp3', gain: 0.75 },
  { id: 'case_drop', at: 173.0, clip: 'land-c5089052.mp3', gain: 0.9 },
  { id: 'heart_hum', at: 177.2, clip: 'power_hum-ae629acb.mp3', gain: 0.8 },
  // Vault
  { id: 'intercom_click', at: 183.2, clip: 'buzzer-0dc58156.mp3', gain: 0.7, rate: 1.2 },
  { id: 'screen_off', at: 227.4, clip: 'switch_off-9588c15a.mp3', gain: 0.9 },
  { id: 'vault_lights_out', at: 268.2, clip: 'power_down-46ef6bed.mp3', gain: 0.95 },
  { id: 'vault_screens_shatter', at: 270.4, clip: 'shatter-cde6184c.mp3', gain: 0.95 },
  { id: 'card_slide', at: 274.5, clip: 'paper_land-e0d75d32.mp3', gain: 0.85 },
  { id: 'watch_press_3', at: 299.0, clip: 'copy_click-6f20900a.mp3', gain: 1.0 },
  { id: 'rewind_3', at: 299.2, clip: 'rewind-d66d6ba6.mp3', gain: 1.0 },
  // Loop 3 Climax
  { id: 'sprint_step_1', at: 316.0, clip: 'step-60144e17.mp3', gain: 0.85 },
  { id: 'card_unlock', at: 317.4, clip: 'ding-a322cf81.mp3', gain: 0.95, rate: 1.2 },
  { id: 'auto_fail_buzz', at: 326.0, clip: 'buzzer-0dc58156.mp3', gain: 0.9 },
  { id: 'glass_box_smash', at: 331.4, clip: 'shatter-cde6184c.mp3', gain: 1.0 },
  { id: 'lever_clank', at: 332.6, clip: 'clink-169430e3.mp3', gain: 0.95, rate: 0.75 },
  { id: 'radio_beep', at: 347.2, clip: 'copy_click-6f20900a.mp3', gain: 0.85 },
  { id: 'room_rift_open', at: 354.6, clip: 'drone_hit-75f05067.mp3', gain: 1.0 },
  { id: 'room_rift_hum', at: 360.0, clip: 'power_hum-ae629acb.mp3', gain: 0.85 },
  { id: 'ghost_train_whoosh', at: 375.0, clip: 'fall_whoosh-07978690.mp3', gain: 0.9, rate: 0.65 },
  { id: 'iron_key_lock', at: 411.5, clip: 'clink-169430e3.mp3', gain: 1.0, rate: 0.72 },
  { id: 'rift_seal_boom', at: 413.1, clip: 'power_down-46ef6bed.mp3', gain: 0.9 },
  { id: 'watch_closed_ding', at: 431.0, clip: 'switch_off-9588c15a.mp3', gain: 0.8 },
  // Finale Twist
  { id: 'clock_back_1', at: 460.2, clip: 'clock_back-d5e3cec1.mp3', gain: 0.95 },
  { id: 'unknown_sms', at: 463.4, clip: 'glitch-4bc7163d.mp3', gain: 0.85 },
  { id: 'watch_4th_ignite', at: 474.2, clip: 'drone_hit-75f05067.mp3', gain: 0.9 },
  { id: 'final_red_press', at: 483.4, clip: 'title_boom-91f4f23e.mp3', gain: 1.0 },
];

export const VERIFICATION_BOOKMARKS = [
  { label: '01. Opening Hook', time: 0.0 },
  { label: '02. Window Reveal (<3s)', time: 2.6 },
  { label: '03. Exact Freeze (00:20)', time: 19.6 },
  { label: '04. 30s Subtitle Cutoff', time: 29.2 },
  { label: '05. Loop 1 (09:09)', time: 37.2 },
  { label: '06. Briefcase 02:05.4', time: 125.4 },
  { label: '07. Briefcase 02:12.6', time: 132.6 },
  { label: '08. Briefcase Drop S26', time: 171.8 },
  { label: '09. Older Self Glass', time: 195.2 },
  { label: '10. Loop 3 Climax', time: 301.8 },
  { label: '11. Ghost Train Rift', time: 374.2 },
  { label: '12. 4th Return Twist', time: 456.6 },
];
