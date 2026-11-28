import React, { useEffect, useRef, useState } from 'react';
import { EpisodeStage } from '../episode/EpisodeStage';
import { saveW22Feedback, resetW22Preview, type W22Session } from '../agent/w22Session';
import type { W22Audit, W22Case, W22Label } from '../agent/w22Types';

const labels: Record<W22Label, string> = {
  contact: 'مستقر على النقالة',
  floating: 'طايف فوق النقالة',
  intersecting: 'داخل سطح النقالة',
};
const button = 'rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm hover:border-amber-400/70 disabled:opacity-40';
const commands: { message: string; label: string }[] = [
  { message: 'افحص الإخلاء عند 03:59', label: 'افحص المشهد' },
  { message: 'اختبر طفو يوسف فوق النقالة', label: 'جرّب حالة طفو' },
  { message: 'اختبر تداخل جسم يوسف مع النقالة', label: 'جرّب حالة تداخل' },
];

function parseRequest(message: string): W22Case | null {
  const normalized = message.replace(/[٠-٩۰-۹]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10));
  const match = normalized.match(/(\d{1,2}):(\d{2})(?:[.,](\d+))?/);
  if (match) {
    const time = Number(match[1]) * 60 + Number(match[2]) + Number(`0.${match[3] ?? '0'}`);
    if (Number(match[2]) >= 60 || time < 239 || time >= 248) return null;
  }
  if (!match && !/w22|نقال|خلاء|افحص|أفحص|فحص/i.test(normalized)) return null;
  if (/جرّ?ب|اختبر|تجرب/.test(normalized)) {
    if (/طفو|طايف/.test(normalized)) return 'floating';
    if (/تداخل|داخل/.test(normalized)) return 'intersecting';
  }
  return 'episode';
}

