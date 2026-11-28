import React from 'react';
import { autoBlink, breath, clamp, easeInOut, lerp } from './anim';
import {
  CHARACTER_IDENTITIES,
  CharacterIdentity,
  getDefaultCharacterIdentity,
  getEffectiveCharacterIdentity,
} from './characterIdentity';
import {
  renderCharacterGlasses,
  renderEars,
  renderFacialDetail,
  renderFacialHair,
  renderHairBack,
  renderHairFront,
  renderHeadAccessory,
  renderHeadContour,
  renderNose,
  renderOutfitTorso,
} from './characterVisuals';

/**
 * Shared AmberFrame / WHAT IF Character Rig & Cast Library (A6 Amber Noir 2D).
 *
 * Engine-level guarantees inherited by all episodes («الرجعة الرابعة», Rewind, future episodes):
 * 1. Unified facing-based kinematics: arms and legs reference `pose.facing`; contra-lateral swing
 *    (arm opposite leading leg swings forward); anatomical forward elbow flexion & backward knee flexion.
 * 2. Hand-socket prop attachment: `heldPropL` / `heldPropR` sandwich prop handles between the back palm
 *    and closed gripping fingers at the exact world-space hand anchor (`getHandAnchor`).
 * 3. Scalp-clamped hair geometry across `yaw ∈ [-1, 1]` (zero floating curls/bunches/fringe).
 * 4. Ground-locked contact shadows (`groundY`) that never bounce off the floor during locomotion.
 * 5. Clean dark ink outlines (#111018), zero stray yellow edge/selection halos, strict dialogue lip-sync gate.
 * 6. Distinct, recognizable CharacterIdentity per cast member (19 hairstyles, 6 head shapes, 6 eye shapes,
 *    7 brow styles, 6 noses, 5 mouth shapes, facial hair, subtle details, accessories & 8 outfit silhouettes).
 */
export type HairExtra =
  | 'hood'
  | 'olderHood'
  | 'bunches'
  | 'bob'
  | 'suit'
  | 'greyCoat'
  | 'curls'
  | 'child';

export type Look = {
  /** Stable character ID linking to CHARACTER_IDENTITIES & controlled customization overrides */
  id?: string;
  skin: string;
  skinShade: string;
  hand: string;
  jacket: string;
  jacketShade: string;
  accent: string;
  limb: string;
  line: string;
  shoe: string;
  face: string;
  hair: string;
  extra?: HairExtra;
  hasScar?: boolean;
  /** Optional stitched uniform pocket patch (e.g., Yusuf's Ottoman jacket mended by Salem) */
  pocketPatch?: boolean;
  /** Optional distinctive stitched thread on sleeve cuff (e.g., Salem the tailor) */
  sleeveThread?: boolean;
  /** Optional period field gauze bandage wrapped around injured right leg (knee/shin) */
  legBandage?: boolean;
  /** Optional subtle temple/brow gauze dressing strip (injury continuity from field to hospital) */
  browBandage?: boolean;
  /** Optional period white field-medic armband with subtle red crescent emblem */
  medicArmband?: boolean;
  /** Distinct facial, hair, proportion & outfit identity */
  identity?: CharacterIdentity;
};

export type CastName =
  // «الرجعة الرابعة» core cast (10)
  | 'tariq'
  | 'olderTariq'
  | 'sara'
  | 'officer'
  | 'greyMan'
  | 'mom'
  | 'mo'
  | 'child'
  | 'commuterA'
  | 'commuterB'
  // Original AmberFrame core library presets (5)
  | 'pip'
  | 'pipHood'
  | 'pipInk'
  | 'sis'
  | 'suit'
  // Extended AmberFrame 52-Character Shared Cast Library (37)
  | 'conductor'
  | 'ticketClerk'
  | 'doctor'
  | 'paramedic'
  | 'journalist'
  | 'photographer'
  | 'detective'
  | 'inspector'
  | 'professor'
  | 'studentA'
  | 'studentB'
  | 'architect'
  | 'engineer'
  | 'mechanic'
  | 'electrician'
  | 'barista'
  | 'chef'
  | 'musician'
  | 'painter'
  | 'courier'
  | 'cyclist'
  | 'runner'
  | 'elderMan'
  | 'elderWoman'
  | 'businessMan'
  | 'businessWoman'
  | 'lawyer'
  | 'librarian'
  | 'guard'
  | 'pilot'
  | 'captain'
  | 'scientist'
  | 'chemist'
  | 'hacker'
  | 'travelerA'
  | 'travelerB'
  | 'kidB';

const CORE_C = {
  skin: '#F6EFE3',
  skinShade: '#E2D3BE',
  ink: '#1D2033',
  jacket: '#F2B33D',
  jacketShade: '#D4922A',
  shoe: '#2FB7A6',
  limb: '#EFE2CC',
};

const makeLook = (
  skin: string,
  skinShade: string,
  jacket: string,
  jacketShade: string,
  accent: string,
  limb: string,
  shoe: string,
  hair: string,
  extra?: HairExtra,
  hasScar?: boolean,
): Look => ({
  skin,
  skinShade,
  hand: skin,
  jacket,
  jacketShade,
  accent,
  limb,
  line: '#111018',
  shoe,
  face: '#141522',
  hair,
  extra,
  hasScar,
});

export const LOOKS: Record<CastName, Look> = {
  // Protagonist — AmberFrame pipHood lineage, clean dark outline, muted amber drawstrings
  tariq: {
    skin: '#F3E9DB',
    skinShade: '#DCCBB4',
    hand: '#F3E9DB',
    jacket: '#2B2838',
    jacketShade: '#1F1D29',
    accent: '#C99642',
    limb: '#363247',
    line: '#111018',
    shoe: '#2B7A78',
    face: '#141522',
    hair: '#181622',
    extra: 'hood',
  },
  // Older Tariq (+15 years) — identical face/eye structure, weathered skin, grey temples, brow scar
  olderTariq: {
    skin: '#E6D8C5',
    skinShade: '#C8B59E',
    hand: '#E6D8C5',
    jacket: '#201F2B',
    jacketShade: '#15141D',
    accent: '#7A6A58',
    limb: '#2A2937',
    line: '#0E0D14',
    shoe: '#262430',
    face: '#141522',
    hair: '#2E2D38',
    extra: 'olderHood',
    hasScar: true,
  },
  // Sara (sister) — AmberFrame sis lineage, teal jacket + coral accent
  sara: {
    skin: '#F4EAE0',
    skinShade: '#DFCDBC',
    hand: '#F4EAE0',
    jacket: '#357D78',
    jacketShade: '#26615D',
    accent: '#E68362',
    limb: '#342F42',
    line: '#12101A',
    shoe: '#D97B5E',
    face: '#141522',
    hair: '#2E1F1B',
    extra: 'bunches',
  },
  // Station Officer / Control Room attendant — AmberFrame suit lineage
  officer: {
    skin: '#DFCBB2',
    skinShade: '#C5AF95',
    hand: '#DFCBB2',
    jacket: '#262C3A',
    jacketShade: '#1B202B',
    accent: '#A6333F',
    limb: '#242936',
    line: '#0D0E14',
    shoe: '#15161D',
    face: '#141522',
    hair: '#1A1820',
    extra: 'suit',
  },
  // Grey Coat Man carrying the silver briefcase
  greyMan: {
    skin: '#D6C9BC',
    skinShade: '#BAAC9E',
    hand: '#D6C9BC',
    jacket: '#6A6C76',
    jacketShade: '#4F515B',
    accent: '#2D303A',
    limb: '#4B4D57',
    line: '#111018',
    shoe: '#1B1A22',
    face: '#141522',
    hair: '#27262E',
    extra: 'greyCoat',
  },
  // Mother passenger — AmberFrame mom lineage
  mom: {
    skin: '#F1E6D8',
    skinShade: '#DAC8B4',
    hand: '#F1E6D8',
    jacket: '#7A4F60',
    jacketShade: '#603C4B',
    accent: '#D8B266',
    limb: '#342F40',
    line: '#12101A',
    shoe: '#463A54',
    face: '#141522',
    hair: '#4A2B22',
    extra: 'bob',
  },
  // Commuter Mo — AmberFrame mo lineage
  mo: {
    skin: '#C8906B',
    skinShade: '#AD7957',
    hand: '#C8906B',
    jacket: '#526040',
    jacketShade: '#3F4B30',
    accent: '#D9B664',
    limb: '#343040',
    line: '#14121B',
    shoe: '#A84844',
    face: '#141522',
    hair: '#241815',
    extra: 'curls',
  },
  // Child (with mother & holding the 4th Return black watch at finale)
  child: {
    skin: '#F2E8DA',
    skinShade: '#DCC9B4',
    hand: '#F2E8DA',
    jacket: '#434C63',
    jacketShade: '#31384B',
    accent: '#D49A48',
    limb: '#2D3140',
    line: '#111018',
    shoe: '#262834',
    face: '#141522',
    hair: '#1D1B24',
    extra: 'child',
  },
  // Background commuter A (warm ochre coat)
  commuterA: {
    skin: '#E0C7AF',
    skinShade: '#C4AB93',
    hand: '#E0C7AF',
    jacket: '#6B5242',
    jacketShade: '#523E31',
    accent: '#B5895A',
    limb: '#302A36',
    line: '#121018',
    shoe: '#1F1B24',
    face: '#141522',
    hair: '#221C1C',
    extra: 'suit',
  },
  // Background commuter B (slate plum jacket)
  commuterB: {
    skin: '#D5B8A0',
    skinShade: '#BA9D85',
    hand: '#D5B8A0',
    jacket: '#3C3952',
    jacketShade: '#2C2A3E',
    accent: '#9C8A78',
    limb: '#2B2838',
    line: '#121018',
    shoe: '#1C1B24',
    face: '#141522',
    hair: '#281F20',
    extra: 'bob',
  },
  // --- Original AmberFrame Core Cast (Rewind & Legacy Episode Compatibility) ---
  pip: {
    skin: CORE_C.skin,
    skinShade: CORE_C.skinShade,
    hand: CORE_C.skin,
    jacket: CORE_C.jacket,
    jacketShade: CORE_C.jacketShade,
    accent: CORE_C.jacketShade,
    limb: CORE_C.limb,
    line: CORE_C.ink,
    shoe: CORE_C.shoe,
    face: CORE_C.ink,
    hair: CORE_C.ink,
  },
  pipHood: {
    skin: CORE_C.skin,
    skinShade: CORE_C.skinShade,
    hand: CORE_C.skin,
    jacket: '#2E2B3D',
    jacketShade: '#24212F',
    accent: CORE_C.jacket,
    limb: '#2E2B3D',
    line: '#121019',
    shoe: CORE_C.shoe,
    face: CORE_C.ink,
    hair: CORE_C.ink,
    extra: 'hood',
  },
  pipInk: {
    skin: '#26232F',
    skinShade: '#1C1A24',
    hand: '#26232F',
    jacket: CORE_C.jacket,
    jacketShade: CORE_C.jacketShade,
    accent: CORE_C.jacketShade,
    limb: '#26232F',
    line: '#121019',
    shoe: CORE_C.shoe,
    face: '#F6EFE3',
    hair: '#26232F',
  },
  sis: {
    skin: CORE_C.skin,
    skinShade: CORE_C.skinShade,
    hand: CORE_C.skin,
    jacket: '#3E8C86',
    jacketShade: '#2F6E69',
    accent: '#F28C6A',
    limb: '#3A3446',
    line: '#14121C',
    shoe: '#F28C6A',
    face: CORE_C.ink,
    hair: '#3A2620',
    extra: 'bunches',
  },
  suit: {
    skin: '#D9C6AE',
    skinShade: '#C2AE96',
    hand: '#D9C6AE',
    jacket: '#2B2F3A',
    jacketShade: '#20232C',
    accent: '#A8323E',
    limb: '#2B2F3A',
    line: '#0E0F14',
    shoe: '#14151A',
    face: CORE_C.ink,
    hair: '#17141A',
    extra: 'suit',
  },
  // --- Extended AmberFrame 52-Character Shared Cast Library (37 additional presets) ---
  conductor: makeLook('#DFC7AE', '#C4AC92', '#23304A', '#172136', '#D4A148', '#222D42', '#171820', '#231E20', 'suit'),
  ticketClerk: makeLook('#F2E3D4', '#DAC7B4', '#314C5A', '#223844', '#E59F54', '#2A3E4A', '#1E222B', '#3A2824', 'bob'),
  doctor: makeLook('#EBD9C8', '#D2BEA9', '#D8DCE3', '#BCC3CE', '#3C7E8C', '#455060', '#252B36', '#2A252B', 'greyCoat'),
  paramedic: makeLook('#CFA382', '#B5896A', '#245863', '#19414A', '#E0604A', '#243A42', '#1C1E26', '#1D1719', 'curls'),
  journalist: makeLook('#F0DFCE', '#D7C4B0', '#7D5C43', '#614632', '#D99E46', '#3A3236', '#2E2320', '#4A2C1E', 'bob'),
  photographer: makeLook('#D9B496', '#BE9A7D', '#3B3C42', '#2A2B30', '#C98A3E', '#303138', '#1C1A20', '#1E1B20', 'hood'),
  detective: makeLook('#DFCCB8', '#C5B09B', '#58514A', '#423C36', '#9C4238', '#3B3734', '#1D1B1C', '#2B272B', 'greyCoat', true),
  inspector: makeLook('#C99A78', '#B08363', '#2B3140', '#1E232F', '#B68A45', '#272C38', '#15171F', '#1B181E', 'suit'),
  professor: makeLook('#E7D5C2', '#CBB8A3', '#5A4438', '#44332A', '#B89B62', '#3D312C', '#241E1C', '#6A6975', 'olderHood'),
  studentA: makeLook('#F3E5D6', '#DAC9B6', '#3D5278', '#2C3D5C', '#E4A84B', '#2F364A', '#2B7A78', '#221C22', 'hood'),
  studentB: makeLook('#CC9672', '#B37E5D', '#8C4852', '#6E353E', '#E8C068', '#362D38', '#3D3648', '#201514', 'bunches'),
  architect: makeLook('#EAD9C7', '#D0BFA9', '#383A44', '#282A33', '#9EA6B8', '#32343D', '#1B1C24', '#26242C', 'suit'),
  engineer: makeLook('#D7B597', '#BD9B7D', '#4A5D4E', '#37463A', '#D99B3C', '#333C38', '#262422', '#221C1A', 'curls'),
  mechanic: makeLook('#C6926E', '#AD7A58', '#33485C', '#243545', '#C96B3B', '#2A3746', '#1B1D22', '#1C1718', 'hood'),
  electrician: makeLook('#E3C8AE', '#C8AD93', '#5C4D36', '#463A28', '#E5B842', '#35312B', '#221F1C', '#2C221E', 'suit'),
  barista: makeLook('#F2E4D5', '#DAC9B8', '#523C34', '#3D2B25', '#D69A52', '#342C2B', '#241F22', '#3F2720', 'bob'),
  chef: makeLook('#DFC2A7', '#C4A78C', '#DDD8CE', '#C4BEB2', '#B5443C', '#34333C', '#1D1C24', '#241E1E', 'curls'),
  musician: makeLook('#BC825E', '#A26D4C', '#4D3354', '#39253F', '#E2A449', '#2E2538', '#9C4246', '#1A1314', 'curls'),
  painter: makeLook('#F1E2D3', '#D9C7B5', '#466173', '#344A58', '#E07D5A', '#313946', '#4E3F4A', '#563126', 'bunches'),
  courier: makeLook('#D8B69A', '#BE9C80', '#8A4E2F', '#6B3B22', '#E5B24A', '#342E34', '#2B6E68', '#1F1A1D', 'hood'),
  cyclist: makeLook('#ECCFBC', '#D2B5A2', '#2F6E65', '#22534C', '#E8AE46', '#2A333A', '#D6694A', '#2B201E', 'child'),
  runner: makeLook('#C28A66', '#A87351', '#3B486B', '#2B3552', '#E2714A', '#2B3040', '#389688', '#1B1516', 'curls'),
  elderMan: makeLook('#E4D2C0', '#C9B7A4', '#4B4A54', '#383740', '#968468', '#393842', '#222128', '#8D8E99', 'olderHood'),
  elderWoman: makeLook('#EFE1D3', '#D6C6B6', '#674D61', '#503B4B', '#CFA968', '#3C323E', '#2D2733', '#9696A2', 'bob'),
  businessMan: makeLook('#E2CBB4', '#C7B099', '#252B3B', '#1A1E2B', '#3E7A9C', '#232836', '#15161D', '#211D22', 'suit'),
  businessWoman: makeLook('#F0DFCF', '#D7C4B2', '#3B3046', '#2B2234', '#C98A54', '#2F2838', '#1E1A26', '#2F1F1D', 'bob'),
  lawyer: makeLook('#CF9E7B', '#B58665', '#23242E', '#181921', '#8F313B', '#22232D', '#14151B', '#1B171A', 'suit'),
  librarian: makeLook('#F3E6D8', '#DBCAC0', '#635344', '#4D4034', '#C49A52', '#3B3432', '#352B28', '#4F352B', 'bunches'),
  guard: makeLook('#D4B193', '#BA977A', '#1F2A3A', '#151D29', '#C8A24A', '#1E2735', '#13151B', '#1A191F', 'suit'),
  pilot: makeLook('#E5CEB8', '#CBB39D', '#1E2536', '#151A27', '#D9B452', '#1F2534', '#14151C', '#242026', 'suit'),
  captain: makeLook('#C89673', '#AE7F5E', '#202E42', '#162131', '#E0BA5A', '#1F2A3B', '#161820', '#4A4954', 'olderHood'),
  scientist: makeLook('#EFE2D4', '#D6C8B8', '#CBD2DC', '#B0B8C5', '#4E8CA6', '#3A4252', '#262A34', '#2F2A32', 'greyCoat'),
  chemist: makeLook('#D9B99F', '#BF9F85', '#485B69', '#364550', '#6AB09E', '#323B45', '#21262E', '#261E1E', 'bob'),
  hacker: makeLook('#EEDFD0', '#D4C4B4', '#232230', '#181722', '#4AA69B', '#262534', '#2D3042', '#1B1924', 'hood'),
  travelerA: makeLook('#D5B194', '#BB987B', '#73573E', '#59422E', '#D49E52', '#3B322E', '#2E2522', '#261F1E', 'greyCoat'),
  travelerB: makeLook('#F2E2D4', '#DAC8B9', '#4F6554', '#3B4D40', '#DE8D62', '#323A36', '#3A3132', '#442A22', 'bunches'),
  kidB: makeLook('#D4A380', '#BA8B6A', '#3E6578', '#2E4E5E', '#E8AC4A', '#2B3A46', '#C95A4A', '#1F1818', 'child'),
};

