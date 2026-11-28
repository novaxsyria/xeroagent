import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AmberSoundEngine } from '../audio/soundEngine';
import { buildEpisode } from '../production/director';
import { beatAt, ProductionStage } from '../production/ProductionStage';
import { productionAudioConfig } from '../production/productionAudio';
import { listEpisodes, saveEpisode, type SavedEpisode } from '../production/projects';
import { issueLabels, repairPlan, type Issue } from '../production/quality';
import { actions, places, shots, type Beat, type EpisodePlan } from '../production/schema';
import { loadExamples, teachFromBeat } from '../production/teaching';
import { inspectAudio } from '../production/timing';

const button = 'rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm hover:border-amber-400/70 disabled:opacity-40';
const field = 'w-full rounded-lg border border-white/15 bg-[#12101A] px-3 py-2 text-sm';
const placeNames = ['البيت', 'الشارع', 'المحطة', 'الدرج', 'التحكم', 'المستشفى', 'الجبهة', 'المطبعة', 'الأرشيف', 'المقبرة'];
const actionNames = ['دخول', 'مشي', 'ركض', 'توقف', 'بحث', 'قراءة', 'هاتف', 'فتح', 'إمساك', 'كتابة', 'حوار', 'سقوط', 'إخلاء', 'استلقاء', 'كشف', 'انتظار', 'جلوس', 'دق الباب'];
const shotNames = ['واسعة', 'متوسطة', 'قريبة', 'تفصيل'];
export const DEMO_STORY = 'طرقت باب بيت أمي. أمي تفتح الباب من ورا السلسله وتقول لي انت مين؟\nكان بيدها جوال. قريت الرساله اللي على الشاشه. قالوا إنهم شافوني عند المقبره.\nركضت في الشارع بين السيارات. يوم وصلت المقبره شفت اسمي على شاهد القبر.\nرن الجوال. قال أبوي ارجع للشقه. دخلت المطبخ وفتحت الدرج. لقيت مفتاح عليه اسمي.';

function formatTime(time: number) {
  return `${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, '0')}`;
}

