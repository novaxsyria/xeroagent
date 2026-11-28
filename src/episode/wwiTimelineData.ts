import {
  FULL_SUBTITLE_POLICY,
  resolveSubtitleAt,
  SubtitleCue,
  SubtitlePolicy,
} from '../engine/subtitles';
import type { SfxCue, ShotSize } from './timelineData';

/** Exact probed duration of public/assets/aistudio/world_war_1_56cc229f.mp3 */
export const WWI_DURATION = 424.132;
export const WWI_VOICEOVER_URL = '/assets/aistudio/world_war_1_56cc229f.mp3';
/** Full-story subtitles enabled by default for the 07:04 WWI episode (configurable per episode) */
export const WWI_DEFAULT_SUBTITLE_POLICY: SubtitlePolicy = FULL_SUBTITLE_POLICY;

export type WwiActId =
  | 'returnOpen'
  | 'beirut1914'
  | 'sinaiEurope'
  | 'famine'
  | 'gaza1917'
  | 'hospitalTurn'
  | 'returnLetter'
  | 'newWorld1939';

export interface WwiShotMeta {
  id: string;
  start: number;
  end: number;
  act: WwiActId;
  loopLabel: string;
  size: ShotSize;
  title: string;
  note: string;
}

export type WwiSpeakerId = 'mother' | 'yusuf' | 'maryam' | 'newWorker';

export interface WwiDialogueCue {
  speaker: WwiSpeakerId;
  start: number;
  end: number;
  line: string;
}

export const WWI_ACTS: {
  id: WwiActId;
  label: string;
  arLabel: string;
  start: number;
  color: string;
}[] = [
  { id: 'returnOpen', label: 'The Loaf', arLabel: 'العودة والرغيف', start: 0, color: '#D99B52' },
  { id: 'beirut1914', label: 'Beirut 1914', arLabel: 'بيروت وأوروبا 1914', start: 25.2, color: '#C87E3B' },
  { id: 'sinaiEurope', label: 'Fronts & Maps', arLabel: 'سالم وسيناء والجبهات', start: 95.2, color: '#8C7A5B' },
  { id: 'famine', label: 'Beirut Famine', arLabel: 'رسائل بيروت والمجاعة', start: 184.5, color: '#9E6240' },
  { id: 'gaza1917', label: 'Gaza 1917', arLabel: 'غزة وفقد سالم', start: 221.5, color: '#A34A3A' },
  { id: 'hospitalTurn', label: 'Recovery & 1918', arLabel: 'التعافي والهدنتان', start: 248.0, color: '#6F7D8C' },
  { id: 'returnLetter', label: 'Maryam’s Letter', arLabel: 'الرسالة وقسم الرغيف', start: 327.5, color: '#C9964B' },
  { id: 'newWorld1939', label: 'New Maps & 1939', arLabel: 'العالم الجديد و1939', start: 354.5, color: '#586A7D' },
];

/**
 * 33 contiguous shots (0.00s -> 424.132s) derived directly from the
 * measured timestamps & speech pauses of `world_war_1_56cc229f.mp3`.
 */