// Automatically hydrate all 52 shared LOOKS with their curated CharacterIdentity records
for (const key of Object.keys(LOOKS) as CastName[]) {
  LOOKS[key].id = key;
  LOOKS[key].identity = CHARACTER_IDENTITIES[key] ?? getDefaultCharacterIdentity(key);
}

export interface CastLibraryEntry {
  key: CastName;
  name: string;
  arName: string;
  category: 'Core Episode' | 'AmberFrame Reference' | 'Station & World Cast';
  role: string;
  scale: number;
  look: Look;
  hasWatch?: boolean;
  bloodHand?: 'both';
}

export const CHARACTER_LIBRARY: CastLibraryEntry[] = [
  { key: 'tariq', name: 'Tariq (Protagonist)', arName: 'طارق (البطل)', category: 'Core Episode', role: 'AmberFrame pipHood base · Dark ink outline · Black wrist watch', scale: 1.0, look: LOOKS.tariq, hasWatch: true },
  { key: 'olderTariq', name: 'Older Self (+15 Years)', arName: 'النسخة الكبيرة (+١٥ عام)', category: 'Core Episode', role: 'Same facial geometry · Brow scar · Silver temple streaks', scale: 1.0, look: LOOKS.olderTariq, bloodHand: 'both' },
  { key: 'sara', name: 'Sara (Sister)', arName: 'سارة', category: 'Core Episode', role: 'AmberFrame sis base · Teal jacket · Coral scarf & hair ties', scale: 0.92, look: LOOKS.sara },
  { key: 'officer', name: 'Station Officer', arName: 'موظف غرفة التحكم', category: 'Core Episode', role: 'Transit uniform · Crimson tie & badge · Radio socket', scale: 0.98, look: LOOKS.officer },
  { key: 'greyMan', name: 'Grey Coat Man', arName: 'الرجل ذو المعطف الرمادي', category: 'Core Episode', role: 'Long ash-grey trench coat · Hand-socketed silver briefcase', scale: 0.96, look: LOOKS.greyMan },
  { key: 'mom', name: 'Platform Mother', arName: 'الأم', category: 'Core Episode', role: 'Plum coat · Bob hairstyle · Companion to Child', scale: 0.92, look: LOOKS.mom },
  { key: 'mo', name: 'Commuter Mo', arName: 'مو', category: 'Core Episode', role: 'Olive jacket · Scalp-anchored curls · Platform commuter', scale: 0.94, look: LOOKS.mo },
  { key: 'child', name: 'Child (4th Return)', arName: 'الطفل', category: 'Core Episode', role: 'Platform passenger & holder of the 4th Return black watch', scale: 0.72, look: LOOKS.child, hasWatch: true },
  { key: 'commuterA', name: 'Commuter A', arName: 'مسافر أ', category: 'Core Episode', role: 'Warm ochre coat · Station platform commuter', scale: 0.94, look: LOOKS.commuterA },
  { key: 'commuterB', name: 'Commuter B', arName: 'مسافرة ب', category: 'Core Episode', role: 'Slate plum jacket · Station platform commuter', scale: 0.92, look: LOOKS.commuterB },
  { key: 'pip', name: 'Pip (Classic)', arName: 'بيب', category: 'AmberFrame Reference', role: 'Original AmberFrame mustard jacket protagonist', scale: 0.96, look: LOOKS.pip },
  { key: 'pipHood', name: 'Pip (Rewind Lead)', arName: 'بيب (المرجع)', category: 'AmberFrame Reference', role: 'Original Rewind hoodie lead · Mug catch reference', scale: 0.96, look: LOOKS.pipHood },
  { key: 'pipInk', name: 'Pip Ink', arName: 'بيب حبر', category: 'AmberFrame Reference', role: 'High-contrast ink silhouette variant', scale: 0.96, look: LOOKS.pipInk },
  { key: 'sis', name: 'Sis (Reference)', arName: 'الأخت (مرجع)', category: 'AmberFrame Reference', role: 'Original AmberFrame sis preset', scale: 0.86, look: LOOKS.sis },
  { key: 'suit', name: 'Suit Agent', arName: 'العميل', category: 'AmberFrame Reference', role: 'Original AmberFrame formal suit preset', scale: 0.98, look: LOOKS.suit },
  { key: 'conductor', name: 'Train Conductor', arName: 'محصل القطار', category: 'Station & World Cast', role: 'Navy transit coat · Brass trim', scale: 0.96, look: LOOKS.conductor },
  { key: 'ticketClerk', name: 'Ticket Clerk', arName: 'موظفة التذاكر', category: 'Station & World Cast', role: 'Slate uniform · Amber collar', scale: 0.92, look: LOOKS.ticketClerk },
  { key: 'doctor', name: 'ER Doctor', arName: 'الطبيب', category: 'Station & World Cast', role: 'White clinical trench · Teal accent', scale: 0.96, look: LOOKS.doctor },
  { key: 'paramedic', name: 'Paramedic', arName: 'المسعف', category: 'Station & World Cast', role: 'Teal rescue jacket · Coral trim', scale: 0.95, look: LOOKS.paramedic },
  { key: 'journalist', name: 'Journalist', arName: 'الصحفية', category: 'Station & World Cast', role: 'Caramel trench · Notebook commuter', scale: 0.92, look: LOOKS.journalist },
  { key: 'photographer', name: 'Photographer', arName: 'المصور', category: 'Station & World Cast', role: 'Charcoal hoodie · Amber strap', scale: 0.94, look: LOOKS.photographer },
  { key: 'detective', name: 'Noir Detective', arName: 'المحقق', category: 'Station & World Cast', role: 'Weathered trench · Brow scar', scale: 0.98, look: LOOKS.detective },
  { key: 'inspector', name: 'Rail Inspector', arName: 'مفتش السكة', category: 'Station & World Cast', role: 'Charcoal suit · Gold badge', scale: 0.96, look: LOOKS.inspector },
  { key: 'professor', name: 'Professor', arName: 'الأستاذ', category: 'Station & World Cast', role: 'Tweed long coat · Silver temples', scale: 0.96, look: LOOKS.professor },
  { key: 'studentA', name: 'University Student A', arName: 'طالب جامعي', category: 'Station & World Cast', role: 'Indigo hoodie · Evening commuter', scale: 0.92, look: LOOKS.studentA },
  { key: 'studentB', name: 'University Student B', arName: 'طالبة جامعية', category: 'Station & World Cast', role: 'Burgundy jacket · Side bunches', scale: 0.9, look: LOOKS.studentB },
  { key: 'architect', name: 'Architect', arName: 'المعماري', category: 'Station & World Cast', role: 'Graphite tailored suit', scale: 0.96, look: LOOKS.architect },
  { key: 'engineer', name: 'Signal Engineer', arName: 'مهندس الإشارات', category: 'Station & World Cast', role: 'Forest utility jacket · Gold accent', scale: 0.95, look: LOOKS.engineer },
  { key: 'mechanic', name: 'Depot Mechanic', arName: 'فني الصيانة', category: 'Station & World Cast', role: 'Steel-blue work hoodie', scale: 0.96, look: LOOKS.mechanic },
  { key: 'electrician', name: 'Line Electrician', arName: 'فني الكهرباء', category: 'Station & World Cast', role: 'Ochre work suit · Safety yellow trim', scale: 0.95, look: LOOKS.electrician },
  { key: 'barista', name: 'Station Barista', arName: 'صانعة القهوة', category: 'Station & World Cast', role: 'Espresso jacket · Warm apron trim', scale: 0.92, look: LOOKS.barista },
  { key: 'chef', name: 'Bistro Chef', arName: 'الطاهي', category: 'Station & World Cast', role: 'Ivory double-breasted coat', scale: 0.95, look: LOOKS.chef },
  { key: 'musician', name: 'Street Musician', arName: 'الموسيقي', category: 'Station & World Cast', role: 'Plum stage jacket · Curls', scale: 0.94, look: LOOKS.musician },
  { key: 'painter', name: 'Artist', arName: 'الرسامة', category: 'Station & World Cast', role: 'Slate blue smock · Coral ties', scale: 0.92, look: LOOKS.painter },
  { key: 'courier', name: 'Express Courier', arName: 'ساعي البريد', category: 'Station & World Cast', role: 'Rust messenger hoodie', scale: 0.94, look: LOOKS.courier },
  { key: 'cyclist', name: 'Night Cyclist', arName: 'الدراج', category: 'Station & World Cast', role: 'Teal windbreaker · Amber stripe', scale: 0.94, look: LOOKS.cyclist },
  { key: 'runner', name: 'Late Sprinter', arName: 'العداء', category: 'Station & World Cast', role: 'Cobalt track jacket · High contrast shoes', scale: 0.95, look: LOOKS.runner },
  { key: 'elderMan', name: 'Elderly Passenger', arName: 'مسافر مسن', category: 'Station & World Cast', role: 'Charcoal wool coat · Silver hair', scale: 0.94, look: LOOKS.elderMan },
  { key: 'elderWoman', name: 'Elderly Woman', arName: 'مسافرة مسنة', category: 'Station & World Cast', role: 'Mauve cardigan · Silver bob', scale: 0.9, look: LOOKS.elderWoman },
  { key: 'businessMan', name: 'Executive', arName: 'رجل أعمال', category: 'Station & World Cast', role: 'Midnight suit · Steel blue tie', scale: 0.97, look: LOOKS.businessMan },
  { key: 'businessWoman', name: 'Director', arName: 'سيدة أعمال', category: 'Station & World Cast', role: 'Eggplant blazer · Copper collar', scale: 0.93, look: LOOKS.businessWoman },
  { key: 'lawyer', name: 'Counsel', arName: 'المحامي', category: 'Station & World Cast', role: 'Jet black suit · Burgundy tie', scale: 0.97, look: LOOKS.lawyer },
  { key: 'librarian', name: 'Archivist', arName: 'أمينة الأرشيف', category: 'Station & World Cast', role: 'Walnut sweater · Ochre scarf', scale: 0.92, look: LOOKS.librarian },
  { key: 'guard', name: 'Security Guard', arName: 'حارس الأمن', category: 'Station & World Cast', role: 'Dark navy security jacket · Gold badge', scale: 0.98, look: LOOKS.guard },
  { key: 'pilot', name: 'Transit Pilot', arName: 'قائد المركبة', category: 'Station & World Cast', role: 'Deep navy uniform · Gold insignia', scale: 0.96, look: LOOKS.pilot },
  { key: 'captain', name: 'Station Master', arName: 'مدير المحطة', category: 'Station & World Cast', role: 'Long commander coat · Silver streaks', scale: 0.98, look: LOOKS.captain },
  { key: 'scientist', name: 'Chrono Scientist', arName: 'العالم', category: 'Station & World Cast', role: 'Long lab coat · Cyan collar accent', scale: 0.96, look: LOOKS.scientist },
  { key: 'chemist', name: 'Lab Chemist', arName: 'الباحثة', category: 'Station & World Cast', role: 'Steel coat · Mint lapel', scale: 0.93, look: LOOKS.chemist },
  { key: 'hacker', name: 'Signal Analyst', arName: 'محلل الإشارات', category: 'Station & World Cast', role: 'Midnight hoodie · Cyan drawstrings', scale: 0.93, look: LOOKS.hacker },
  { key: 'travelerA', name: 'Overnight Traveler A', arName: 'مسافر ليلي', category: 'Station & World Cast', role: 'Sienna overcoat · Long journey', scale: 0.95, look: LOOKS.travelerA },
  { key: 'travelerB', name: 'Overnight Traveler B', arName: 'مسافرة ليلية', category: 'Station & World Cast', role: 'Sage travel jacket · Coral ties', scale: 0.92, look: LOOKS.travelerB },
  { key: 'kidB', name: 'Young Passenger', arName: 'طفل المحطة', category: 'Station & World Cast', role: 'Petrol jacket · Amber collar', scale: 0.72, look: LOOKS.kidB },
];