function formatTime(t: number) {
  const mins = Math.floor(t / 60);
  const secs = Math.floor(t % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${Math.floor((t % 1) * 10)}`;
}

function summarize(audit: W22Audit) {
  if (audit.afterOffset !== null) return 'لقيت مشكلة في التلامس. جرّبت تعديل ارتفاع يوسف، وأعدت الفحص على نفس الإطارات. النتيجة في المعاينة تحت.';
  if (audit.before.every((reading) => reading.label === 'contact')) {
    return 'يوسف مستقر على النقالة في العينات الثلاث. وضعية المشهد تحتاج صفر تعديل.';
  }
  return 'لقيت مشكلة في التلامس، لكن التعديل المقترح ما اجتاز الفحص في كل العينات. أبقيت النسخة الحالية.';
}

type Message = { role: 'user' | 'agent'; text: string };

export function XeroAgentPanel({ session, onChange }: { session: W22Session; onChange: (next: W22Session) => void }) {
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [audit, setAudit] = useState<W22Audit | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function submit(message: string) {
    const text = message.trim();
    if (!text || request.current) return;
    setPrompt('');
    setNotice('');
    setAudit(null);
    setReviewed(false);
    setMessages((previous) => [...previous, { role: 'user', text }]);
    const tell = (text: string) => setMessages((previous) => [...previous, { role: 'agent', text }]);
    const scenario = parseRequest(text);
    if (!scenario) {
      tell('النسخة الحالية تفحص تلامس يوسف مع النقالة في W22 من حلقة الحرب العالمية الأولى. جرّب «افحص الإخلاء عند 03:59».');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const response = await fetch('/api/xero-agent/w22', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenario, offset: session.offset }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'تعذّر فحص W22.');
      const result = data as W22Audit;
      setAudit(result);
      tell(summarize(result));
    } catch (error) {
      if (!controller.signal.aborted) tell(error instanceof Error ? error.message : 'تعذّر تشغيل الفحص.');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function save(accepted: boolean) {
    if (!audit || reviewed) return;
    try {
      const next = saveW22Feedback(audit, accepted);
      onChange(next);
      setReviewed(true);
      setNotice(accepted && audit.scenario === 'episode' && audit.afterOffset !== null
        ? 'انحفظ اعتمادك وظهر التعديل في معاينة الحلقة.'
        : 'انحفظ قرارك محليًا.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'تعذّر حفظ قرارك.');
    }
  }

  function downloadFeedback() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(session.feedback, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'xero-w22-feedback.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main dir="rtl" className="font-ar mx-auto max-w-[1380px] space-y-5 px-4 py-6 sm:px-6">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-amber-300">Xero Agent</h1>
        <p className="text-sm text-[#ABA2B8]">فحص محلي لتلامس يوسف مع النقالة في لقطة W22 من «الحرب العالمية الأولى».</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {commands.map(({ message, label }) => (
          <button key={message} type="button" className={button} disabled={busy} onClick={() => void submit(message)}>{label}</button>
        ))}
      </div>
      <section aria-label="محادثة Xero Agent" aria-live="polite" className="max-h-80 space-y-3 overflow-auto rounded-xl border border-white/10 bg-[#14111B] p-4">
        {messages.length === 0 ? <p className="text-sm text-[#ABA2B8]">اكتب «افحص الإخلاء عند 03:59» وابدأ المعاينة من هنا.</p> : null}
        {messages.map(({ role, text }, index) => (
          <p key={index} className={`w-fit max-w-[90%] rounded-lg px-3 py-2 text-sm ${role === 'user' ? 'bg-amber-500/15' : 'mr-auto bg-white/6'}`}>
            <strong className="ml-2 text-amber-300">{role === 'user' ? 'أنت' : 'Xero'}</strong>{text}
          </p>
        ))}
        {busy ? <p className="text-sm text-amber-300">جالس يفحص إطارات المعاينة…</p> : null}
      </section>
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void submit(prompt); }}>
        <input aria-label="أمر Xero" value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={200} placeholder="افحص الإخلاء عند 03:59" className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#12101A] px-3 py-2 text-sm" />
        <button type="submit" disabled={busy || !prompt.trim()} className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-black disabled:opacity-40">إرسال</button>
      </form>
      {audit ? (
        <section aria-label="نتيجة الفحص" className="space-y-3 rounded-xl border border-white/10 bg-[#14111B] p-4">
          {audit.scenario !== 'episode' ? <p className="text-sm text-amber-300">حالة تدريب مقصودة داخل المعاينة.</p> : null}
          <Comparison audit={audit} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={reviewed} onClick={() => save(true)}>
              {audit.scenario === 'episode' && audit.afterOffset !== null ? 'اعتمد في المعاينة' : 'اعتمد نتيجة الفحص'}
            </button>
            <button type="button" className={button} disabled={reviewed} onClick={() => save(false)}>ارفض النتيجة</button>
          </div>
        </section>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {session.feedback.length > 0 ? (
          <button type="button" className={button} onClick={downloadFeedback}>تحميل قراراتي ({session.feedback.length})</button>
        ) : null}
        {session.offset !== 0 ? (
          <button type="button" className={button} onClick={() => {
            try {
              onChange(resetW22Preview());
              setAudit(null);
              setNotice('رجعت المعاينة لوضعها الأصلي.');
            } catch {
              setNotice('تعذّر حفظ التراجع في المتصفح.');
            }
          }}>ارجع لمعاينة الحلقة الأصلية</button>
        ) : null}
        {notice ? <p role="status" className="text-sm text-amber-300">{notice}</p> : null}
      </div>
    </main>
  );
}

function Comparison({ audit }: { audit: W22Audit }) {
  const [time, setTime] = useState(audit.before[1]?.time ?? audit.start);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setTime((current) => current + 1 / 24 >= audit.end ? audit.start : current + 1 / 24);
    }, 1000 / 24);
    return () => window.clearInterval(timer);
  }, [playing, audit.start, audit.end]);

  return (
    <>
      <div className="grid gap-3 md:grid-cols-2">
        <figure className="min-w-0 space-y-1">
          <figcaption className="text-sm font-semibold">{audit.afterOffset === null ? 'المعاينة الحالية' : 'قبل'}</figcaption>
          <EpisodeStage episodeId="wwi-homecoming" t={time} w22PatientOffset={audit.beforeOffset} showSubtitles={false} />
        </figure>
        {audit.afterOffset !== null ? (
          <figure className="min-w-0 space-y-1">
            <figcaption className="text-sm font-semibold">بعد اقتراح Xero</figcaption>
            <EpisodeStage episodeId="wwi-homecoming" t={time} w22PatientOffset={audit.afterOffset} showSubtitles={false} />
          </figure>
        ) : null}
      </div>
      <div className="my-2 flex items-center gap-3">
        <button type="button" className={button} onClick={() => setPlaying((current) => !current)}>{playing ? 'إيقاف' : 'شغّل المقارنة'}</button>
        <input aria-label="توقيت المقارنة" dir="ltr" className="min-w-0 flex-1" type="range" min={audit.start} max={audit.end} step={0.01} value={time} onChange={(event) => { setPlaying(false); setTime(Number(event.target.value)); }} />
        <time dir="ltr" className="font-mono-tab text-sm">{formatTime(time)}</time>
      </div>
      <table className="w-full text-right text-sm">
        <thead className="text-[#ABA2B8]"><tr><th scope="col">التوقيت</th><th scope="col">الفحص</th>{audit.after ? <th scope="col">بعد التصحيح</th> : null}</tr></thead>
        <tbody>
          {audit.before.map((reading, index) => (
            <tr key={reading.time} className="border-t border-white/10">
              <td className="py-2">
                <button type="button" className="font-mono-tab text-amber-300" dir="ltr" onClick={() => { setPlaying(false); setTime(reading.time); }}>{formatTime(reading.time)}</button>
              </td>
              <td>{labels[reading.label]}</td>
              {audit.after ? <td>{labels[audit.after[index].label]}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