export const WWI_SHOTS: WwiShotMeta[] = [
  // ACT 1: OPENING HOME RETURN (00:00.0 - 00:25.2)
  { id: 'W01', start: 0.0, end: 4.8, act: 'returnOpen', loopLabel: 'بيروت — العودة', size: 'OTS', title: 'Entering With One Bread Loaf', note: 'OTS Yusuf entering Beirut home holding a warm crusty loaf, imagining sharing it with Maryam.' },
  { id: 'W02', start: 4.8, end: 9.2, act: 'returnOpen', loopLabel: 'بيروت — العودة', size: 'Medium', title: 'Mother Sees the Full Loaf', note: 'Mother looks at the bread: «ليه جبت واحد كامل؟ إحنا اثنين» — quiet interior daylight, no music.' },
  { id: 'W03', start: 9.2, end: 13.0, act: 'returnOpen', loopLabel: 'بيروت — العودة', size: 'Wide', title: 'Empty Chair by the Window', note: 'Fixed home layout: Maryam’s wooden chair by the arched window stands empty. «وين مريم؟»' },
  { id: 'W04', start: 13.0, end: 19.6, act: 'returnOpen', loopLabel: 'بيروت — العودة', size: 'Close-Up', title: 'Table Drawer & Year-Old Letter', note: 'Mother pulls open the wooden drawer and lifts a folded envelope bearing Yusuf’s name, dated a year earlier.' },
  { id: 'W05', start: 19.6, end: 25.2, act: 'returnOpen', loopLabel: 'انتقال إلى 1914', size: 'Macro', title: 'Letter to Lead Type Match Cut', note: 'Weight of one envelope transitions directly to Yusuf’s fingers picking up a lead letterpress slug.' },

  // ACT 2: BEIRUT & EUROPE 1914 (00:25.2 - 01:35.2)
  { id: 'W06', start: 25.2, end: 34.4, act: 'beirut1914', loopLabel: 'بيروت، 1914', size: 'Medium', title: 'Beirut Printshop & Historical Card', note: 'Warm 1914 printshop with «دراما تاريخية | الشخصيات خيالية» badge; Yusuf sets and corrects lead type.' },
  { id: 'W07', start: 34.4, end: 48.8, act: 'beirut1914', loopLabel: 'صيف 1914', size: 'Wide', title: 'Sarajevo Headline & The Baker', note: 'Printed Sarajevo assassination page in hand; through the window, the Beirut baker opens his warm oven.' },
  { id: 'W08', start: 48.8, end: 57.0, act: 'beirut1914', loopLabel: 'أوروبا، 1914', size: 'Schematic', title: 'Competing Empires Map (1914)', note: 'Archival 1914 European map showing rival empires bracing for mobilization.' },
  { id: 'W09', start: 57.0, end: 72.5, act: 'beirut1914', loopLabel: 'أغسطس 1914', size: 'Schematic', title: 'Domino Chain of Declarations', note: 'Animated sequence in spoken order: Austria-Hungary→Serbia→Russia→Germany→France→Belgium→Britain.' },
  { id: 'W10', start: 72.5, end: 81.6, act: 'beirut1914', loopLabel: 'أكتوبر 1914', size: 'Schematic', title: 'Black Sea & Ottoman Entry', note: 'Black Sea naval map showing Ottoman raid on Russian ports as mobilization reaches Beirut.' },
  { id: 'W11', start: 81.6, end: 95.2, act: 'beirut1914', loopLabel: 'التجنيد — بيروت', size: 'Medium', title: 'Maryam’s Notebook Page', note: 'Yusuf in Ottoman uniform; Maryam tears page 1 of her notebook: «إذا وصلت، اكتب لي وش أكلت».' },

  // ACT 3: SALEM, SINAI, WESTERN FRONT & GLOBAL WAR (01:35.2 - 03:04.5)
  { id: 'W12', start: 95.2, end: 112.2, act: 'sinaiEurope', loopLabel: 'الطريق إلى الجبهة', size: 'Medium', title: 'Salem Mends Yusuf’s Pocket', note: 'Salem adjusts his cuff thread, stitches a cloth patch onto Yusuf’s pocket; Yusuf tucks Maryam’s letters inside.' },
  { id: 'W13', start: 112.2, end: 122.2, act: 'sinaiEurope', loopLabel: 'جبهة سيناء وفلسطين', size: 'Wide', title: 'Map Line vs Desert Water', note: 'Pencil line drawn effortlessly on a map cuts to dusty Sinai march where every canteen of water matters.' },
  { id: 'W14', start: 122.2, end: 135.0, act: 'sinaiEurope', loopLabel: 'سيناء وفلسطين', size: 'Split', title: 'Sinai Railway, Water Pipe & Rations', note: 'British Sinai railway & water pipeline advance vs delayed Ottoman supply cart and sparse dinner ration.' },
  { id: 'W15', start: 135.0, end: 158.0, act: 'sinaiEurope', loopLabel: 'الجبهة الغربية — أوروبا', size: 'Schematic', title: 'Western Front Mud Trenches', note: 'Newspaper bridge into European mud trenches, artillery fire, ammunition factories & 4-year stalemate.' },
  { id: 'W16', start: 158.0, end: 184.5, act: 'sinaiEurope', loopLabel: 'حرب عالمية', size: 'Schematic', title: 'Global Map & Waiting for Mail', note: 'Expanding world map (Africa, Middle East, India, Australia, seas) returning to Yusuf writing home by lantern.' },

  // ACT 4: BEIRUT LETTERS & FAMINE (03:04.5 - 03:41.5)
  { id: 'W17', start: 184.5, end: 197.2, act: 'famine', loopLabel: 'بيروت — رسائل مريم', size: 'Wide', title: 'Closed Bakery & Shrinking Flour', note: 'Each letter alters the same Beirut street & home: shuttered bakery door, smaller flour sack, missing brass lamp.' },
  { id: 'W18', start: 197.2, end: 214.0, act: 'famine', loopLabel: 'المجاعة 1915–1917', size: 'Split', title: 'Blockade, Requisition & 1915 Locusts', note: 'Allied naval blockade, Ottoman grain seizure, rising prices, and the 1915 locust swarm over coastal crops.' },
  { id: 'W19', start: 214.0, end: 221.5, act: 'famine', loopLabel: 'الجبهة — خبز الجيب', size: 'Close-Up', title: 'Hiding Leftover Bread in Pocket', note: 'Reading Maryam’s flour line, Yusuf cannot eat his crust and tucks it into his Salem-patched pocket.' },

  // ACT 5: GAZA, AUTUMN 1917 & LOSS OF SALEM (03:41.5 - 04:08.0)
  { id: 'W20', start: 221.5, end: 231.0, act: 'gaza1917', loopLabel: 'غزة، خريف 1917', size: 'Wide', title: 'Gaza Line Breaks (Non-Graphic)', note: 'Location card «غزة، خريف 1917». Dusty concussion from ground level; Yusuf falls, injured leg fails to hold.' },
  { id: 'W21', start: 231.0, end: 239.5, act: 'gaza1917', loopLabel: 'غزة، خريف 1917', size: 'Close-Up', title: 'Reaching for Salem’s Sleeve Thread', note: 'Ground-level POV: Yusuf reaches across dust toward Salem’s stitched cuff thread, unable to lift him.' },
  { id: 'W22', start: 239.5, end: 248.0, act: 'gaza1917', loopLabel: 'غزة — الإخلاء', size: 'Medium', title: 'Stretcher Evacuation & Silence', note: 'Stretcher hands lift Yusuf in complete musical silence; Salem stays behind, his brother’s name slipping away.' },

  // ACT 6: HOSPITAL, SHELL SHOCK & 1917–1918 TURNING POINT (04:08.0 - 05:27.5)
  { id: 'W23', start: 248.0, end: 268.0, act: 'hospitalTurn', loopLabel: 'مستشفى الميدان', size: 'Medium', title: 'Dropped Plate & Shell Shock', note: 'Calm ward broken by a dropped tin plate; Yusuf ducks & shields his head; dignified Shell Shock note.' },
  { id: 'W24', start: 268.0, end: 283.0, act: 'hospitalTurn', loopLabel: 'طب الحرب والتعافي', size: 'Split', title: 'X-Ray, Blood Preservation & Crutch', note: 'Clean medical diagrams of WWI X-rays & blood transfusion beside Yusuf learning to bear weight on a crutch.' },
  { id: 'W25', start: 283.0, end: 310.8, act: 'hospitalTurn', loopLabel: '1917–1918', size: 'Schematic', title: 'US Entry & Russian Exit', note: 'Press notebook & map: April 1917 US entry (U-boats + Mexico telegram) & Russia’s Tsar fall / separate peace.' },
  { id: 'W26', start: 310.8, end: 327.5, act: 'hospitalTurn', loopLabel: 'الهدنتان — 1918', size: 'Split', title: 'Mudros (Oct 30) & Nov 11 Armistice', note: 'Date cards «مودروس، 30 أكتوبر 1918» and «11 نوفمبر 1918» contrasted with imagined cheering doors.' },

  // ACT 7: HOMECOMING & READING MARYAM'S LETTER (05:27.5 - 05:54.5)
  { id: 'W27', start: 327.5, end: 339.2, act: 'returnLetter', loopLabel: 'بيروت — البيت', size: 'Medium', title: 'Opening Axis: The Drawer Opens', note: 'Exact match to opening camera axis: drawer pulls open, Mother places Maryam’s unfinished letter in silence.' },
  { id: 'W28', start: 339.2, end: 349.0, act: 'returnLetter', loopLabel: 'رسالة مريم الأخيرة', size: 'Macro', title: '«اليوم الخبّاز فتح» — Unfinished Stroke', note: 'Intimate macro on Maryam’s final line and the tiny half-started letter where her pen stopped.' },
  { id: 'W29', start: 349.0, end: 354.5, act: 'returnLetter', loopLabel: 'بيروت — البيت', size: 'Wide', title: 'Breaking the Bread Together', note: 'Mother and Yusuf break the loaf at the table beside Maryam’s empty window chair; gentle felt piano enters.' },

  // ACT 8: NEW WORLD & SEPTEMBER 1939 FINALE (05:54.5 - 07:04.132)
  { id: 'W30', start: 354.5, end: 383.0, act: 'newWorld1939', loopLabel: '1918–1923', size: 'Schematic', title: 'Four Fallen Empires & Greater Lebanon 1920', note: 'Press sets new state names: 4 empires end; Czechoslovakia & Poland; Greater Lebanon 1920; French & British Mandates.' },
  { id: 'W31', start: 383.0, end: 405.0, act: 'newWorld1939', loopLabel: '1919–1938', size: 'Schematic', title: 'Versailles, League & Rise to New War', note: 'Versailles restrictions, League of Nations, Depression headlines, and Nazi exploitation opening the road to a new war.' },
  { id: 'W32', start: 405.0, end: 415.0, act: 'newWorld1939', loopLabel: 'بيروت، سبتمبر 1939', size: 'Wide', title: '1939 Printshop: Poland Invaded', note: 'Same Beirut printshop 25 years later; aged Yusuf reads news of Germany invading Poland & Britain/France declaring war.' },
  { id: 'W33', start: 415.0, end: WWI_DURATION, act: 'newWorld1939', loopLabel: 'بيروت، سبتمبر 1939', size: 'Medium', title: '«اكتب لها وش أكلت اليوم»', note: 'New young apprentice asks what to write to his sister; aged Yusuf answers softly as Maryam’s theme lingers.' },
];