export function XeroProductionPanel() {
  const [title, setTitle] = useState('');
  const [story, setStory] = useState('');
  const [period, setPeriod] = useState<EpisodePlan['period']>('modern');
  const [audio, setAudio] = useState<File>();
  const [subtitles, setSubtitles] = useState<File>();
  const [episode, setEpisode] = useState<SavedEpisode>();
  const [saved, setSaved] = useState<SavedEpisode[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [remaining, setRemaining] = useState<Issue[]>([]);
  const [visual, setVisual] = useState<{ tested: number; skipped: number; repaired: number; unresolved: number }>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void listEpisodes().then((items) => { if (active) setSaved(items); }).catch(() => {
      if (active) setStatus('فتح سجل الحلقات المحلية تعذّر. تقدر تبني وتحمّل المخطط من هالصفحة.');
    });
    return () => { active = false; };
  }, []);

  async function generate() {
    if (!story.trim() && !subtitles) return;
    setBusy(true);
    setStatus('جالس أحلل النص وأبني اللقطات…');
    try {
      const analysis = audio ? await inspectAudio(audio) : undefined;
      const result = repairPlan(buildEpisode({
        title, text: story, period, audioDuration: analysis?.duration, pauses: analysis?.pauses,
        subtitles: subtitles && await subtitles.text(), approved: loadExamples(),
      }));
      let plan = result.plan;
      setVisual(undefined);
      let status = 'المعاينة جاهزة. تقدر تشغّل الحلقة من البداية للنهاية.';
      try {
        const response = await fetch('/api/xero-agent/production-audit', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(plan),
        });
        if (!response.ok) throw new Error('Visual audit failed');
        const checked = await response.json();
        plan = checked.plan as EpisodePlan;
        setVisual({ tested: checked.tested, skipped: checked.skipped,
          repaired: checked.repairs.length, unresolved: checked.unresolved.length });
      } catch {
        status = 'المعاينة جاهزة. فحص المخطط اكتمل، والفحص البصري تعذّر.';
      }
      setEpisode({ id: crypto.randomUUID(), updatedAt: Date.now(), plan, audio });
      setIssues(result.before);
      setRemaining(result.after);
      setRevision((value) => value + 1);
      setStatus(status);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'تعذّر بناء الحلقة.');
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!episode) return;
    try {
      const item = { ...episode, updatedAt: Date.now() };
      await saveEpisode(item);
      setSaved(await listEpisodes());
      setStatus('انحفظت الحلقة والتسجيل على هالمتصفح.');
    } catch {
      setStatus('التخزين المحلي ما قدر يحفظ الحلقة. حمّل مخططها واحتفظ بالتسجيل.');
    }
  }

  function download() {
    if (!episode) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(episode.plan, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'xero-episode.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function editBeat(index: number, change: Partial<Beat>) {
    if (!episode) return;
    const result = repairPlan({ ...episode.plan, beats: episode.plan.beats.map((beat, i) => i === index ? { ...beat, ...change } : beat) });
    setEpisode({ ...episode, plan: result.plan });
    setVisual(undefined);
    setIssues(result.before);
    setRemaining(result.after);
  }

  return (
    <main dir="rtl" className="font-ar mx-auto max-w-[1380px] space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-amber-300">Xero Studio المحلي</h1>
        <button type="button" className={button} onClick={() => { setTitle('الباب قبل ما تصحى'); setStory(DEMO_STORY); setPeriod('modern'); setAudio(undefined); setSubtitles(undefined); setRevision((value) => value + 1); }}>حمّل نص التجربة</button>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); void generate(); }} className="space-y-3 rounded-xl border border-white/10 bg-[#14111B] p-4">
        <div className="grid gap-3 sm:grid-cols-[3fr_1fr]">
          <label className="space-y-1 text-sm"><span>عنوان القصة</span><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} className={field} /></label>
          <label className="space-y-1 text-sm"><span>الفترة</span><select className={field} value={period} onChange={(event) => setPeriod(event.target.value as EpisodePlan['period'])}><option value="modern">حديثة</option><option value="historic">تاريخية</option></select></label>
        </div>
        <label className="block space-y-1 text-sm"><span>نص التعليق الصوتي</span><textarea rows={5} maxLength={50000} value={story} onChange={(event) => setStory(event.target.value)} className={field} /></label>
        <div key={`inputs-${revision}`} className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">نص TXT<input className={field} type="file" accept=".txt,text/plain" onChange={(event) => {
            const file = event.target.files?.[0];
            if (file && file.size <= 200000) void file.text().then((text) => setStory(text.slice(0, 50000))).catch(() => setStatus('تعذّر قراءة نص القصة.'));
            else if (file) setStatus('ملف القصة أكبر من الحد المدعوم.');
          }} /></label>
          <label className="text-sm">تسجيل نبرة {audio ? `· ${audio.name}` : ''}<input className={field} type="file" accept="audio/*,.mp3,.wav,.m4a" onChange={(event) => {
            const file = event.target.files?.[0];
            if (file && file.size > 96 * 1024 * 1024) { setStatus('الحد الأقصى للتسجيل 96 ميغابايت.'); return; }
            setAudio(file);
          }} /></label>
          <label className="text-sm">توقيت SRT اختياري {subtitles ? `· ${subtitles.name}` : ''}<input className={field} type="file" accept=".srt" onChange={(event) => {
            const file = event.target.files?.[0];
            if (file && file.size > 512000) { setStatus('ملف التوقيت أكبر من الحد المدعوم.'); return; }
            setSubtitles(file);
          }} /></label>
        </div>
        <button type="submit" disabled={busy || (!story.trim() && !subtitles)} className="rounded-lg bg-amber-400 px-5 py-2 text-sm font-bold text-black disabled:opacity-40">ابنِ الحلقة وافحصها</button>
      </form>
      {status ? <p role="status" className="text-sm text-amber-300">{status}</p> : null}
      {saved.length ? <div className="flex flex-wrap gap-2" aria-label="الحلقات المحفوظة">
        {saved.map((item) => <button type="button" key={item.id} className={button} onClick={() => {
          const result = repairPlan(item.plan);
          setEpisode({ ...item, plan: result.plan });
          setVisual(undefined);
          setIssues(result.before);
          setRemaining(result.after);
          setStatus('انفتحت الحلقة المحفوظة.');
        }}>{item.plan.title}</button>)}
      </div> : null}
      {episode ? <>
        <EpisodePreview key={episode.id} episode={episode} editBeat={editBeat} teach={(beat) => {
          try {
            const count = teachFromBeat(beat);
            setStatus(`اعتمدت هاللقطة للتدريب المحلي. الوكيل يستخدم ${count} مثال من اختياراتك بالحلقات الجاية.`);
          } catch (error) {
            setStatus(error instanceof Error ? error.message : 'تعذّر حفظ مثال التدريب.');
          }
        }} />
        <div className="space-y-2 rounded-xl border border-white/10 bg-[#14111B] p-4 text-sm">
          <h2 className="font-bold">فحص مخطط الحلقة</h2>
          <p>تم إصلاح {issues.length - remaining.length} مخالفة · المتبقي {remaining.length} · {episode.plan.beats.length} لقطة</p>
          {visual ? <p>فحص التلامس المرئي · {visual.tested} لقطة مفحوصة · {visual.repaired} مصححة · {visual.unresolved} للمراجعة · {visual.skipped} خارج دفعة الفحص</p> : null}
          {issues.length ? <ul className="list-inside list-disc">{issues.slice(0, 10).map((issue) => <li key={`${issue.index}-${issue.kind}`}>لقطة {issue.index + 1} · {issueLabels[issue.kind]}</li>)}</ul> : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} onClick={() => void save()}>احفظ الحلقة محليًا</button>
            <button type="button" className={button} onClick={download}>حمّل مخطط الحلقة</button>
          </div>
        </div>
      </> : null}
    </main>
  );
}