export type HandKind = 'open' | 'point' | 'fist' | 'grip';

export type HeldPropKind =
  | 'silverBriefcase'
  | 'phone'
  | 'mug'
  | 'accessCard'
  | 'ironKey'
  | 'radio'
  | 'breadLoaf'
  | 'letter'
  | 'notebook'
  | 'canteen'
  | 'leadType'
  | 'crutch';

export type HeldProp = {
  kind: HeldPropKind;
  /** 'gripping' wraps closed fingers over the handle; 'releasing' opens fingers cleanly */
  gripState?: 'gripping' | 'releasing';
  scale?: number;
  glow?: number;
  /** True for gravity-hanging props like briefcases so the body hangs naturally plumb */
  gravityAligned?: boolean;
};

export type Expr =
  | 'neutral'
  | 'happy'
  | 'shock'
  | 'worried'
  | 'determined'
  | 'sad'
  | 'tired'
  | 'calmSmile'
  | 'strain'
  | 'smug'
  | 'oops'
  | 'cool'
  | 'dizzy';

/**
 * Limb segment angles (degrees) in facing-relative coordinates:
 * - `a > 0`: upper segment swings forward (in `pose.facing` direction); `a < 0`: swings backward.
 * - `b > 0`: lower segment bends forward (anatomical elbow flexion).
 * - `b < 0`: lower segment bends backward (anatomical knee flexion).
 */
export type Limb = { a: number; b: number };

export type Pose = {
  x: number;
  y: number;
  scale: number;
  facing: 1 | -1;
  tilt: number;
  spin: number;
  headTilt: number;
  armL: Limb;
  armR: Limb;
  legL: Limb;
  legR: Limb;
  expr: Expr;
  blink: number;
  look: number;
  yaw: number;
  squash: number;
  handL: HandKind;
  handR: HandKind;
  sway: number;
  /** ONLY set > 0 when this character has explicit assigned recorded dialogue! */
  mouthOpen?: number;
  /** Subtle chest breathing rise */
  breathOffset?: number;
  /** Optional watch on left wrist */
  hasWatch?: boolean;
  watchColor?: string;
  /** Optional blood stain on hand */
  bloodHand?: 'L' | 'R' | 'both';
  /** Held prop attached directly to the left or right hand socket */
  heldPropL?: HeldProp;
  heldPropR?: HeldProp;
  /** True ground Y coordinate for contact shadow anchoring (prevents bouncing shadow during walk/run) */
  groundY?: number;
  /** Optional Rewind/AmberFrame sunglasses (0..1) */
  glasses?: number;
  /** Optional subtle environmental rim tint ('warm' | 'blue' | 'crimson' | 'none') */
  envLight?: 'warm' | 'blue' | 'crimson' | 'none';
};

export const basePose: Pose = {
  x: 960,
  y: 700,
  scale: 1,
  facing: 1,
  tilt: 0,
  spin: 0,
  headTilt: 0,
  armL: { a: -6, b: 10 },
  armR: { a: 8, b: 12 },
  legL: { a: 5, b: 0 },
  legR: { a: -5, b: 0 },
  expr: 'neutral',
  blink: 0,
  look: 0,
  yaw: 0.45,
  squash: 0,
  handL: 'open',
  handR: 'open',
  sway: 0,
  mouthOpen: 0,
  breathOffset: 0,
  glasses: 0,
  envLight: 'warm',
};

type Key = { t: number; p: Partial<Pose>; ease?: (u: number) => number };
const mixLimb = (a: Limb, b: Limb, u: number): Limb => ({
  a: lerp(a.a, b.a, u),
  b: lerp(a.b, b.b, u),
});

export const poseAt = (t: number, keys: Key[], from: Pose = basePose): Pose => {
  const full: { t: number; p: Pose; ease?: (u: number) => number }[] = [];
  let cur = from;
  for (const k of keys) {
    cur = { ...cur, ...k.p };
    full.push({ t: k.t, p: cur, ease: k.ease });
  }
  if (t <= full[0].t) return full[0].p;
  for (let i = 0; i < full.length - 1; i++) {
    const A = full[i];
    const B = full[i + 1];
    if (t <= B.t) {
      const u = (B.ease ?? easeInOut)((t - A.t) / Math.max(1e-6, B.t - A.t));
      return {
        ...A.p,
        x: lerp(A.p.x, B.p.x, u),
        y: lerp(A.p.y, B.p.y, u),
        scale: lerp(A.p.scale, B.p.scale, u),
        facing: u < 0.5 ? A.p.facing : B.p.facing,
        tilt: lerp(A.p.tilt, B.p.tilt, u),
        spin: lerp(A.p.spin, B.p.spin, u),
        headTilt: lerp(A.p.headTilt, B.p.headTilt, u),
        armL: mixLimb(A.p.armL, B.p.armL, u),
        armR: mixLimb(A.p.armR, B.p.armR, u),
        legL: mixLimb(A.p.legL, B.p.legL, u),
        legR: mixLimb(A.p.legR, B.p.legR, u),
        blink: lerp(A.p.blink, B.p.blink, u),
        look: lerp(A.p.look, B.p.look, u),
        yaw: lerp(A.p.yaw, B.p.yaw, u),
        squash: lerp(A.p.squash, B.p.squash, u),
        sway: lerp(A.p.sway, B.p.sway, u),
        mouthOpen: lerp(A.p.mouthOpen ?? 0, B.p.mouthOpen ?? 0, u),
        breathOffset: lerp(A.p.breathOffset ?? 0, B.p.breathOffset ?? 0, u),
        glasses: lerp(A.p.glasses ?? 0, B.p.glasses ?? 0, u),
        groundY:
          A.p.groundY !== undefined && B.p.groundY !== undefined
            ? lerp(A.p.groundY, B.p.groundY, u)
            : u < 0.5
              ? A.p.groundY
              : B.p.groundY,
      };
    }
  }
  return full[full.length - 1].p;
};

export const UPPER_ARM = 62;
export const FORE_ARM = 58;
export const THIGH = 72;
export const SHIN = 68;
const SHOULDER = { x: 40, y: -104 };
const HIP = { x: 17, y: 0 };
export const HEAD = { x: 0, y: -176, r: 62 };
export const LEG_LEN = THIGH + SHIN;
export const HAND_GRIP_OFFSET = 10; // Distance past wrist end along forearm to palm grip center

const rad = (d: number) => (d * Math.PI) / 180;
export type P = { x: number; y: number };

const rot = (p: P, deg: number, c: P = { x: 0, y: 0 }): P => {
  const r = rad(deg);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return {
    x: c.x + dx * Math.cos(r) - dy * Math.sin(r),
    y: c.y + dx * Math.sin(r) + dy * Math.cos(r),
  };
};

export const turnWidth = (yaw: number) => 1 - 0.38 * Math.min(1, Math.abs(yaw));
export const limbSpread = (yaw: number) => 1 - 0.82 * Math.min(1, Math.abs(yaw));

/**
 * Resolves a logical arm selector ('near' | 'far' | 'L' | 'R') to the rig's 'L' | 'R' slot.
 * Depth-projection rule:
 * - Facing RIGHT (yaw >= 0, facing = +1): screen-left slot 'L' is the camera-side NEAR shoulder (drawn IN FRONT of torso);
 *   screen-right slot 'R' is the front-chest FAR shoulder (drawn BEHIND torso).
 * - Facing LEFT  (yaw < 0, facing = -1): screen-right slot 'R' is the camera-side NEAR shoulder (drawn IN FRONT of torso);
 *   screen-left slot 'L' is the front-chest FAR shoulder (drawn BEHIND torso).
 */
export const resolveArmSide = (
  side: 'near' | 'far' | 'L' | 'R',
  facing: 1 | -1,
): 'L' | 'R' => {
  if (side === 'L' || side === 'R') return side;
  if (side === 'near') return facing === 1 ? 'L' : 'R';
  return facing === 1 ? 'R' : 'L';
};

/**
 * Shared kinematic joint solver.
 * BOTH arms and legs reference `pose.facing` so flipping left <-> right preserves:
 * - Anatomically placed near/far shoulders aligned to the yaw-projected torso cylinder
 * - Contra-lateral swing (arm opposite leading leg swings forward)
 * - Anatomical forward elbow flexion (`b >= 0`) and backward knee flexion (`b <= 0`)
 * - Accurate wrist & grip angles in both directions
 */
export const joints = (pose: Pose) => {
  const dir = pose.facing;
  const solveLimb = (limb: Limb, root: P, l1: number, l2: number) => {
    const d1 = { x: dir * Math.sin(rad(limb.a)), y: Math.cos(rad(limb.a)) };
    const mid = { x: root.x + d1.x * l1, y: root.y + d1.y * l1 };
    const a2 = limb.a + limb.b;
    const d2 = { x: dir * Math.sin(rad(a2)), y: Math.cos(rad(a2)) };
    return { root, mid, end: { x: mid.x + d2.x * l2, y: mid.y + d2.y * l2 } };
  };
  const torsoRot = (p: P) => rot(p, pose.tilt);
  const yw = clamp(pose.yaw, -1, 1);
  const sp = limbSpread(yw);
  const by = pose.breathOffset ?? 0;
  // Near shoulder stays rear-center on the torso; far shoulder sits at the front chest edge (behind torso)
  const shL = { x: -SHOULDER.x * sp + yw * 5, y: SHOULDER.y - by };
  const shR = { x: SHOULDER.x * sp + yw * 5, y: SHOULDER.y - by };
  const armL = solveLimb(pose.armL, shL, UPPER_ARM, FORE_ARM);
  const armR = solveLimb(pose.armR, shR, UPPER_ARM, FORE_ARM);
  const legL = solveLimb(pose.legL, { x: -HIP.x * sp + yw * 3, y: 0 }, THIGH, SHIN);
  const legR = solveLimb(pose.legR, { x: HIP.x * sp + yw * 3, y: 0 }, THIGH, SHIN);
  const r = (o: { root: P; mid: P; end: P }) => ({
    root: torsoRot(o.root),
    mid: torsoRot(o.mid),
    end: torsoRot(o.end),
  });
  return {
    armL: r(armL),
    armR: r(armR),
    legL,
    legR,
    head: torsoRot({ x: HEAD.x, y: HEAD.y - by }),
  };
};

/** Transform a rig-local coordinate into world space (including squash, spin, and scale). */
export const toWorld = (pose: Pose, p: P): P => {
  // Match SVG inner squash transform: translate(0, LEG_LEN) scale(1 + 0.55*sq, 1 - sq) translate(0, -LEG_LEN)
  const sqX = p.x * (1 + 0.55 * pose.squash);
  const sqY = LEG_LEN + (p.y - LEG_LEN) * (1 - pose.squash);
  const spun = rot({ x: sqX, y: sqY }, pose.spin, { x: 0, y: -90 });
  return { x: pose.x + spun.x * pose.scale, y: pose.y + spun.y * pose.scale };
};

export interface HandAnchor {
  /** World-space palm grip center where prop handle attaches */
  world: P;
  /** Rig-local palm grip center */
  local: P;
  /** Forearm rotation angle in degrees (matches hand SVG rotation `-wristAngleDeg`) */
  wristAngleDeg: number;
}

/**
 * Exact hand-socket anchor in both rig-local and world coordinates.
 * Used by both `Actor` (to lock held props into closing fingers) and automated regression tests
 * (to verify prop handle alignment within <= 2px across movement, turns, and camera cuts).
 */
export const getHandAnchor = (pose: Pose, side: 'L' | 'R'): HandAnchor => {
  const j = joints(pose);
  const arm = side === 'L' ? j.armL : j.armR;
  const dx = arm.end.x - arm.mid.x;
  const dy = arm.end.y - arm.mid.y;
  const len = Math.hypot(dx, dy) || 1;
  const local: P = {
    x: arm.end.x + (dx / len) * HAND_GRIP_OFFSET,
    y: arm.end.y + (dy / len) * HAND_GRIP_OFFSET,
  };
  const wristAngleDeg = (Math.atan2(dx, dy) * 180) / Math.PI;
  return {
    local,
    world: toWorld(pose, local),
    wristAngleDeg,
  };
};