export const getWwiShotAt = (t: number): WwiShotMeta => {
  const clamped = Math.max(0, Math.min(WWI_DURATION - 0.001, t));
  for (let i = 0; i < WWI_SHOTS.length; i++) {
    if (clamped >= WWI_SHOTS[i].start && clamped < WWI_SHOTS[i].end) {
      return WWI_SHOTS[i];
    }
  }
  return WWI_SHOTS[WWI_SHOTS.length - 1];
};

/**
 * Strictly gated dialogue lip-sync intervals (verbatim quoted lines only).
 * Narrator segments remain strictly off-screen with zero artificial mouth motion!
 */
export const WWI_DIALOGUE_CUES: WwiDialogueCue[] = [
  { speaker: 'mother', start: 6.7, end: 8.95, line: 'ليه جبت واحد كامل؟ إحنا اثنين.' },
  { speaker: 'yusuf', start: 11.75, end: 12.85, line: 'وين مريم؟' },
  { speaker: 'maryam', start: 86.7, end: 88.95, line: 'إذا وصلت، اكتب لي وش أكلت.' },
  { speaker: 'newWorker', start: 421.1, end: 422.15, line: 'وش أكتب لها؟' },
  { speaker: 'yusuf', start: 422.45, end: 424.0, line: 'اكتب لها وش أكلت اليوم.' },
];