function EpisodePreview({ episode, editBeat, teach }: { episode: SavedEpisode; editBeat: (index: number, changes: Partial<Beat>) => void; teach: (beat: Beat) => void }) {
  const plan = episode.plan;
  const config = useMemo(() => productionAudioConfig(plan), [plan]);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [voiceUrl, setVoiceUrl] = useState<string>();
  const [audioError, setAudioError] = useState('');
  const [command, setCommand] = useState('');
  const [commandResult, setCommandResult] = useState('');
  const el = useRef<HTMLAudioElement>(null);
  const engine = useRef<AmberSoundEngine | null>(null);
  const position = useRef(0);
  const audio = episode.audio;
  const index = beatAt(plan, time);
  const beat = plan.beats[index];

  useEffect(() => {
    if (!audio) return;
    const url = URL.createObjectURL(audio);
    setVoiceUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [audio]);

  useEffect(() => {
    const sound = new AmberSoundEngine();
    sound.setVolumes(.14, .14, 1);
    engine.current = sound;
    return () => { sound.onPause(); sound.dispose(); engine.current = null; };
  }, []);

  useEffect(() => {
    engine.current?.setEpisodeConfig(config);
  }, [config]);

  useEffect(() => {
    if (!playing) return;
    const start = performance.now() - position.current * 1000;
    let id = 0;
    const tick = (now: number) => {
      const current = Math.min(plan.duration, el.current?.currentTime ?? (now - start) / 1000);
      position.current = current;
      setTime(current);
      engine.current?.tick(current);
      if (current >= plan.duration || el.current?.ended) {
        setPlaying(false);
        engine.current?.onPause();
        return;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, plan.duration, config]);

  function seek(at: number) {
    position.current = at;
    if (el.current) el.current.currentTime = at;
    setTime(at);
    engine.current?.resetSeek(at);
  }

  async function toggle() {
    if (playing) {
      el.current?.pause();
      engine.current?.onPause();
      setPlaying(false);
      return;
    }
    if (position.current >= plan.duration - .03) seek(0);
    try {
      if (el.current) await el.current.play();
      setAudioError('');
      engine.current?.onPlay(position.current, el.current);
      setPlaying(true);
    } catch {
      setAudioError('المتصفح ما قدر يشغّل التسجيل.');
    }
  }

  function runCommand() {
    const text = command.trim().replace(/[٠-٩۰-۹]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10));
    const match = text.match(/(?:اللقطة|لقطة|اللقطه|لقطه)\s+(\d{1,4})/u);
    const target = match ? Number(match[1]) - 1 : index;
    if (!plan.beats[target]) {
      setCommandResult('رقم اللقطة خارج التايملاين.');
      return;
    }
    const shot = shotNames.findIndex((name) => text.includes(name));
    const place = placeNames.findIndex((name) => text.includes(name));
    const action = actionNames.findIndex((name) => text.includes(name));
    if (!match && shot < 0 && place < 0 && action < 0) {
      setCommandResult('جرّب «روح للقطة 3» أو «خل اللقطة 2 قريبة».');
      return;
    }
    el.current?.pause();
    engine.current?.onPause();
    setPlaying(false);
    seek(plan.beats[target].start);
    const change: Partial<Beat> = {};
    if (shot >= 0) change.shot = shots[shot];
    if (place >= 0) change.place = places[place];
    if (action >= 0) change.action = actions[action];
    if (Object.keys(change).length) editBeat(target, change);
    setCommandResult(Object.keys(change).length ? `عدلت اللقطة ${target + 1}.` : `عرضت اللقطة ${target + 1}.`);
    setCommand('');
  }

  return (
    <section className="space-y-3" aria-label="معاينة الحلقة كاملة">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{plan.title}</h2>
        <p className="text-sm text-[#B8ACBD]">{plan.narratorTiming === 'srt' ? 'التوقيت من SRT' : plan.narratorTiming === 'waveform' ? 'توقيت تقديري من النص ووقفات التسجيل' : 'معاينة بتوقيت تقديري بدون تعليق مسجّل'}</p>
      </div>
      {voiceUrl ? <audio ref={el} src={voiceUrl} preload="auto" /> : null}
      <ProductionStage plan={plan} time={time} />
      <div className="flex items-center gap-3">
        <button type="button" className={button} onClick={() => void toggle()} disabled={Boolean(audio && !voiceUrl)}>{playing ? 'إيقاف' : 'شغّل الحلقة'}</button>
        <input type="range" aria-label="توقيت الحلقة" className="min-w-0 flex-1" dir="ltr" min={0} max={plan.duration} step={.01} value={time} onChange={(event) => {
          if (playing && !audio) { engine.current?.onPause(); setPlaying(false); }
          seek(Number(event.target.value));
        }} />
        <time dir="ltr" className="font-mono-tab text-sm">{formatTime(time)} / {formatTime(plan.duration)}</time>
      </div>
      {audioError ? <p role="alert" className="text-sm text-red-300">{audioError}</p> : null}
      <div className="flex max-h-44 flex-wrap gap-1 overflow-auto" aria-label="اللقطات">
        {plan.beats.map((item, i) => <button type="button" key={i} className={`${button} ${i === index ? 'border-amber-500 text-amber-300' : ''}`}
          title={item.text} onClick={() => { el.current?.pause(); engine.current?.onPause(); setPlaying(false); seek(item.start); }}>{i + 1} · {formatTime(item.start)}</button>)}
      </div>
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); runCommand(); }}>
        <input className={field} maxLength={120} value={command} onChange={(event) => setCommand(event.target.value)}
          aria-label="أمر لتعديل اللقطة" placeholder="خل اللقطة 2 قريبة" />
        <button type="submit" className={button} disabled={!command.trim()}>نفّذ</button>
      </form>
      {commandResult ? <p role="status" className="text-sm text-amber-300">{commandResult}</p> : null}
      <div className="grid gap-2 rounded-xl border border-white/10 bg-[#14111B] p-3 sm:grid-cols-3" aria-label="تعديل اللقطة المحددة">
        <label className="text-sm">المكان<select value={beat.place} className={field} onChange={(event) => { el.current?.pause(); setPlaying(false); editBeat(index, { place: event.target.value as Beat['place'] }); }}>{places.map((value, i) => <option key={value} value={value}>{placeNames[i]}</option>)}</select></label>
        <label className="text-sm">الفعل<select value={beat.action} className={field} onChange={(event) => { el.current?.pause(); setPlaying(false); editBeat(index, { action: event.target.value as Beat['action'] }); }}>{actions.map((value, i) => <option key={value} value={value}>{actionNames[i]}</option>)}</select></label>
        <label className="text-sm">الكاميرا<select value={beat.shot} className={field} onChange={(event) => { el.current?.pause(); setPlaying(false); editBeat(index, { shot: event.target.value as Beat['shot'] }); }}>{shots.map((value, i) => <option key={value} value={value}>{shotNames[i]}</option>)}</select></label>
      </div>
      <button type="button" disabled={!beat.text.trim()} className={button} onClick={() => teach(beat)}>علّم الوكيل من هاللقطة</button>
    </section>
  );
}