/**
 * Computes scalp-anchored hair geometry bounds for a given hairstyle and head yaw.
 * Guarantees every hairstyle overlaps and remains anchored to the scalp circle `HEAD.r = 62`.
 */
export const getHairAnchorMetrics = (extra: HairExtra | undefined, yaw: number) => {
  const yw = clamp(yaw, -1, 1);
  // Bounded spherical offset so hair never floats past skull edge
  const shiftX = -yw * 7.5;
  const bunchLeftX = -54 + Math.abs(yw) * 7 - yw * 8;
  const bunchRightX = 54 - Math.abs(yw) * 7 - yw * 8;
  const curls = [-152, -126, -100, -76, -52, -28].map((deg) => {
    const a = rad(deg - yw * 12);
    return {
      cx: Math.cos(a) * 48 + shiftX * 0.4,
      cy: HEAD.y + Math.sin(a) * 48,
      r: 21,
    };
  });
  return {
    extra,
    shiftX,
    bunchLeftX,
    bunchRightX,
    curls,
    skullRadius: HEAD.r,
  };
};

export const feetBelowHips = (scale: number) => LEG_LEN * scale;

export interface LocomotionOptions {
  /** Which arm carries a heavy prop ('near' resolves to camera-facing arm: 'L' right, 'R' left) */
  loadedArm?: 'near' | 'far' | 'L' | 'R';
  /** Held prop attached to the loaded arm (or overrides hand prop) */
  heldProp?: HeldProp;
  /** Optional explicit stride cycle length in unscaled pixels */
  stridePixels?: number;
  /** Optional phase offset in radians */
  phaseOffset?: number;
}

const definedOnly = <T extends Record<string, unknown>>(obj: T): Partial<T> => {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      (out as Record<string, unknown>)[k] = v;
    }
  }
  return out;
};

/**
 * Ground-locked walk pose with exact left/right mirrored gait kinematics:
 * - Travel phase derives from `x * facing` so feet never slide in either direction.
 * - Near/far limbs mirror 1:1 between `facing = +1` (near = 'L') and `facing = -1` (near = 'R'):
 *   - When `s > 0`: near leg leads forward, far arm leads forward (contra-lateral).
 *   - When `s < 0`: far leg leads forward, near arm leads forward (when facing right `armL` leads; when facing left `armR` leads!).
 * - Anatomical forward elbow flexion (`b >= 0`) and backward knee flexion (`b <= 0`).
 * - Loaded carry arm (`loadedArm`) limits swing realistically and closes grip around handle.
 */
/**
 * Ground-locked natural idle standing pose with subtle breathing, gentle arm settle,
 * and periodic blink. Honors all Partial<Pose> overrides cleanly.
 */
export const idlePose = (
  x: number,
  groundY: number,
  scale = 0.9,
  facing: 1 | -1 = 1,
  t = 0,
  extra: Partial<Pose> = {},
): Pose => {
  const br = breath(t, 1.9, 1.5, x * 0.01);
  return {
    ...basePose,
    x,
    y: groundY - 140 * scale,
    groundY,
    scale,
    facing,
    yaw: facing * 0.55,
    breathOffset: br,
    sway: Math.sin(t * 1.1 + x * 0.013) * 0.8,
    blink: autoBlink(t, 4.3, (x * 0.017) % 3.1),
    armL: { a: -5 + br * 0.7, b: 10 },
    armR: { a: 6 - br * 0.7, b: 12 },
    ...extra,
  };
};

export const walkPose = (
  x: number,
  groundY: number,
  scale = 0.85,
  facing: 1 | -1 = 1,
  extra: Partial<Pose> = {},
  stridePixels = 108,
  phaseOffset = 0,
  loco: LocomotionOptions = {},
): Pose => {
  const effectiveStride = loco.stridePixels ?? stridePixels;
  const effectiveOffset = loco.phaseOffset ?? phaseOffset;
  const phase = ((x * facing) / (effectiveStride * scale)) * Math.PI + effectiveOffset;
  const s = Math.sin(phase);
  const lift = Math.abs(Math.cos(phase)) * 5.5 * scale;

  // Define gait in near/far camera-relative terms so Left & Right cycles are exact 1:1 horizontal mirrors
  const nearLeg: Limb = {
    a: 26 * s,
    b: -Math.max(0, 34 * Math.sin(phase + 1.1)),
  };
  const farLeg: Limb = {
    a: -26 * s,
    b: -Math.max(0, 34 * Math.sin(phase + 1.1 + Math.PI)),
  };
  // Contra-lateral arms: opposite nearLeg (+) is farArm (+); opposite farLeg (-) is nearArm (-)
  const freeNearArm: Limb = {
    a: -22 * s,
    b: 14 + 16 * Math.max(0, -s),
  };
  const freeFarArm: Limb = {
    a: 22 * s,
    b: 14 + 16 * Math.max(0, s),
  };

  const resolvedLoaded = loco.loadedArm ? resolveArmSide(loco.loadedArm, facing) : undefined;
  const loadedL =
    resolvedLoaded === 'L' ||
    (extra.heldPropL !== undefined && extra.heldPropL.gripState !== 'releasing');
  const loadedR =
    resolvedLoaded === 'R' ||
    (extra.heldPropR !== undefined && extra.heldPropR.gripState !== 'releasing');

  const nearIsL = facing === 1;
  const nearLoaded = nearIsL ? loadedL : loadedR;
  const farLoaded = nearIsL ? loadedR : loadedL;

  const nearArm: Limb = nearLoaded
    ? { a: 5 - 4.5 * s, b: 8 + 3 * Math.abs(s) }
    : freeNearArm;
  const farArm: Limb = farLoaded
    ? { a: 5 + 4.5 * s, b: 8 + 3 * Math.abs(s) }
    : freeFarArm;

  const legL = nearIsL ? nearLeg : farLeg;
  const legR = nearIsL ? farLeg : nearLeg;
  const armL = nearIsL ? nearArm : farArm;
  const armR = nearIsL ? farArm : nearArm;

  const heldPropL =
    extra.heldPropL ?? (resolvedLoaded === 'L' ? loco.heldProp : undefined);
  const heldPropR =
    extra.heldPropR ?? (resolvedLoaded === 'R' ? loco.heldProp : undefined);

  return {
    ...basePose,
    x,
    y: groundY - LEG_LEN * scale - lift,
    groundY,
    scale,
    facing,
    yaw: facing * 0.85,
    tilt: 5 * facing,
    headTilt: 1.4 * Math.sin(phase * 2),
    sway: 8 * Math.sin(phase + 0.6) * facing,
    legL,
    legR,
    armL,
    armR,
    handL: loadedL ? 'grip' : basePose.handL,
    handR: loadedR ? 'grip' : basePose.handR,
    heldPropL,
    heldPropR,
    ...definedOnly(extra),
  };
};

/**
 * Ground-locked run pose with exact left/right mirrored contra-lateral arm drive,
 * strong forward elbow flexion, and weighted loaded-arm damping when sprinting with a prop.
 */
export const runPose = (
  x: number,
  groundY: number,
  scale = 0.85,
  facing: 1 | -1 = 1,
  extra: Partial<Pose> = {},
  stridePixels = 132,
  loco: LocomotionOptions = {},
): Pose => {
  const effectiveStride = loco.stridePixels ?? stridePixels;
  const phase = ((x * facing) / (effectiveStride * scale)) * Math.PI + (loco.phaseOffset ?? 0);
  const s = Math.sin(phase);
  const lift = Math.abs(Math.cos(phase)) * 11 * scale;

  const nearLeg: Limb = {
    a: 42 * s,
    b: -Math.max(0, 56 * Math.sin(phase + 1.15)),
  };
  const farLeg: Limb = {
    a: -42 * s,
    b: -Math.max(0, 56 * Math.sin(phase + 1.15 + Math.PI)),
  };
  const freeNearArm: Limb = {
    a: -42 * s,
    b: 48 + 20 * Math.max(0, -s),
  };
  const freeFarArm: Limb = {
    a: 42 * s,
    b: 48 + 20 * Math.max(0, s),
  };

  const resolvedLoaded = loco.loadedArm ? resolveArmSide(loco.loadedArm, facing) : undefined;
  const loadedL =
    resolvedLoaded === 'L' ||
    (extra.heldPropL !== undefined && extra.heldPropL.gripState !== 'releasing');
  const loadedR =
    resolvedLoaded === 'R' ||
    (extra.heldPropR !== undefined && extra.heldPropR.gripState !== 'releasing');

  const nearIsL = facing === 1;
  const nearLoaded = nearIsL ? loadedL : loadedR;
  const farLoaded = nearIsL ? loadedR : loadedL;

  const nearArm: Limb = nearLoaded
    ? { a: 10 - 9 * s, b: 14 + 5 * Math.abs(s) }
    : freeNearArm;
  const farArm: Limb = farLoaded
    ? { a: 10 + 9 * s, b: 14 + 5 * Math.abs(s) }
    : freeFarArm;

  const legL = nearIsL ? nearLeg : farLeg;
  const legR = nearIsL ? farLeg : nearLeg;
  const armL = nearIsL ? nearArm : farArm;
  const armR = nearIsL ? farArm : nearArm;

  const heldPropL =
    extra.heldPropL ?? (resolvedLoaded === 'L' ? loco.heldProp : undefined);
  const heldPropR =
    extra.heldPropR ?? (resolvedLoaded === 'R' ? loco.heldProp : undefined);

  return {
    ...basePose,
    x,
    y: groundY - LEG_LEN * scale - lift,
    groundY,
    scale,
    facing,
    yaw: facing * 0.92,
    tilt: 14 * facing,
    headTilt: -4 * facing,
    sway: 14 * Math.sin(phase + 0.5) * facing,
    legL,
    legR,
    armL,
    armR,
    handL: loadedL ? 'grip' : basePose.handL,
    handR: loadedR ? 'grip' : basePose.handR,
    heldPropL,
    heldPropR,
    ...definedOnly(extra),
  };
};

export type AnimationState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'turn'
  | 'stop'
  | 'talk'
  | 'point'
  | 'react'
  | 'holdProp';

/**
 * Shared animation state builder covering all 9 core AmberFrame states across
 * all 52 characters and both facing directions (used by Cast & Rig Tester and visual QA).
 */