export const isWwiSpeakerTalking = (speaker: WwiSpeakerId, t: number): boolean =>
  WWI_DIALOGUE_CUES.some((c) => c.speaker === speaker && t >= c.start && t <= c.end);

/**
 * Full Arabic subtitle cues synchronized to the exact timestamps of `world_war_1_56cc229f.mp3`.
 * Uses clean standard Arabic spelling while preserving the narrator's natural dialect.
 */
export const WWI_SUBTITLES: SubtitleCue[] = [
  { start: 0.0, end: 4.7, text: 'رجعت من الحرب ومعي رغيف خبز، طول الطريق وأنا أتخيل كيف بقسمه مع أختي.' },
  { start: 4.8, end: 9.0, text: 'يوم دخلت البيت، أمي شافت الرغيف وقالت: ليه جبت واحد كامل؟ إحنا اثنين.' },
  { start: 9.1, end: 13.0, text: 'طالعت الكرسي اللي عند الشباك.. كان فاضي. سألتها: وين مريم؟' },
  { start: 13.1, end: 19.5, text: 'أمي مدّت يدها لدرج الطاولة، وطلّعت رسالة عليها اسمي.. بتاريخ قبل رجعتي بأكثر من عام.' },
  { start: 19.6, end: 25.1, text: 'عشان تفهم ليه رسالة وحدة كانت أثقل علي من كل اللي شلته في الحرب، خلّني أرجعك لأول خبر طبعته عنها.' },
  { start: 25.2, end: 30.3, text: 'عام 1914، كنت أشتغل في مطبعة صغيرة في بيروت. اسمي يوسف.' },
  { start: 30.4, end: 34.4, text: 'كنت أصف حروف الرصاص بيدي، وإذا أخطيت بحرف أسحبه وأرجّعه مكانه.' },
  { start: 34.5, end: 40.3, text: 'ذاك الصيف، طبعت خبر اغتيال ولي عهد النمسا والمجر فرانز فرديناند وزوجته في سراييفو.' },
  { start: 40.4, end: 48.7, text: 'من شباك المطبعة كنت أشوف الخبّاز يفتح دكّانه.. ما تخيلت إن الخبر اللي في يدي بيغيّر حتى ريحة الخبز في شارعنا.' },
  { start: 48.8, end: 56.9, text: 'الاغتيال أشعل أزمة بين حكومتين في أوروبا.. إمبراطوريات تتنافس على النفوذ وحكومات تخشى أن يسبقها خصومها.' },
  { start: 57.0, end: 64.5, text: 'النمسا والمجر أعلنت الحرب على صربيا بدعم ألمانيا، وروسيا حشدت، وألمانيا أعلنت الحرب على روسيا وفرنسا.' },
  { start: 64.6, end: 72.4, text: 'ويوم دخل الجيش الألماني بلجيكا المحايدة، دخلت بريطانيا الحرب.. وصار كل قرار يضغط على حكومة ثانية تاخذ قرار أكبر.' },
  { start: 72.5, end: 79.9, text: 'في أواخر أكتوبر دخلت الدولة العثمانية الحرب إلى جانب ألمانيا وحلفائها، بعد ما هاجمت سفنها موانئ روسية في البحر الأسود.' },
  { start: 80.0, end: 84.5, text: 'الحشد عندنا كان بادي من الصيف، ويوم جاء دوري عرفت إني بروح مع الجيش.' },
  { start: 84.6, end: 95.1, text: 'مريم قطعت أول ورقة من دفتر مدرستها وكتبت: «إذا وصلت، اكتب لي وش أكلت».. كانت تدور على سؤال أقدر أجاوب عليه.' },
  { start: 95.2, end: 102.6, text: 'في الطريق تعرفت على سالم.. يعدّل خيط في كمّه طول الوقت، قال إنه خيّاط وإذا رجع بيفتح دكّان له ولأخوه.' },
  { start: 102.7, end: 112.1, text: 'أول ليلة برد علينا، رقّع جيبي من غير ما أطلب.. ومن بعدها صرت أخبّي رسائل مريم فيه وأقرأها لين أحفظ شكل الخط.' },
  { start: 112.2, end: 122.1, text: 'على جبهة سيناء وفلسطين تعلمت قد إيش الجيوش تعتمد على أشياء عادية.. على الخريطة ترسم خط بثانية، وعلى الأرض حتى الماء لازم أحد يوصّله لك.' },
  { start: 122.2, end: 129.6, text: 'الجيش البريطاني مدّ سكة حديد وأنابيب ماء عبر سيناء ليحمل مدافعه ومؤنه وماء يكفي الجنود والحيوانات.' },
  { start: 129.7, end: 134.9, text: 'وفي الجيش العثماني، كنت أعرف إن الطريق متعطل من حظّنا في العشاء قبل ما يوصل أي خبر.' },
  { start: 135.0, end: 143.2, text: 'وعلى الجبهة الغربية في أوروبا، المدفعية والرشاشات خلّت الأرض المكشوفة خطيرة جدًا، فحفروا خنادق وبقوا فيها.' },
  { start: 143.3, end: 158.0, text: 'اللي تحتها يعيش بين رطوبة وبرد وانتظار.. مصانع تنتج ذخيرة ضخمة ويموت ناس كثير عشان يتحرك خط صغير على الخريطة أربعة أعوام.' },
  { start: 158.1, end: 170.3, text: 'وإذا طالعنا الخريطة على وسعها، وصل القتال لأفريقيا والشرق الأوسط والبحار، وجنود من الهند وأفريقيا وأستراليا لجبهات بعيدة.' },
  { start: 170.4, end: 184.4, text: 'إمبراطوريات أوروبا كانت تعتمد على رجال وموارد من أنحاء العالم.. وأنا اللي كنت أطبع أخبار الناس صرت أنتظر أحد يكتب لأهلي عني.' },
  { start: 184.5, end: 192.8, text: 'أما في بيروت، فأول شيء تغيّر في رسائل مريم كان الأكل.. صارت تقول: «الخبّاز ما فتح اليوم».' },
  { start: 192.9, end: 197.1, text: 'وفي رسالة بعدها قالت إن أمي باعت غرضًا من البيت عشان تجيب طحين.' },
  { start: 197.2, end: 207.8, text: 'الحصار البحري ضيّق دخول المؤن، والسلطات أخذت مؤنًا للجيش، والتجار رفعوا الأسعار، والجراد عام 1915 ضرب المحاصيل.' },
  { start: 207.9, end: 214.0, text: 'يوم تجتمع هالأشياء، ممكن يكون فيه قمح في منطقة، وبيتكم على الساحل ما يقدر يشتري منه شيء.' },
  { start: 214.1, end: 221.4, text: 'وقتها كنت أقرأ سطر أختي عن الطحين وأدس باقي خبزي في جيبي.. أعرف ما أقدر أوصّله لها، ومع هذا صعب علي آكله.' },
  { start: 221.5, end: 230.9, text: 'عام 1917، في خريف غزة يوم انكسر الخط العثماني، انضرب مكان قريب منا.. طحت، ورجلي ما شالتني.' },
  { start: 231.0, end: 239.4, text: 'ناديت سالم.. كان قريب لدرجة إني أشوف الخيط اللي في كمّه، أقدر أمد يدي له بس ما أقدر أقوم وأشيله.' },
  { start: 239.5, end: 247.9, text: 'نقلوني معهم.. سالم مات هناك، واسم أخوه اللي كان يقوله كل ما تكلم عن الدكّان نسيته في اللحظة اللي احتجت أتذكره فيها.' },
  { start: 248.0, end: 258.5, text: 'بعد الإصابة، أول مرة طاح صحن جنب سريري انحنيت وغطيت راسي.. واستحيت وقلت إني أدور على شيء تحت السرير.' },
  { start: 258.6, end: 267.9, text: 'وصف الأطباء وقتها بعض الأعراض باسم صدمة القصف.. واليوم نعرف إن آثار الصدمة تبقى حتى بعد الخروج من الخطر.' },
  { start: 268.0, end: 282.9, text: 'وفي مستشفيات الحرب، ساعدت الأشعة السينية في تحديد الشظايا، وتطورت طرق نقل الدم وحفظه لمن يخرجون ليتعلموا كيف يعيشون يومهم.' },
  { start: 283.0, end: 296.5, text: 'وأنا أتعلم أحط وزني على رجلي، دخلت أمريكا الحرب في أبريل 1917 بعد حرب الغواصات وبرقية المكسيك.' },
  { start: 296.6, end: 310.7, text: 'وفي روسيا سقط القيصر ووصل البلاشفة ووقّعوا صلحًا منفصلًا، فطلعت روسيا ووصلت قوات أمريكية أكثر لأوروبا.' },
  { start: 310.8, end: 321.5, text: 'في 30 أكتوبر 1918 وقّعت الدولة العثمانية هدنة مودروس، وفي 11 نوفمبر وقّعت ألمانيا هدنة الجبهة الغربية.' },
  { start: 321.6, end: 327.4, text: 'كنت أتخيل إن خبر الهدنة له صوت.. ناس تصفق وأبواب تنفتح وبيوت ترجع مثل أول.' },
  { start: 327.5, end: 332.5, text: 'لكن الصوت اللي أذكره من يوم رجعت.. هو الدرج وهو ينفتح.' },
  { start: 332.6, end: 339.1, text: 'أمي حطّت رسالة مريم قدامي.. كتبتها وهي مريضة بعد شهور من قلة الأكل، وماتت قبل ما تخلصها.' },
  { start: 339.2, end: 348.9, text: 'في السطر الأخير كانت كاتبة: «اليوم الخبّاز فتح».. وبعدها بدأ حرف صغير ووقف القلم.' },
  { start: 349.0, end: 354.4, text: 'سألت أمي إذا تبي تاكل.. قسمنا الرغيف، وأنا طول هالوقت أحسب إني بجيب للبيت خبر حلو.' },
  { start: 354.5, end: 368.8, text: 'رجعت للمطبعة أصف حروف دول جديدة.. انتهى حكم أربع إمبراطوريات: الروسية والألمانية والنمسا والمجر والعثمانية.' },
  { start: 368.9, end: 382.9, text: 'وفي بيروت عام 1920 أُعلنت دولة لبنان الكبير، وصار لبنان وسوريا تحت الانتداب الفرنسي، وفلسطين والعراق تحت الانتداب البريطاني.' },
  { start: 383.0, end: 392.4, text: 'وفرضت معاهدة فرساي على ألمانيا خسارة أراضٍ وتعويضات، وقامت عصبة الأمم على أمل حل الخلافات قبل القتال.' },
  { start: 392.5, end: 404.9, text: 'ثم استغل النازيون الغضب مع الكساد والبطالة والصراع السياسي.. واجتماعها فتح طريقًا لحرب جديدة.' },
  { start: 405.0, end: 414.9, text: 'في سبتمبر 1939 رجع لي خبر من أوروبا وأنا في المطبعة: ألمانيا غزت بولندا، وبريطانيا وفرنسا أعلنتا الحرب.' },
  { start: 415.0, end: 421.0, text: 'كان فيه عامل جديد واقف جنبي، أخذ ورقة وقال إنه بيرسل خبر لأخته قبل يطلع من الدوام.' },
  { start: 421.1, end: 424.13, text: 'سألني: وش أكتب لها؟ قلت له: «اكتب لها وش أكلت اليوم».' },
];