export const buildAnimationStatePose = (opts: {
  state: AnimationState;
  facing: 1 | -1;
  phase: number; // 0..1 continuous cycle
  x?: number;
  groundY?: number;
  scale?: number;
  prop?: HeldPropKind | 'none';
  gripState?: 'gripping' | 'releasing';
  armSlot?: 'near' | 'far';
  hasWatch?: boolean;
  bloodHand?: 'L' | 'R' | 'both';
}): { pose: Pose; loadedSide: 'L' | 'R' | null } => {
  const {
    state,
    facing,
    phase,
    x = 460,
    groundY = 368,
    scale = 0.9,
    prop = 'none',
    gripState = 'gripping',
    armSlot = 'near',
    hasWatch = false,
    bloodHand,
  } = opts;

  const effectiveProp: HeldPropKind | 'none' =
    state === 'holdProp' && prop === 'none' ? 'silverBriefcase' : prop;
  const loadedSide: 'L' | 'R' | null =
    effectiveProp === 'none' ? null : resolveArmSide(armSlot, facing);

  const heldProp: HeldProp | undefined =
    effectiveProp !== 'none'
      ? {
          kind: effectiveProp,
          gripState,
          scale: effectiveProp === 'silverBriefcase' ? 0.94 : 1.0,
          glow: effectiveProp === 'silverBriefcase' ? 0.92 : 0,
          gravityAligned: effectiveProp === 'silverBriefcase',
        }
      : undefined;

  const attachPropFields = (side: 'L' | 'R' | null): Partial<Pose> =>
    side
      ? {
          handL: side === 'L' ? (gripState === 'gripping' ? 'grip' : 'open') : 'open',
          handR: side === 'R' ? (gripState === 'gripping' ? 'grip' : 'open') : 'open',
          heldPropL: side === 'L' ? heldProp : undefined,
          heldPropR: side === 'R' ? heldProp : undefined,
        }
      : { handL: 'open', handR: 'open', heldPropL: undefined, heldPropR: undefined };

  if (state === 'walk') {
    const travelX = facing === 1 ? lerp(170, 750, phase) : lerp(750, 170, phase);
    const pose = walkPose(
      travelX,
      groundY,
      scale,
      facing,
      {
        expr: 'determined',
        hasWatch,
        bloodHand,
        ...attachPropFields(loadedSide),
      },
      108,
      0,
      loadedSide && heldProp ? { loadedArm: loadedSide, heldProp } : {},
    );
    return { pose, loadedSide };
  }

  if (state === 'run') {
    const travelX = facing === 1 ? lerp(150, 770, phase) : lerp(770, 150, phase);
    const pose = runPose(
      travelX,
      groundY,
      scale,
      facing,
      {
        expr: 'determined',
        hasWatch,
        bloodHand,
        ...attachPropFields(loadedSide),
      },
      132,
      loadedSide && heldProp ? { loadedArm: loadedSide, heldProp } : {},
    );
    return { pose, loadedSide };
  }

  if (state === 'turn') {
    const yaw = lerp(-0.85 * facing, 0.85 * facing, phase);
    const curFacing: 1 | -1 = yaw >= 0 ? 1 : -1;
    const activeSide: 'L' | 'R' | null =
      effectiveProp === 'none' ? null : resolveArmSide(armSlot, curFacing);
    const nearS = resolveArmSide('near', curFacing);
    const pose: Pose = {
      ...basePose,
      x,
      y: groundY - LEG_LEN * scale,
      groundY,
      scale,
      facing: curFacing,
      yaw,
      look: clamp(yaw * 0.9, -0.8, 0.8),
      armL: nearS === 'L' ? { a: 6, b: 14 } : { a: -6, b: 12 },
      armR: nearS === 'R' ? { a: 6, b: 14 } : { a: -6, b: 12 },
      ...attachPropFields(activeSide),
      expr: 'neutral',
      hasWatch,
      bloodHand,
    };
    return { pose, loadedSide: activeSide };
  }

  if (state === 'stop') {
    const moveP = clamp(phase / 0.55);
    const settleP = clamp((phase - 0.55) / 0.45);
    const travelX = facing === 1 ? lerp(280, 480, moveP) : lerp(640, 440, moveP);
    if (phase < 0.55) {
      const pose = walkPose(
        travelX,
        groundY,
        scale,
        facing,
        { expr: 'neutral', hasWatch, bloodHand },
        108,
        0,
        loadedSide && heldProp ? { loadedArm: loadedSide, heldProp } : {},
      );
      return { pose, loadedSide };
    }
    const nearS = resolveArmSide('near', facing);
    const pose: Pose = {
      ...basePose,
      x: travelX,
      y: groundY - LEG_LEN * scale,
      groundY,
      scale,
      facing,
      yaw: facing * 0.62,
      tilt: lerp(4 * facing, 0, settleP),
      armL: loadedSide === 'L' ? { a: lerp(12, 6, settleP), b: 14 } : nearS === 'L' ? { a: -6, b: 12 } : { a: 8, b: 12 },
      armR: loadedSide === 'R' ? { a: lerp(12, 6, settleP), b: 14 } : nearS === 'R' ? { a: -6, b: 12 } : { a: 8, b: 12 },
      ...attachPropFields(loadedSide),
      expr: 'neutral',
      hasWatch,
      bloodHand,
    };
    return { pose, loadedSide };
  }

  if (state === 'talk') {
    const gesture = Math.sin(phase * Math.PI * 2);
    const nearS = resolveArmSide('near', facing);
    const talkNear: Limb = { a: 28 + gesture * 12, b: 56 + gesture * 14 };
    const talkFar: Limb = { a: 12 - gesture * 6, b: 28 };
    const pose: Pose = {
      ...basePose,
      x,
      y: groundY - LEG_LEN * scale,
      groundY,
      scale,
      facing,
      yaw: facing * 0.64,
      headTilt: gesture * 4 * facing,
      breathOffset: Math.sin(phase * Math.PI * 2) * 1.8,
      armL: loadedSide === 'L' ? { a: 8, b: 14 } : nearS === 'L' ? talkNear : talkFar,
      armR: loadedSide === 'R' ? { a: 8, b: 14 } : nearS === 'R' ? talkNear : talkFar,
      ...attachPropFields(loadedSide),
      expr: 'determined',
      mouthOpen: 0.25 + 0.55 * Math.abs(Math.sin(phase * Math.PI * 4)),
      hasWatch,
      bloodHand,
    };
    return { pose, loadedSide };
  }

  if (state === 'point') {
    const nearS = resolveArmSide('near', facing);
    const pointArm: Limb = { a: 74 + Math.sin(phase * Math.PI * 2) * 4, b: 18 };
    const restArm: Limb = { a: -10, b: 16 };
    const pose: Pose = {
      ...basePose,
      x,
      y: groundY - LEG_LEN * scale,
      groundY,
      scale,
      facing,
      yaw: facing * 0.72,
      tilt: 5 * facing,
      armL: nearS === 'L' ? pointArm : loadedSide === 'L' ? { a: 6, b: 14 } : restArm,
      armR: nearS === 'R' ? pointArm : loadedSide === 'R' ? { a: 6, b: 14 } : restArm,
      handL: nearS === 'L' ? 'point' : loadedSide === 'L' ? (gripState === 'gripping' ? 'grip' : 'open') : 'open',
      handR: nearS === 'R' ? 'point' : loadedSide === 'R' ? (gripState === 'gripping' ? 'grip' : 'open') : 'open',
      heldPropL: loadedSide === 'L' && nearS !== 'L' ? heldProp : undefined,
      heldPropR: loadedSide === 'R' && nearS !== 'R' ? heldProp : undefined,
      expr: 'determined',
      hasWatch,
      bloodHand,
    };
    return { pose, loadedSide: loadedSide !== nearS ? loadedSide : null };
  }

  if (state === 'react') {
    const jolt = Math.sin(phase * Math.PI * 2);
    const nearS = resolveArmSide('near', facing);
    const nearReact: Limb = { a: 46 + jolt * 10, b: 78 + jolt * 10 };
    const farReact: Limb = { a: 54 - jolt * 8, b: 72 };
    const pose: Pose = {
      ...basePose,
      x,
      y: groundY - LEG_LEN * scale - Math.max(0, jolt) * 4,
      groundY,
      scale,
      facing,
      yaw: facing * 0.62,
      tilt: -8 * facing,
      headTilt: -5 * facing,
      legL: { a: nearS === 'L' ? -10 : 12, b: -6 },
      legR: { a: nearS === 'R' ? -10 : 12, b: -6 },
      armL: loadedSide === 'L' ? { a: 18, b: 22 } : nearS === 'L' ? nearReact : farReact,
      armR: loadedSide === 'R' ? { a: 18, b: 22 } : nearS === 'R' ? nearReact : farReact,
      ...attachPropFields(loadedSide),
      expr: 'shock',
      hasWatch,
      bloodHand,
    };
    return { pose, loadedSide };
  }

  // 'idle' or 'holdProp'
  const nearS = resolveArmSide('near', facing);
  const holdRaised =
    effectiveProp === 'phone' || effectiveProp === 'radio' || effectiveProp === 'mug' || effectiveProp === 'accessCard';
  const loadedIdleArm: Limb = holdRaised
    ? { a: 34, b: 64 }
    : { a: 6, b: 12 };
  const pose: Pose = {
    ...basePose,
    x,
    y: groundY - LEG_LEN * scale,
    groundY,
    scale,
    facing,
    yaw: facing * 0.62,
    breathOffset: Math.sin(phase * Math.PI * 2) * 2.2,
    armL: loadedSide === 'L' ? loadedIdleArm : nearS === 'L' ? { a: -6, b: 12 } : { a: 8, b: 12 },
    armR: loadedSide === 'R' ? loadedIdleArm : nearS === 'R' ? { a: -6, b: 12 } : { a: 8, b: 12 },
    ...attachPropFields(loadedSide),
    expr: 'neutral',
    hasWatch,
    bloodHand,
  };
  return { pose, loadedSide };
};

/**
 * Character face with rich trait diversity & strict lip-sync gate:
 * - Distinct eye shapes, sizes, spacing, brow shapes, noses, mouth proportions, facial details,
 *   facial hair, and character glasses driven by `CharacterIdentity`.
 * - When `mouthOpen` is 0/undefined (all off-screen narration), mouth stays strictly static for the expression.
 * - When `mouthOpen > 0` (recorded character dialogue ONLY), mouth articulates naturally.
 */