export const getWwiSubtitleAt = (
  t: number,
  policy: SubtitlePolicy = WWI_DEFAULT_SUBTITLE_POLICY,
): SubtitleCue | null => resolveSubtitleAt(WWI_SUBTITLES, t, policy);

/**
 * Calibrated low-level SFX cues (scaled by the 14% master SFX slider)
 * mapped strictly to visual actions & speech events from `world_war_1_56cc229f.mp3`.
 */
export const WWI_SFX_CUES: SfxCue[] = [
  { id: 'wwi-step-enter', at: 0.45, clip: 'step-60144e17.mp3', gain: 0.42, rate: 0.92 },
  { id: 'wwi-bread-crust', at: 1.9, clip: 'cookie_crunch-265c6a17.mp3', gain: 0.22, rate: 0.78 },
  { id: 'wwi-drawer-open-1', at: 13.6, clip: 'shades-cdedb72d.mp3', gain: 0.45, rate: 0.72 },
  { id: 'wwi-letter-paper-1', at: 15.2, clip: 'paper_land-e0d75d32.mp3', gain: 0.48, rate: 0.96 },
  { id: 'wwi-lead-type-1', at: 24.4, clip: 'copy_click-6f20900a.mp3', gain: 0.45, rate: 0.88 },
  { id: 'wwi-lead-type-2', at: 30.8, clip: 'counter_tick-37ca9370.mp3', gain: 0.36, rate: 0.92 },
  { id: 'wwi-lead-type-3', at: 32.9, clip: 'copy_click-6f20900a.mp3', gain: 0.38, rate: 0.96 },
  { id: 'wwi-sarajevo-print', at: 35.1, clip: 'paper_land-e0d75d32.mp3', gain: 0.5, rate: 0.9 },
  { id: 'wwi-map-step-1', at: 57.2, clip: 'select_draw-234903d8.mp3', gain: 0.35, rate: 0.88 },
  { id: 'wwi-map-step-2', at: 62.1, clip: 'select_draw-234903d8.mp3', gain: 0.35, rate: 0.94 },
  { id: 'wwi-map-step-3', at: 65.4, clip: 'select_draw-234903d8.mp3', gain: 0.35, rate: 1.0 },
  { id: 'wwi-black-sea', at: 73.2, clip: 'drone_hit-75f05067.mp3', gain: 0.32, rate: 0.78 },
  { id: 'wwi-maryam-tear', at: 84.8, clip: 'paper_land-e0d75d32.mp3', gain: 0.52, rate: 1.1 },
  { id: 'wwi-salem-stitch', at: 104.2, clip: 'select_draw-234903d8.mp3', gain: 0.3, rate: 1.18 },
  { id: 'wwi-letter-pocket', at: 107.6, clip: 'paper_land-e0d75d32.mp3', gain: 0.36, rate: 0.94 },
  { id: 'wwi-map-line', at: 117.2, clip: 'select_draw-234903d8.mp3', gain: 0.4, rate: 0.85 },
  { id: 'wwi-sinai-wind', at: 120.0, clip: 'roof_wind-cedc7edc.mp3', gain: 0.32, rate: 0.85 },
  { id: 'wwi-sinai-rail', at: 123.5, clip: 'big_step-3a4b1795.mp3', gain: 0.28, rate: 0.76 },
  { id: 'wwi-trench-wind', at: 141.4, clip: 'roof_wind-cedc7edc.mp3', gain: 0.34, rate: 0.75 },
  { id: 'wwi-letter-famine-1', at: 189.2, clip: 'paper_land-e0d75d32.mp3', gain: 0.46, rate: 0.92 },
  { id: 'wwi-bakery-shut', at: 191.5, clip: 'land-c5089052.mp3', gain: 0.36, rate: 0.72 },
  { id: 'wwi-letter-famine-2', at: 193.5, clip: 'paper_land-e0d75d32.mp3', gain: 0.42, rate: 0.95 },
  { id: 'wwi-bread-tuck', at: 216.2, clip: 'paper_land-e0d75d32.mp3', gain: 0.34, rate: 0.85 },
  { id: 'wwi-gaza-impact', at: 227.6, clip: 'drone_hit-75f05067.mp3', gain: 0.52, rate: 0.68 },
  { id: 'wwi-gaza-fall', at: 228.9, clip: 'land-c5089052.mp3', gain: 0.45, rate: 0.8 },
  { id: 'wwi-gaza-wind-reach', at: 231.6, clip: 'roof_wind-cedc7edc.mp3', gain: 0.24, rate: 0.78 },
  { id: 'wwi-stretcher-arrive-1', at: 239.85, clip: 'step-60144e17.mp3', gain: 0.34, rate: 0.88 },
  { id: 'wwi-stretcher-arrive-2', at: 240.45, clip: 'step-60144e17.mp3', gain: 0.32, rate: 0.84 },
  { id: 'wwi-stretcher-down', at: 241.1, clip: 'land-c5089052.mp3', gain: 0.3, rate: 0.72 },
  { id: 'wwi-stretcher-cloth', at: 242.55, clip: 'shades-cdedb72d.mp3', gain: 0.26, rate: 0.78 },
  { id: 'wwi-salem-silence-wind', at: 243.9, clip: 'roof_wind-cedc7edc.mp3', gain: 0.28, rate: 0.74 },
  { id: 'wwi-evac-step-1', at: 244.65, clip: 'step-60144e17.mp3', gain: 0.34, rate: 0.82 },
  { id: 'wwi-evac-step-2', at: 245.4, clip: 'step-60144e17.mp3', gain: 0.32, rate: 0.79 },
  { id: 'wwi-evac-step-3', at: 246.15, clip: 'step-60144e17.mp3', gain: 0.3, rate: 0.81 },
  { id: 'wwi-evac-step-4', at: 246.9, clip: 'step-60144e17.mp3', gain: 0.28, rate: 0.78 },
  { id: 'wwi-evac-step-5', at: 247.65, clip: 'step-60144e17.mp3', gain: 0.3, rate: 0.82 },
  { id: 'wwi-evac-step-hospital', at: 248.35, clip: 'step-60144e17.mp3', gain: 0.32, rate: 0.84 },
  { id: 'wwi-bed-sit', at: 249.55, clip: 'land-c5089052.mp3', gain: 0.24, rate: 0.62 },
  { id: 'wwi-bed-cloth', at: 250.55, clip: 'shades-cdedb72d.mp3', gain: 0.22, rate: 0.82 },
  { id: 'wwi-plate-drop', at: 252.2, clip: 'clink-169430e3.mp3', gain: 0.78, rate: 1.06 },
  { id: 'wwi-crutch-step', at: 280.2, clip: 'step-60144e17.mp3', gain: 0.36, rate: 0.78 },
  { id: 'wwi-news-flip-1917', at: 289.2, clip: 'paper_land-e0d75d32.mp3', gain: 0.42, rate: 0.95 },
  { id: 'wwi-armistice-stamp-1', at: 311.5, clip: 'copy_click-6f20900a.mp3', gain: 0.4, rate: 0.84 },
  { id: 'wwi-armistice-stamp-2', at: 317.2, clip: 'copy_click-6f20900a.mp3', gain: 0.4, rate: 0.9 },
  { id: 'wwi-drawer-open-2', at: 329.8, clip: 'shades-cdedb72d.mp3', gain: 0.56, rate: 0.7 },
  { id: 'wwi-maryam-last-paper', at: 332.8, clip: 'paper_land-e0d75d32.mp3', gain: 0.48, rate: 0.9 },
  { id: 'wwi-bread-break', at: 350.6, clip: 'cookie_crunch-265c6a17.mp3', gain: 0.32, rate: 0.72 },
  { id: 'wwi-press-1920', at: 356.2, clip: 'copy_click-6f20900a.mp3', gain: 0.42, rate: 0.9 },
  { id: 'wwi-news-1929', at: 394.0, clip: 'paper_land-e0d75d32.mp3', gain: 0.42, rate: 0.98 },
  { id: 'wwi-press-1939', at: 406.0, clip: 'copy_click-6f20900a.mp3', gain: 0.45, rate: 0.88 },
  { id: 'wwi-worker-paper', at: 416.8, clip: 'paper_land-e0d75d32.mp3', gain: 0.48, rate: 1.0 },
];