export const Face: React.FC<{
  expr: Expr;
  blink: number;
  look: number;
  yaw: number;
  ink: string;
  mouthOpen?: number;
  hasScar?: boolean;
  glasses?: number;
  identity?: CharacterIdentity;
  skinShade?: string;
  hairColor?: string;
  line?: string;
}> = ({
  expr,
  blink,
  look,
  yaw,
  ink,
  mouthOpen = 0,
  hasScar = false,
  glasses = 0,
  identity,
  skinShade = '#CBB7A2',
  hairColor = '#1E1B24',
  line = '#111018',
}) => {
  const eyeY = HEAD.y - 6;
  const ay = Math.abs(yaw);
  const farSide = -Math.sign(yaw);
  const farHidden = ay > 0.72;
  const ex = clamp(look, -1, 1) * 5;
  const open = 1 - clamp(blink);

  const eyeShape = identity?.eyeShape ?? 'oval';
  const eyeScale = identity?.eyeSize ?? 1.0;
  const spacingX = 21 * (identity?.eyeSpacing ?? 1.0);
  const browStyle = identity?.browStyle ?? 'medium';
  const noseStyle = identity?.noseStyle ?? 'subtle';
  const mouthStyle = identity?.mouthStyle ?? 'classic';
  const facialDetail = identity?.facialDetail ?? (hasScar ? 'browScar' : 'none');
  const facialHair = identity?.facialHair ?? 'none';
  const accessory = identity?.accessory ?? 'none';

  const renderEye = (cx: number) => {
    if (farHidden && Math.sign(cx) === farSide) return null;
    if (expr === 'dizzy') {
      return (
        <g stroke={ink} strokeWidth={4} fill="none" strokeLinecap="round">
          <path d={`M ${cx - 8} ${eyeY - 8} L ${cx + 8} ${eyeY + 8} M ${cx + 8} ${eyeY - 8} L ${cx - 8} ${eyeY + 8}`} />
        </g>
      );
    }
    if (blink >= 0.92) {
      return (
        <path
          d={`M ${cx - 11 * eyeScale} ${eyeY + 1} Q ${cx} ${eyeY + 7} ${cx + 11 * eyeScale} ${eyeY + 1}`}
          stroke={ink}
          strokeWidth={4.2}
          fill="none"
          strokeLinecap="round"
        />
      );
    }
    const big = expr === 'shock' || expr === 'oops';
    const narrowExpr = expr === 'determined' || expr === 'strain' || expr === 'tired' || expr === 'smug' || expr === 'cool';

    let rx = (big ? 10.2 : 7.0) * eyeScale;
    let ry = (big ? 12.2 : narrowExpr ? 7.0 : 9.2) * open * eyeScale;
    let yOffset = narrowExpr ? 2 : 0;

    if (eyeShape === 'round') {
      rx *= 1.1;
      ry *= 1.12;
    } else if (eyeShape === 'narrow') {
      rx *= 1.08;
      ry *= 0.72;
      yOffset += 1.5;
    } else if (eyeShape === 'almond') {
      rx *= 1.14;
      ry *= 0.86;
    } else if (eyeShape === 'hooded') {
      rx *= 1.02;
      ry *= 0.82;
      yOffset += 1.5;
    } else if (eyeShape === 'wide') {
      rx *= 1.12;
      ry *= 1.08;
    }

    const eyeCy = eyeY + yOffset;
    const isAlmond = eyeShape === 'almond' && !big;

    return (
      <g>
        {isAlmond ? (
          <path
            d={`M ${cx + ex - rx * 1.15} ${eyeCy + 1} Q ${cx + ex} ${eyeCy - ry * 1.35} ${cx + ex + rx * 1.15} ${eyeCy} Q ${cx + ex} ${eyeCy + ry * 1.15} ${cx + ex - rx * 1.15} ${eyeCy + 1} Z`}
            fill={ink}
          />
        ) : (
          <ellipse cx={cx + ex} cy={eyeCy} rx={rx} ry={Math.max(1.8, ry)} fill={ink} />
        )}

        {/* Crisp upper lash/lid accent for almond & hooded eyes */}
        {eyeShape === 'almond' ? (
          <path
            d={`M ${cx - rx * 1.2} ${eyeCy} Q ${cx} ${eyeCy - ry * 1.45} ${cx + rx * 1.35} ${eyeCy - 2}`}
            stroke={ink}
            strokeWidth={2.6}
            fill="none"
            strokeLinecap="round"
          />
        ) : null}
        {eyeShape === 'hooded' ? (
          <path
            d={`M ${cx - rx * 1.15} ${eyeCy - ry - 2} Q ${cx} ${eyeCy - ry - 5} ${cx + rx * 1.15} ${eyeCy - ry - 1}`}
            stroke={ink}
            strokeWidth={2.4}
            fill="none"
            strokeLinecap="round"
            opacity={0.78}
          />
        ) : null}

        {open > 0.45 ? (
          <circle
            cx={cx + ex + (big ? 3.2 : 2.1)}
            cy={eyeCy - (big ? 4 : Math.min(3.5, ry * 0.32))}
            r={big ? 3.1 : eyeShape === 'round' || eyeShape === 'wide' ? 2.5 : 1.9}
            fill="#FFFFFF"
            opacity={big ? 0.95 : 0.78}
          />
        ) : null}
        {expr === 'tired' || expr === 'sad' ? (
          <path
            d={`M ${cx - 10} ${eyeY + 13} Q ${cx} ${eyeY + 18} ${cx + 10} ${eyeY + 13}`}
            stroke="#7A6A82"
            strokeWidth={3}
            fill="none"
            strokeLinecap="round"
            opacity={0.68}
          />
        ) : null}
      </g>
    );
  };

  // Distinct brow thickness & baseline arch modulated by character browStyle
  const browWidth =
    browStyle === 'bushy'
      ? 6.6
      : browStyle === 'thick'
        ? 5.8
        : browStyle === 'thin'
          ? 2.8
          : browStyle === 'arched'
            ? 3.4
            : 4.4;
  const browLift = browStyle === 'arched' ? -3 : browStyle === 'bushy' ? 2 : 0;
  const lx1 = -(spacingX + 9);
  const lx2 = -(spacingX - 9);
  const rx1 = spacingX - 9;
  const rx2 = spacingX + 9;
  const by0 = eyeY - 19 + browLift;

  const neutralBrowPath =
    browStyle === 'arched'
      ? `M ${lx1} ${by0 + 1} Q ${-spacingX} ${by0 - 7} ${lx2} ${by0} M ${rx1} ${by0} Q ${spacingX} ${by0 - 7} ${rx2} ${by0 + 1}`
      : browStyle === 'angled'
        ? `M ${lx1} ${by0 - 2} L ${lx2} ${by0 + 2} M ${rx1} ${by0 + 2} L ${rx2} ${by0 - 2}`
        : browStyle === 'bushy'
          ? `M ${lx1 - 2} ${by0} Q ${-spacingX} ${by0 - 3} ${lx2 + 1} ${by0 + 1} M ${rx1 - 1} ${by0 + 1} Q ${spacingX} ${by0 - 3} ${rx2 + 2} ${by0}`
          : `M ${lx1} ${by0} L ${lx2} ${by0} M ${rx1} ${by0} L ${rx2} ${by0}`;

  const brows: Record<Expr, string> = {
    neutral: neutralBrowPath,
    happy: `M ${lx1} ${by0 - 3} Q ${-spacingX} ${by0 - 9} ${lx2} ${by0 - 3} M ${rx1} ${by0 - 3} Q ${spacingX} ${by0 - 9} ${rx2} ${by0 - 3}`,
    calmSmile: `M ${lx1} ${by0 - 2} Q ${-spacingX} ${by0 - 6} ${lx2} ${by0 - 1} M ${rx1} ${by0 - 1} Q ${spacingX} ${by0 - 6} ${rx2} ${by0 - 2}`,
    smug: `M ${lx1} ${by0 - 1} L ${lx2} ${by0 + 2} M ${rx1} ${by0 - 6} Q ${spacingX} ${by0 - 11} ${rx2} ${by0 - 4}`,
    cool: `M ${lx1} ${by0 - 2} L ${lx2} ${by0 - 2} M ${rx1} ${by0 - 2} L ${rx2} ${by0 - 2}`,
    shock: `M ${lx1 - 2} ${by0 - 9} Q ${-spacingX} ${by0 - 17} ${lx2 + 2} ${by0 - 9} M ${rx1 - 2} ${by0 - 9} Q ${spacingX} ${by0 - 17} ${rx2 + 2} ${by0 - 9}`,
    oops: `M ${lx1 - 2} ${by0 - 6} Q ${-spacingX} ${by0 - 13} ${lx2 + 2} ${by0 - 5} M ${rx1 - 2} ${by0 - 5} Q ${spacingX} ${by0 - 13} ${rx2 + 2} ${by0 - 6}`,
    dizzy: `M ${lx1} ${by0 - 5} Q ${-spacingX} ${by0 + 1} ${lx2} ${by0 - 5} M ${rx1} ${by0 - 5} Q ${spacingX} ${by0 + 1} ${rx2} ${by0 - 5}`,
    worried: `M ${lx1 - 2} ${by0 + 3} L ${lx2 + 1} ${by0 - 6} M ${rx1 - 1} ${by0 - 6} L ${rx2 + 2} ${by0 + 3}`,
    sad: `M ${lx1 - 1} ${by0 + 4} Q ${-spacingX} ${by0 - 3} ${lx2 + 1} ${by0 - 5} M ${rx1 - 1} ${by0 - 5} Q ${spacingX} ${by0 - 3} ${rx2 + 1} ${by0 + 4}`,
    determined: `M ${lx1 - 2} ${by0 - 5} L ${lx2 + 2} ${by0 + 4} M ${rx1 - 2} ${by0 + 4} L ${rx2 + 2} ${by0 - 5}`,
    strain: `M ${lx1 - 2} ${by0 - 4} L ${lx2 + 2} ${by0 + 6} M ${rx1 - 2} ${by0 + 6} L ${rx2 + 2} ${by0 - 4}`,
    tired: `M ${lx1 - 1} ${by0 + 2} Q ${-spacingX} ${by0 - 1} ${lx2 + 1} ${by0 + 1} M ${rx1 - 1} ${by0 + 1} Q ${spacingX} ${by0 - 1} ${rx2 + 1} ${by0 + 2}`,
  };

  const mY = HEAD.y + 29;
  const mouthWScale =
    mouthStyle === 'wide' ? 1.24 : mouthStyle === 'small' ? 0.78 : mouthStyle === 'firm' ? 1.06 : 1.0;
  const mouthStroke = mouthStyle === 'full' ? 5.2 : mouthStyle === 'firm' ? 4.8 : 4.3;

  const renderMouth = () => {
    if (mouthOpen > 0.04) {
      const rx = (8 + mouthOpen * 6) * mouthWScale;
      const ry = 3 + mouthOpen * 11;
      return (
        <g>
          <ellipse cx={0} cy={mY + 2} rx={rx} ry={ry} fill={ink} />
          {mouthOpen > 0.35 ? (
            <path
              d={`M ${-rx * 0.6} ${mY - ry * 0.35} Q 0 ${mY - ry * 0.15} ${rx * 0.6} ${mY - ry * 0.35}`}
              stroke="#F4ECDE"
              strokeWidth={2.5}
              fill="none"
              strokeLinecap="round"
            />
          ) : null}
        </g>
      );
    }
    const mw = (v: number) => v * mouthWScale;
    switch (expr) {
      case 'happy':
        return <path d={`M ${-mw(16)} ${mY - 2} Q 0 ${mY + 14} ${mw(16)} ${mY - 2}`} stroke={ink} strokeWidth={mouthStroke} fill="none" strokeLinecap="round" />;
      case 'smug':
      case 'cool':
      case 'calmSmile':
        return <path d={`M ${-mw(13)} ${mY + 1} Q 2 ${mY + 10} ${mw(15)} ${mY - 3}`} stroke={ink} strokeWidth={mouthStroke} fill="none" strokeLinecap="round" />;
      case 'shock':
      case 'oops':
        return <ellipse cx={0} cy={mY + 3} rx={7 * mouthWScale} ry={9.5} fill={ink} />;
      case 'dizzy':
        return <path d={`M ${-mw(14)} ${mY + 2} Q ${-mw(7)} ${mY - 5} 0 ${mY + 2} Q ${mw(7)} ${mY + 9} ${mw(14)} ${mY + 2}`} stroke={ink} strokeWidth={4.2} fill="none" strokeLinecap="round" />;
      case 'worried':
      case 'sad':
        return <path d={`M ${-mw(13)} ${mY + 5} Q 0 ${mY - 3} ${mw(13)} ${mY + 5}`} stroke={ink} strokeWidth={mouthStroke} fill="none" strokeLinecap="round" />;
      case 'determined':
        return <path d={`M ${-mw(12)} ${mY + 2} L ${mw(12)} ${mY + 1}`} stroke={ink} strokeWidth={4.8} fill="none" strokeLinecap="round" />;
      case 'strain':
        return (
          <g>
            <rect x={-mw(15)} y={mY - 4} width={mw(30)} height={11} rx={5} fill={ink} />
            <path d={`M ${-mw(11)} ${mY + 1.5} L ${mw(11)} ${mY + 1.5}`} stroke="#EFE7D8" strokeWidth={2.5} />
          </g>
        );
      case 'tired':
        return <path d={`M ${-mw(10)} ${mY + 4} Q 0 ${mY + 1} ${mw(10)} ${mY + 4}`} stroke={ink} strokeWidth={4.2} fill="none" strokeLinecap="round" />;
      default:
        return mouthStyle === 'firm' ? (
          <path d={`M ${-mw(11)} ${mY + 2} L ${mw(11)} ${mY + 2}`} stroke={ink} strokeWidth={mouthStroke} fill="none" strokeLinecap="round" />
        ) : (
          <g>
            <path d={`M ${-mw(10)} ${mY + 1} Q 0 ${mY + 4.5} ${mw(10)} ${mY + 1}`} stroke={ink} strokeWidth={mouthStroke} fill="none" strokeLinecap="round" />
            {mouthStyle === 'full' ? (
              <path d={`M ${-mw(5)} ${mY + 7} Q 0 ${mY + 9} ${mw(5)} ${mY + 7}`} stroke={skinShade} strokeWidth={2.6} fill="none" strokeLinecap="round" />
            ) : null}
          </g>
        );
    }
  };

  return (
    <g transform={`translate(${clamp(yaw, -1, 1) * 26} 0) scale(${1 - 0.25 * ay} 1)`}>
      {renderFacialHair(facialHair, hairColor, line, mY)}
      {renderEye(-spacingX)}
      {renderEye(spacingX)}
      <path d={brows[expr]} stroke={ink} strokeWidth={browWidth} fill="none" strokeLinecap="round" />
      {renderNose(noseStyle, eyeY, mY, yaw, ink, skinShade)}
      {renderFacialDetail(facialDetail, eyeY, mY, spacingX, ink, skinShade)}
      {hasScar && facialDetail !== 'browScar' ? (
        <path
          d={`M ${spacingX - 5} ${eyeY - 33} L ${spacingX + 2} ${eyeY - 19}`}
          stroke="#9B4D47"
          strokeWidth={3.2}
          strokeLinecap="round"
        />
      ) : null}
      {glasses <= 0.05 ? renderCharacterGlasses(accessory, eyeY, spacingX, line) : null}
      {glasses > 0.05 ? (
        <g transform={`translate(0 ${lerp(-28, 0, clamp(glasses))})`} opacity={clamp(glasses * 1.4)}>
          <rect x={-42} y={eyeY - 13} width={36} height={24} rx={6} fill="#141420" stroke="#08080D" strokeWidth={3} />
          <rect x={6} y={eyeY - 13} width={36} height={24} rx={6} fill="#141420" stroke="#08080D" strokeWidth={3} />
          <line x1={-6} y1={eyeY - 4} x2={6} y2={eyeY - 4} stroke="#08080D" strokeWidth={4} />
          <path d={`M -34 ${eyeY - 9} L -20 ${eyeY - 9} L -34 ${eyeY + 5} Z`} fill="#FFFFFF" opacity={0.28} />
          <path d={`M 14 ${eyeY - 9} L 28 ${eyeY - 9} L 14 ${eyeY + 5} Z`} fill="#FFFFFF" opacity={0.28} />
        </g>
      ) : null}
      {renderMouth()}
    </g>
  );
};

/**
 * Renders a held prop anchored with its handle / grip point directly at `(0, 0)`
 * so the closing fingers of `Actor` wrap cleanly around it in every pose and camera cut.
 */
const renderSocketProp = (prop: HeldProp, facing: 1 | -1, counterRotDeg: number, sway: number) => {
  const sc = prop.scale ?? 1;
  const glow = prop.glow ?? 0.85;
  const ink = '#111018';

  if (prop.kind === 'silverBriefcase') {
    // Gravity-hanging heavy silver briefcase: handle top bar sits at (0, 0), case hangs cleanly below!
    const hangTilt = counterRotDeg + clamp(sway * 0.35, -7, 7);
    return (
      <g transform={`rotate(${hangTilt}) scale(${sc})`}>
        {glow > 0 ? <circle cx={0} cy={46} r={62} fill="url(#afBlue)" opacity={0.38 * glow} /> : null}
        {/* Handle bar sits right inside the hand grip (y = 0) */}
        <path
          d="M -18 14 L -18 2 Q 0 -3 18 2 L 18 14"
          fill="none"
          stroke={ink}
          strokeWidth={9}
          strokeLinecap="round"
        />
        <path
          d="M -18 14 L -18 2 Q 0 -3 18 2 L 18 14"
          fill="none"
          stroke="#B0B9CA"
          strokeWidth={4.5}
          strokeLinecap="round"
        />
        {/* Main brushed-silver case body hanging directly from handle */}
        <rect x={-46} y={12} width={92} height={60} rx={7} fill="#A9B2C2" stroke={ink} strokeWidth={4} />
        <rect x={-40} y={18} width={80} height={48} rx={4} fill="#8892A6" />
        {/* Edge bevel highlight */}
        <line x1={-38} y1={21} x2={38} y2={21} stroke="#DCE3F0" strokeWidth={2.2} opacity={0.65} />
        {/* Cobalt glowing seam */}
        <line x1={-41} y1={42} x2={41} y2={42} stroke="#72CCFF" strokeWidth={4} opacity={glow} />
        {/* Corner latches */}
        <rect x={-28} y={12} width={10} height={8} fill="#D9E0EC" stroke={ink} strokeWidth={2} />
        <rect x={18} y={12} width={10} height={8} fill="#D9E0EC" stroke={ink} strokeWidth={2} />
      </g>
    );
  }

  if (prop.kind === 'phone') {
    return (
      <g transform={`rotate(${counterRotDeg * 0.35 - facing * 8}) scale(${sc})`}>
        <rect x={-11} y={-22} width={22} height={38} rx={4} fill="#141622" stroke={ink} strokeWidth={3} />
        <rect x={-8} y={-18} width={16} height={28} rx={2} fill="#C8E4FF" opacity={0.9} />
      </g>
    );
  }

  if (prop.kind === 'mug') {
    // Handle loop sits directly at (0, 0) inside the closed gripping fingers; mug body extends forward!
    const hangTilt = counterRotDeg * 0.85;
    return (
      <g transform={`rotate(${hangTilt}) scale(${sc})`}>
        {/* Handle anchored directly at (0, 0) */}
        <path
          d={`M ${facing * 6} -9 Q ${-facing * 6} -9 ${-facing * 6} 1 Q ${-facing * 6} 11 ${facing * 6} 11`}
          fill="none"
          stroke={ink}
          strokeWidth={8.5}
          strokeLinecap="round"
        />
        <path
          d={`M ${facing * 6} -9 Q ${-facing * 6} -9 ${-facing * 6} 1 Q ${-facing * 6} 11 ${facing * 6} 11`}
          fill="none"
          stroke="#EAE2D3"
          strokeWidth={4.5}
          strokeLinecap="round"
        />
        {/* Ceramic mug body attached cleanly to handle */}
        <rect x={facing === 1 ? 4 : -32} y={-16} width={28} height={34} rx={4} fill="#F2E9D8" stroke={ink} strokeWidth={3.5} />
        <ellipse cx={facing * 18} cy={-16} rx={14} ry={4.5} fill="#4B2E1E" stroke={ink} strokeWidth={2.5} />
      </g>
    );
  }

  if (prop.kind === 'accessCard') {
    return (
      <g transform={`rotate(${counterRotDeg * 0.4}) scale(${sc})`}>
        <rect x={-18} y={-12} width={36} height={24} rx={3} fill="#F4ECDE" stroke={ink} strokeWidth={3} />
        <rect x={-13} y={-6} width={26} height={5} fill="#F5A64A" />
      </g>
    );
  }

  if (prop.kind === 'radio') {
    return (
      <g transform={`rotate(${counterRotDeg * 0.4}) scale(${sc})`}>
        <line x1={facing * 6} y1={-16} x2={facing * 8} y2={-44} stroke="#9EA6B8" strokeWidth={3.5} strokeLinecap="round" />
        <rect x={-12} y={-18} width={24} height={38} rx={5} fill="#1C1F2B" stroke={ink} strokeWidth={3.5} />
        <rect x={-7} y={-12} width={14} height={10} rx={2} fill="#3A4254" />
        <circle cx={0} cy={6} r={3.5} fill="#3FD68B" />
      </g>
    );
  }

  if (prop.kind === 'breadLoaf') {
    // Rustic warm Beirut hearth bread loaf nestled securely inside closed hand grip
    return (
      <g transform={`rotate(${counterRotDeg * 0.65}) scale(${sc})`}>
        <ellipse cx={facing * 4} cy={-2} rx={36} ry={17} fill="#B87A3C" stroke={ink} strokeWidth={3.6} />
        <path
          d="M -28 -4 Q 0 -17 28 -4 Q 24 10 -24 10 Z"
          fill="#D49652"
          opacity={0.78}
        />
        <path d="M -16 -9 Q -10 0 -14 7 M 0 -11 Q 6 -1 2 8 M 15 -9 Q 20 0 16 6" stroke="#7A491D" strokeWidth={2.5} strokeLinecap="round" fill="none" />
        {/* Warm flour dusting */}
        <ellipse cx={-6} cy={-8} rx={12} ry={3.5} fill="#F3E5C8" opacity={0.35} />
      </g>
    );
  }

  if (prop.kind === 'letter') {
    // Folded cream archival letter with ink address lines
    return (
      <g transform={`rotate(${counterRotDeg * 0.45 - facing * 10}) scale(${sc})`}>
        <rect x={-19} y={-24} width={38} height={28} rx={2} fill="#EFE2C4" stroke={ink} strokeWidth={3} />
        <path d="M -19 -24 L 0 -10 L 19 -24" fill="none" stroke="#9C8461" strokeWidth={2.2} />
        <line x1={-12} y1={-4} x2={12} y2={-4} stroke="#5E4D3A" strokeWidth={2} opacity={0.7} />
        <line x1={-8} y1={1} x2={8} y2={1} stroke="#5E4D3A" strokeWidth={1.6} opacity={0.55} />
      </g>
    );
  }

  if (prop.kind === 'notebook') {
    // Maryam's stitched school notebook
    return (
      <g transform={`rotate(${counterRotDeg * 0.45}) scale(${sc})`}>
        <rect x={-16} y={-22} width={32} height={40} rx={3} fill="#6E4E3B" stroke={ink} strokeWidth={3.2} />
        <rect x={-11} y={-18} width={23} height={32} rx={1} fill="#F2E6CC" />
        <line x1={-7} y1={-10} x2={9} y2={-10} stroke="#8B7D6B" strokeWidth={1.6} />
        <line x1={-7} y1={-3} x2={9} y2={-3} stroke="#8B7D6B" strokeWidth={1.6} />
        <line x1={-7} y1={4} x2={5} y2={4} stroke="#8B7D6B" strokeWidth={1.6} />
      </g>
    );
  }

  if (prop.kind === 'canteen') {
    // WWI felt-wrapped field water canteen hanging cleanly from strap grip at (0, 0)
    const hangTilt = counterRotDeg + clamp(sway * 0.3, -6, 6);
    return (
      <g transform={`rotate(${hangTilt}) scale(${sc})`}>
        <rect x={-5} y={-3} width={10} height={11} rx={2} fill="#5C5346" stroke={ink} strokeWidth={2.5} />
        <ellipse cx={0} cy={22} rx={18} ry={21} fill="#7B6B54" stroke={ink} strokeWidth={3.4} />
        <path d="M -13 10 L 13 34 M 13 10 L -13 34" stroke="#4D4234" strokeWidth={3} opacity={0.75} />
        <ellipse cx={-5} cy={17} rx={4} ry={8} fill="#96856C" opacity={0.35} />
      </g>
    );
  }

  if (prop.kind === 'leadType') {
    // Single metallic lead letterpress slug held between fingers
    return (
      <g transform={`rotate(${counterRotDeg * 0.35}) scale(${sc})`}>
        <rect x={-6} y={-12} width={12} height={24} rx={1.5} fill="#8D93A0" stroke={ink} strokeWidth={2.4} />
        <rect x={-4} y={-10} width={8} height={6} fill="#C6CCD8" />
      </g>
    );
  }

  if (prop.kind === 'crutch') {
    // Wooden hospital recovery cane / crutch planted down from hand grip
    const plumb = counterRotDeg;
    return (
      <g transform={`rotate(${plumb}) scale(${sc})`}>
        <rect x={-14} y={-6} width={28} height={9} rx={4} fill="#6E4E34" stroke={ink} strokeWidth={3} />
        <line x1={0} y1={3} x2={facing * 6} y2={155} stroke={ink} strokeWidth={11} strokeLinecap="round" />
        <line x1={0} y1={3} x2={facing * 6} y2={155} stroke="#8B6443" strokeWidth={6} strokeLinecap="round" />
        <rect x={facing * 6 - 5} y={149} width={10} height={8} rx={2} fill="#2A2730" />
      </g>
    );
  }

  // ironKey
  return (
    <g transform={`rotate(${counterRotDeg * 0.5}) scale(${sc})`}>
      <circle cx={0} cy={-4} r={11} fill="none" stroke="#C8D2E3" strokeWidth={5} />
      <rect x={-4} y={6} width={8} height={28} rx={2} fill="#C8D2E3" stroke={ink} strokeWidth={2.5} />
      <rect x={facing === 1 ? 4 : -13} y={22} width={9} height={5} fill="#C8D2E3" stroke={ink} strokeWidth={2} />
    </g>
  );
};

/**
 * Shared AmberFrame Character Rig:
 * - Clean dark ink outlines (#111018), ZERO stray yellow edge/selection halos
 * - Physically accurate near/far arm & leg depth layering across yaw ∈ [-1, 1]
 * - Unified directional kinematics & exact mirrored left/right contra-lateral locomotion
 * - Hand-socket prop attachment with palm behind handle & closed fingers over handle
 * - Anatomically mirrored thumbs in front, 3/4, and profile views
 * - Scalp-anchored hair across full head yaw & ground-locked contact shadows
 */