export const WWI_BOOKMARKS: { label: string; time: number }[] = [
  { label: '1. الرغيف والكرسي الفاضي', time: 0.2 },
  { label: '2. بيروت والمطبعة 1914', time: 25.5 },
  { label: '3. خريطة أوروبا وسراييفو', time: 57.2 },
  { label: '4. دفتر مريم والتجنيد', time: 82.0 },
  { label: '5. سالم ورقعة الجيب', time: 96.0 },
  { label: '6. سيناء والخنادق والعالم', time: 122.5 },
  { label: '7. رسائل المجاعة والجراد', time: 185.0 },
  { label: '8. غزة 1917 وفقد سالم', time: 222.0 },
  { label: '9. صحن المستشفى والأشعة', time: 250.5 },
  { label: '10. مودروس و11 نوفمبر 1918', time: 311.0 },
  { label: '11. «اليوم الخبّاز فتح»', time: 339.5 },
  { label: '12. لبنان 1920 وسبتمبر 1939', time: 405.5 },
];

export interface HistoricalSourceItem {
  topic: string;
  source: string;
  url: string;
}

export const WWI_HISTORICAL_SOURCES: HistoricalSourceItem[] = [
  {
    topic: 'بداية الحرب والخنادق (1914–1918)',
    source: 'Imperial War Museums — 4 August 1914 Factsheet & Trench Life',
    url: 'https://www.iwm.org.uk/sites/default/files/press-release/4_August_1914_Factsheet.pdf',
  },
  {
    topic: 'حملة مصر وسيناء وفلسطين ومعارك غزة (1917)',
    source: 'National Army Museum & Australian War Memorial',
    url: 'https://www.nam.ac.uk/explore/egypt-and-palestine-campaign',
  },
  {
    topic: 'مجاعة بيروت وجبل لبنان والحصار والجراد (1915–1918)',
    source: 'American University of Beirut (AUB) & UC Berkeley Archive',
    url: 'https://online-exhibit.aub.edu.lb/exhibits/show/wwi/1915/famine-and-disease',
  },
  {
    topic: 'التعبئة العثمانية وهدنة مودروس (30 أكتوبر 1918) وهدنة 11 نوفمبر 1918',
    source: '1914–1918 Online Encyclopedia, UN Treaties Vol. 36 & National WWI Museum',
    url: 'https://www.theworldwar.org/learn/about-wwi/nov-11-1918',
  },
  {
    topic: 'طب الحرب: صدمة القصف، الأشعة السينية ونقل الدم',
    source: 'Imperial War Museums — First World War Medical Guide',
    url: 'https://www.iwm.org.uk/sites/default/files/files/2023-10/first_world_war_large_print_guide.pdf',
  },
  {
    topic: 'دخول أمريكا (أبريل 1917)، إعلان لبنان الكبير (1920)، فرساي وغزو بولندا (1939)',
    source: 'Office of the Historian, Library of Congress & USHMM',
    url: 'https://encyclopedia.ushmm.org/content/en/article/world-war-i-and-its-aftermath-key-dates',
  },
];