export const Actor: React.FC<{
  pose: Pose;
  look?: Look;
  shadow?: number;
  opacity?: number;
  debugGuides?: boolean;
  /** Renders character as pure solid silhouette (for Cast Sheet silhouette audit) */
  silhouette?: boolean;
  /** Optional live CharacterIdentity override (e.g. Cast Sheet customizer preview) */
  identityOverride?: CharacterIdentity;
}> = ({
  pose,
  look = LOOKS.tariq,
  shadow = 1,
  opacity = 1,
  debugGuides = false,
  silhouette = false,
  identityOverride,
}) => {
  const j = joints(pose);
  const L = look;
  const identity: CharacterIdentity =
    identityOverride ??
    (L.id
      ? getEffectiveCharacterIdentity(L.id, L.identity)
      : L.identity ?? getDefaultCharacterIdentity('tariq'));
  const by = pose.breathOffset ?? 0;
  const yw = clamp(pose.yaw, -1, 1);

  const lineCol = silhouette ? '#2E2A3C' : L.line;
  const limbCol = silhouette ? '#0D0C14' : L.limb;
  const shoeCol = silhouette ? '#0D0C14' : L.shoe;
  const handCol = silhouette ? '#0D0C14' : L.hand;
  const palmShadeCol = silhouette ? '#0D0C14' : L.skinShade;

  const limb = (
    o: { root: P; mid: P; end: P },
    w: number,
    limbId: 'armL' | 'armR' | 'legL' | 'legR',
    isLeftArm = false,
  ) => {
    const d = `M ${o.root.x.toFixed(2)} ${o.root.y.toFixed(2)} L ${o.mid.x.toFixed(2)} ${o.mid.y.toFixed(2)} L ${o.end.x.toFixed(2)} ${o.end.y.toFixed(2)}`;
    const wx = lerp(o.mid.x, o.end.x, 0.84);
    const wy = lerp(o.mid.y, o.end.y, 0.84);
    const ang = (Math.atan2(o.end.y - o.mid.y, o.end.x - o.mid.x) * 180) / Math.PI;
    return (
      <g data-limb={limbId}>
        <path
          data-limb-path={limbId}
          d={d}
          stroke={lineCol}
          strokeWidth={w + 7}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d={d} stroke={limbCol} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {isLeftArm && pose.hasWatch && !silhouette ? (
          <g transform={`translate(${wx} ${wy}) rotate(${ang})`}>
            <rect x={-5} y={-8} width={10} height={16} rx={3} fill="#0D0D12" stroke="#111018" strokeWidth={2} />
            <circle cx={0} cy={0} r={2.5} fill={pose.watchColor ?? '#E23B3B'} />
          </g>
        ) : null}
        {(limbId === 'armL' || limbId === 'armR') && L.sleeveThread && !silhouette ? (
          <g data-motif="salem-sleeve-thread" transform={`translate(${wx} ${wy}) rotate(${ang})`}>
            <line x1={-6} y1={-9} x2={6} y2={-9} stroke="#E8D8B0" strokeWidth={2.5} strokeDasharray="3 2" />
            <line x1={-5} y1={-4} x2={7} y2={-4} stroke="#C9A86A" strokeWidth={2.0} strokeDasharray="2.5 2.5" />
            <path d="M 5 -8 Q 13 -3 16 6" fill="none" stroke="#F4E8C6" strokeWidth={2.5} strokeLinecap="round" />
          </g>
        ) : null}
        {(limbId === 'armL' || limbId === 'armR') && L.medicArmband && !silhouette ? (
          (() => {
            const mx = lerp(o.root.x, o.mid.x, 0.48);
            const my = lerp(o.root.y, o.mid.y, 0.48);
            const upperAng = (Math.atan2(o.mid.y - o.root.y, o.mid.x - o.root.x) * 180) / Math.PI;
            return (
              <g data-motif="medic-armband" transform={`translate(${mx} ${my}) rotate(${upperAng})`}>
                <rect x={-9} y={-8} width={18} height={16} rx={3} fill="#E7E0D2" stroke={lineCol} strokeWidth={2.2} />
                <path d="M 2 -4 A 4.4 4.4 0 1 0 2 4 A 3.2 3.2 0 1 1 2 -4 Z" fill="#9E312B" />
              </g>
            );
          })()
        ) : null}
        {limbId === 'legR' && L.legBandage && !silhouette ? (
          (() => {
            const bx = lerp(o.mid.x, o.end.x, 0.34);
            const by2 = lerp(o.mid.y, o.end.y, 0.34);
            const shinAng = (Math.atan2(o.end.y - o.mid.y, o.end.x - o.mid.x) * 180) / Math.PI;
            return (
              <g data-motif="yusuf-leg-bandage" transform={`translate(${bx} ${by2}) rotate(${shinAng})`}>
                <rect x={-18} y={-9.5} width={36} height={19} rx={5} fill="#E4DAC6" stroke={lineCol} strokeWidth={2.5} />
                <line x1={-8} y1={-9} x2={-4} y2={9} stroke="#BEB39D" strokeWidth={2.1} />
                <line x1={5} y1={-9} x2={9} y2={9} stroke="#BEB39D" strokeWidth={2.1} />
                <ellipse cx={-1} cy={0} rx={6} ry={4} fill="#8E3B33" opacity={0.42} />
              </g>
            );
          })()
        ) : null}
      </g>
    );
  };

  const shoe = (o: { root: P; mid: P; end: P }) => (
    <ellipse
      cx={o.end.x + pose.facing * 9}
      cy={o.end.y + 4}
      rx={22}
      ry={10.5}
      fill={shoeCol}
      stroke={lineCol}
      strokeWidth={3.8}
    />
  );

  /**
   * Renders hand + optional socket-attached held prop:
   * - Layer order: Back palm -> Held Prop Handle -> Closed Gripping Fingers + Opposing Thumb.
   * - Thumb orientation:
   *   - Front/near-front view (|yaw| < 0.35): thumbs face INWARD toward body ('L' -> +1, 'R' -> -1).
   *   - 3/4 & profile views (|yaw| >= 0.35): thumbs face FORWARD in `pose.facing` direction.
   * - Seamless wrist join overlapping (0, 0) so hands never detach or pinch at any elbow/wrist angle.
   */
  const renderHandAndProp = (
    o: { mid: P; end: P },
    side: 'L' | 'R',
    kind: HandKind,
    bloody: boolean,
    prop?: HeldProp,
  ) => {
    const ang = (Math.atan2(o.end.x - o.mid.x, o.end.y - o.mid.y) * 180) / Math.PI;
    const thumbSide: 1 | -1 = Math.abs(yw) < 0.35 ? (side === 'L' ? 1 : -1) : pose.facing;
    const isGripping = prop !== undefined && prop.gripState !== 'releasing';
    const effectiveKind: HandKind = isGripping ? 'grip' : prop?.gripState === 'releasing' ? 'open' : kind;

    // Counter-rotation to keep heavy hanging props plumb to world vertical despite arm swing & body spin
    const counterRot = ang - pose.spin;

    return (
      <g
        data-hand={side}
        data-hand-kind={effectiveKind}
        data-thumb-side={thumbSide}
        data-wrist-x={o.end.x.toFixed(2)}
        data-wrist-y={o.end.y.toFixed(2)}
        transform={`translate(${o.end.x} ${o.end.y}) rotate(${-ang})`}
      >
        {/* Seamless wrist joint cap anchoring hand cleanly to forearm end */}
        <circle cx={0} cy={1} r={6.5} fill={handCol} stroke={lineCol} strokeWidth={3.2} />

        {effectiveKind === 'grip' ? (
          <>
            {/* 1. Back palm behind the prop handle */}
            <ellipse cx={0} cy={HAND_GRIP_OFFSET} rx={11} ry={12} fill={palmShadeCol} stroke={lineCol} strokeWidth={3.4} />
            {/* 2. Held prop locked directly to palm grip center (0, HAND_GRIP_OFFSET) */}
            {prop ? (
              <g data-prop={prop.kind} transform={`translate(0 ${HAND_GRIP_OFFSET})`}>
                {renderSocketProp(prop, pose.facing, counterRot, pose.sway)}
              </g>
            ) : null}
            {/* 3. Closed gripping fingers visibly curling OVER the handle bar */}
            <g data-grip="closed-fingers">
              <rect
                x={-11}
                y={HAND_GRIP_OFFSET - 6}
                width={22}
                height={13}
                rx={6}
                fill={handCol}
                stroke={lineCol}
                strokeWidth={3.5}
              />
              {/* Knuckle creases showing wrapped fingers */}
              <line x1={-4} y1={HAND_GRIP_OFFSET - 5} x2={-4} y2={HAND_GRIP_OFFSET + 6} stroke={lineCol} strokeWidth={2.2} />
              <line x1={4} y1={HAND_GRIP_OFFSET - 5} x2={4} y2={HAND_GRIP_OFFSET + 6} stroke={lineCol} strokeWidth={2.2} />
              {/* Opposing thumb locking top of handle */}
              <ellipse
                cx={thumbSide * 8}
                cy={HAND_GRIP_OFFSET - 6}
                rx={6.5}
                ry={4.5}
                transform={`rotate(${thumbSide * 18} ${thumbSide * 8} ${HAND_GRIP_OFFSET - 6})`}
                fill={handCol}
                stroke={lineCol}
                strokeWidth={3.2}
              />
            </g>
          </>
        ) : (
          <>
            {/* If releasing, prop renders slightly slipped beneath open palm */}
            {prop ? (
              <g data-prop={prop.kind} data-grip="releasing" transform={`translate(0 ${HAND_GRIP_OFFSET + 4})`}>
                {renderSocketProp(prop, pose.facing, counterRot, pose.sway)}
              </g>
            ) : null}
            {effectiveKind === 'point' ? (
              <g>
                {/* Extended index finger aligned with thumb side */}
                <rect
                  x={thumbSide * 2 - 4}
                  y={9}
                  width={8}
                  height={22}
                  rx={4}
                  fill={handCol}
                  stroke={lineCol}
                  strokeWidth={3.5}
                />
                {/* Opposing thumb tucked along palm edge */}
                <ellipse
                  cx={thumbSide * 9}
                  cy={6}
                  rx={5.2}
                  ry={7.5}
                  transform={`rotate(${thumbSide * -22} ${thumbSide * 9} 6)`}
                  fill={handCol}
                  stroke={lineCol}
                  strokeWidth={3.4}
                />
                {/* Curled palm & folded fingers */}
                <path
                  d="M -11 -1 Q -13 13 -6 17 L 7 17 Q 13 13 11 -1 Z"
                  fill={handCol}
                  stroke={lineCol}
                  strokeWidth={3.6}
                />
                <line x1={-thumbSide * 3} y1={8} x2={-thumbSide * 3} y2={15} stroke={lineCol} strokeWidth={2.2} />
              </g>
            ) : effectiveKind === 'fist' ? (
              <g>
                <ellipse cx={0} cy={8.5} rx={11.5} ry={11.5} fill={handCol} stroke={lineCol} strokeWidth={3.6} />
                <ellipse
                  cx={thumbSide * 7.5}
                  cy={6}
                  rx={5.2}
                  ry={4.2}
                  transform={`rotate(${thumbSide * 18} ${thumbSide * 7.5} 6)`}
                  fill={handCol}
                  stroke={lineCol}
                  strokeWidth={3}
                />
                <line x1={-4} y1={10} x2={4} y2={10} stroke={lineCol} strokeWidth={2.2} strokeLinecap="round" />
              </g>
            ) : (
              <g>
                <ellipse
                  cx={thumbSide * 9.5}
                  cy={4}
                  rx={5}
                  ry={8}
                  transform={`rotate(${thumbSide * -28} ${thumbSide * 9.5} 4)`}
                  fill={handCol}
                  stroke={lineCol}
                  strokeWidth={3.6}
                />
                <ellipse cx={0} cy={10} rx={10.5} ry={13.5} fill={handCol} stroke={lineCol} strokeWidth={3.6} />
              </g>
            )}
          </>
        )}

        {bloody && !silhouette ? (
          <g opacity={0.88}>
            <circle cx={-3} cy={9} r={5.5} fill="#8F1D24" />
            <circle cx={4} cy={14} r={4} fill="#A8242B" />
            <path d="M -2 12 L -4 20 M 3 13 L 5 19" stroke="#7D141B" strokeWidth={2.5} strokeLinecap="round" />
          </g>
        ) : null}
      </g>
    );
  };

  const kw = turnWidth(yw);

  // Subtle internal environment light fill (strictly inside silhouette — zero outer halo!)
  const rimTint =
    pose.envLight === 'blue'
      ? '#60B5FF'
      : pose.envLight === 'crimson'
        ? '#FF6B6B'
        : pose.envLight === 'none'
          ? null
          : '#FFD89B';

  const drawstringSway = pose.sway * 0.65 - pose.tilt * 0.55;
  const hasHoodShell = identity.outfitStyle === 'hoodie';

  const torso = (
    <g data-layer="torso" transform={`rotate(${pose.tilt}) translate(${yw * 5} ${-by}) scale(${kw} 1)`}>
      {renderOutfitTorso(
        identity.outfitStyle,
        identity.accessory,
        { jacket: L.jacket, jacketShade: L.jacketShade, accent: L.accent, line: L.line },
        identity.bodyWidth,
        rimTint,
        drawstringSway,
        silhouette,
      )}
      {L.pocketPatch && !silhouette ? (
        <g data-motif="yusuf-pocket-patch" transform={`translate(${14 * identity.bodyWidth} -32)`}>
          <rect
            x={-11}
            y={-12}
            width={22}
            height={23}
            rx={2.5}
            fill="#8D7A5B"
            stroke="#1B1920"
            strokeWidth={2.2}
          />
          <rect
            x={-8.5}
            y={-9.5}
            width={17}
            height={18}
            rx={1.5}
            fill="none"
            stroke="#E7D7B2"
            strokeWidth={1.6}
            strokeDasharray="3 2.5"
          />
        </g>
      ) : null}
    </g>
  );

  // Scalp-clamped diverse head, ears, hair, headwear & face across full yaw ∈ [-1, 1]
  const hs = clamp(identity.headScale, 0.92, 1.1);
  const head = (
    <g
      data-character-id={identity.id}
      data-hair-style={identity.hairStyle}
      transform={`rotate(${pose.tilt}) translate(0 ${-by}) rotate(${pose.headTilt} 0 ${HEAD.y + 40}) translate(0 ${HEAD.y + 52}) scale(${hs}) translate(0 ${-(HEAD.y + 52)})`}
    >
      {/* Back-layer hair (bunches, ponytail, low bun, long wavy/straight, curly bob) */}
      {renderHairBack(identity.hairStyle, L.hair, L.line, L.accent, yw, pose.sway, silhouette)}

      {/* Anatomically positioned ears (+ optional earrings) */}
      {renderEars(
        yw,
        identity.earSize,
        identity.headShape,
        L.skin,
        L.skinShade,
        L.line,
        identity.accessory === 'earrings',
        L.accent,
        silhouette,
      )}

      {/* Distinct head shape contour & cel-shaded cheek shadow */}
      {renderHeadContour(identity.headShape, L.skin, L.skinShade, L.line, silhouette)}

      {/* Front/crown scalp-anchored hair */}
      {renderHairFront(identity.hairStyle, L.hair, L.line, yw, identity.greyTemples, silhouette)}

      {/* Optional headwear (peaked cap / watch beanie) */}
      {renderHeadAccessory(identity.accessory, L.jacket, L.accent, L.line, yw, silhouette)}

      {/* Facial features (hidden in pure silhouette mode so silhouettes read cleanly) */}
      {!silhouette ? (
        <Face
          expr={pose.expr}
          blink={pose.blink}
          look={pose.look}
          yaw={yw}
          ink={L.face}
          mouthOpen={pose.mouthOpen}
          hasScar={L.hasScar}
          glasses={pose.glasses}
          identity={identity}
          skinShade={L.skinShade}
          hairColor={L.hair}
          line={L.line}
        />
      ) : null}

      {/* Subtle period temple/brow gauze patch for Gaza -> Hospital injury continuity */}
      {L.browBandage && !silhouette ? (
        <g
          data-motif="yusuf-brow-bandage"
          transform={`translate(${yw * 22 + 16} ${HEAD.y - 25}) rotate(${-10 + yw * 6})`}
        >
          <rect x={-13} y={-6} width={26} height={12} rx={3} fill="#E6DEC9" stroke={L.line} strokeWidth={2} />
          <line x1={-5} y1={-5} x2={-5} y2={5} stroke="#BEB39D" strokeWidth={1.5} />
          <line x1={5} y1={-5} x2={5} y2={5} stroke="#BEB39D" strokeWidth={1.5} />
        </g>
      ) : null}
    </g>
  );

  const bloodL = pose.bloodHand === 'L' || pose.bloodHand === 'both';
  const bloodR = pose.bloodHand === 'R' || pose.bloodHand === 'both';

  // Ground-locked contact shadow: stays flush with true floor even when hips bob during walk/run!
  const footBottomY = pose.y + LEG_LEN * pose.scale;
  const shadowY = pose.groundY !== undefined ? pose.groundY + 6 : footBottomY + 8;
  const liftAboveGround = Math.max(0, shadowY - (footBottomY + 6));
  const shadowScaleFactor = clamp(1 - liftAboveGround / 90, 0.55, 1);

  return (
    <g opacity={opacity}>
      {shadow > 0 ? (
        <ellipse
          cx={pose.x}
          cy={shadowY}
          rx={62 * pose.scale * shadowScaleFactor}
          ry={10.5 * pose.scale * shadowScaleFactor}
          fill="#06050A"
          opacity={0.34 * shadow * shadowScaleFactor}
        />
      ) : null}

      {/* Clean dark ink outline only — ZERO yellow drop-shadow filter! */}
      <g
        data-actor="true"
        data-character-id={L.id ?? ''}
        data-facial-hair={identity.facialHair}
        data-accessory={identity.accessory}
        data-facing={pose.facing}
        data-yaw={yw.toFixed(2)}
        transform={`translate(${pose.x} ${pose.y}) scale(${pose.scale}) rotate(${pose.spin} 0 -90)`}
      >
        <g
          transform={`translate(0 ${LEG_LEN}) scale(${1 + 0.55 * pose.squash} ${1 - pose.squash}) translate(0 ${-LEG_LEN})`}
        >
          {/*
           * Anatomically accurate camera-depth layering across yaw ∈ [-1, 1]:
           * - Facing RIGHT (yw >= 0): FAR side is 'R' (front-chest edge, behind torso); NEAR side is 'L' (camera-side shoulder, in front of torso).
           * - Facing LEFT  (yw < 0):  FAR side is 'L' (front-chest edge, behind torso); NEAR side is 'R' (camera-side shoulder, in front of torso).
           */}
          {yw >= 0 ? (
            <>
              <g data-layer="far-leg">
                {limb(j.legR, 12, 'legR')}
                {shoe(j.legR)}
              </g>
              <g data-layer="near-leg">
                {limb(j.legL, 12, 'legL')}
                {shoe(j.legL)}
              </g>

              {/* Far arm + prop emerging from behind front chest edge */}
              <g data-layer="far-arm">
                {limb(j.armR, 11, 'armR')}
                {renderHandAndProp(j.armR, 'R', pose.handR, bloodR, pose.heldPropR)}
              </g>

              {torso}

              {/* Near arm + prop connected to camera-side shoulder IN FRONT of torso */}
              <g data-layer="near-arm">
                {limb(j.armL, 11, 'armL', true)}
                {renderHandAndProp(j.armL, 'L', pose.handL, bloodL, pose.heldPropL)}
              </g>
            </>
          ) : (
            <>
              <g data-layer="far-leg">
                {limb(j.legL, 12, 'legL')}
                {shoe(j.legL)}
              </g>
              <g data-layer="near-leg">
                {limb(j.legR, 12, 'legR')}
                {shoe(j.legR)}
              </g>

              {/* Far arm + prop emerging from behind front chest edge */}
              <g data-layer="far-arm">
                {limb(j.armL, 11, 'armL', true)}
                {renderHandAndProp(j.armL, 'L', pose.handL, bloodL, pose.heldPropL)}
              </g>

              {torso}

              {/* Near arm + prop connected to camera-side shoulder IN FRONT of torso */}
              <g data-layer="near-arm">
                {limb(j.armR, 11, 'armR')}
                {renderHandAndProp(j.armR, 'R', pose.handR, bloodR, pose.heldPropR)}
              </g>
            </>
          )}

          {/* Hoodie hood shell framing head cleanly (drawstrings live inside torso behind near arm!) */}
          {hasHoodShell ? (
            <g
              data-layer="hood-shell"
              transform={`rotate(${pose.tilt}) translate(${yw * 2} ${-by}) rotate(${pose.headTilt * 0.45} 0 ${HEAD.y + 40})`}
            >
              <path
                d={`M -66 ${HEAD.y + 18} Q -74 ${HEAD.y - 72} 0 ${HEAD.y - 78} Q 74 ${HEAD.y - 72} 66 ${HEAD.y + 18} Q 50 -104 0 -110 Q -50 -104 -66 ${HEAD.y + 18} Z`}
                fill={silhouette ? '#0D0C14' : L.jacket}
                stroke={lineCol}
                strokeWidth={4}
              />
            </g>
          ) : null}

          <g data-layer="head">{head}</g>

          {/* Optional Rig Inspector debug guides (joint dots + hand socket crosshairs) */}
          {debugGuides ? (
            <g pointerEvents="none">
              {[j.armL, j.armR, j.legL, j.legR].map((o, idx) => (
                <g key={idx}>
                  <circle cx={o.root.x} cy={o.root.y} r={4.5} fill="#38BDF8" />
                  <circle cx={o.mid.x} cy={o.mid.y} r={5.5} fill="#F59E0B" />
                  <circle cx={o.end.x} cy={o.end.y} r={4.5} fill="#34D399" />
                </g>
              ))}
              {(['L', 'R'] as const).map((side) => {
                const a = getHandAnchor(pose, side).local;
                return (
                  <g key={side} transform={`translate(${a.x} ${a.y})`}>
                    <circle r={8} fill="none" stroke="#FB7185" strokeWidth={2} />
                    <line x1={-12} y1={0} x2={12} y2={0} stroke="#FB7185" strokeWidth={1.5} />
                    <line x1={0} y1={-12} x2={0} y2={12} stroke="#FB7185" strokeWidth={1.5} />
                  </g>
                );
              })}
            </g>
          ) : null}
        </g>
      </g>
    </g>
  );
};
