import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { ErrorAlert } from '../components/ui';
import type { AiStatus } from './AskEduOS';

interface SchoolRef { id: string; name: string; code: string; lga: string }
interface Plan {
  scope: string;
  rule: string;
  options: { withinLga: boolean; maxKm: number; subject: string | null };
  summary: { shortfallBefore: number; shortfallAfter: number; closedPct: number | null; moves: number };
  bySubject: { subject: string; code: string; before: number; after: number }[];
  moves: { staffId: string; staff: string; staffNumber: string; subject: string; from: SchoolRef; to: SchoolRef; distanceKm: number | null; sameLga: boolean }[];
  stillShort: { school: SchoolRef; subject: string; pupils: number; needed: number; teachers: number; afterMoves: number }[];
}
interface Subject { code: string; name: string }
/** Primary-only subjects: deployment advice covers junior and senior secondary. */
const PRIMARY_ONLY = ['BST', 'NVE', 'PVS'];

const LGAS = ['Aiyedaade', 'Aiyedire', 'Atakumosa East', 'Atakumosa West', 'Boluwaduro', 'Boripe', 'Ede North', 'Ede South', 'Egbedore', 'Ejigbo', 'Ife Central', 'Ife East', 'Ife North', 'Ife South', 'Ifedayo', 'Ifelodun', 'Ila', 'Ilesa East', 'Ilesa West', 'Irepodun', 'Irewole', 'Isokan', 'Iwo', 'Obokun', 'Odo Otin', 'Ola Oluwa', 'Olorunda', 'Oriade', 'Orolu', 'Osogbo'];

/** Teacher deployment advice: postings that would close subject shortages, nearest first. */
export function Deployment() {
  const { user } = useAuth();
  const lgaLocked = !!user?.lga;
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [form, setForm] = useState({ subject: '', lga: '', withinLga: false, maxKm: 60 });
  const [plan, setPlan] = useState<Plan | null>(null);
  const [brief, setBrief] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [briefing, setBriefing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const query = () => {
    const qs = new URLSearchParams();
    if (form.subject) qs.set('subject', form.subject);
    if (form.lga && !lgaLocked) qs.set('lga', form.lga);
    if (form.withinLga) qs.set('withinLga', 'true');
    qs.set('maxKm', String(form.maxKm));
    return qs;
  };
  async function load(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    setBrief(null);
    try {
      setPlan(await api<Plan>(`/ai/deployment?${query()}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That did not work.');
    } finally {
      setBusy(false);
    }
  }
  async function writeBrief() {
    setBriefing(true);
    setError(null);
    try {
      const body = Object.fromEntries(query());
      const r = await api<{ brief: string }>('/ai/deployment/brief', { method: 'POST', json: { ...body, withinLga: form.withinLga, maxKm: form.maxKm } });
      setBrief(r.brief);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That did not work.');
    } finally {
      setBriefing(false);
    }
  }

  useEffect(() => {
    api<Subject[]>('/subjects').then((s) => setSubjects(s.filter((x) => !PRIMARY_ONLY.includes(x.code)))).catch(() => setSubjects([]));
    api<AiStatus>('/ai/status').then(setStatus).catch(() => undefined);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className="head">
        <div>
          <h1>Teacher deployment advice <span className="ai-tag">AI</span></h1>
          <p>Postings that would close subject teacher shortages{lgaLocked ? ` within ${user!.lga} LGA` : ''}, moving teachers from schools with more than their pupils need to the nearest schools that are short. No school is left short by a move.</p>
        </div>
      </div>
      <ErrorAlert error={error} />
      <form className="card row" style={{ flexWrap: 'wrap', gap: 12, marginBottom: 14 }} onSubmit={load}>
        <label className="small">Subject{' '}
          <select className="inline" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}>
            <option value="">All subjects</option>
            {subjects.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
          </select>
        </label>
        {!lgaLocked && (
          <label className="small">Shortages in{' '}
            <select className="inline" value={form.lga} onChange={(e) => setForm({ ...form, lga: e.target.value })}>
              <option value="">All LGAs</option>
              {LGAS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
        )}
        {!lgaLocked && (
          <label className="small row" style={{ gap: 6 }}>
            <input type="checkbox" checked={form.withinLga} onChange={(e) => setForm({ ...form, withinLga: e.target.checked })} /> Keep teachers within their LGA
          </label>
        )}
        <label className="small">Furthest move{' '}
          <select className="inline" value={form.maxKm} onChange={(e) => setForm({ ...form, maxKm: Number(e.target.value) })}>
            {[20, 40, 60, 100, 200].map((k) => <option key={k} value={k}>{k} km</option>)}
          </select>
        </label>
        <button className="btn pri" type="submit" disabled={busy}>{busy ? 'Working it out…' : 'Show suggestions'}</button>
      </form>

      {plan && (
        <>
          <div className="grid g4" style={{ marginBottom: 14 }}>
            <div className="card kpi"><div className="k">Teachers short now</div><div className="v">{plan.summary.shortfallBefore}</div></div>
            <div className="card kpi"><div className="k">Suggested postings</div><div className="v">{plan.summary.moves}</div></div>
            <div className="card kpi"><div className="k">Short after postings</div><div className="v">{plan.summary.shortfallAfter}</div></div>
            <div className="card kpi"><div className="k">Gap closed</div><div className="v">{plan.summary.closedPct === null ? '–' : `${plan.summary.closedPct}%`}</div></div>
          </div>

          <div className="card" style={{ marginBottom: 14 }}>
            <div className="row between">
              <h2 style={{ margin: 0 }}>Briefing note</h2>
              <button className="btn sm" type="button" disabled={briefing || !status?.enabled || !plan.summary.shortfallBefore} onClick={writeBrief} title={status?.enabled ? undefined : 'Needs the OpenRouter key on the server'}>
                {briefing ? 'Writing…' : brief ? 'Write again' : 'Write a briefing'}
              </button>
            </div>
            {brief ? (
              <>
                <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{brief}</p>
                <button className="btn sm" type="button" onClick={() => navigator.clipboard?.writeText(brief)}>Copy</button>
                <p className="small muted">Written by AI from the totals above (no teachers' names were sent). Check it before it goes in a memo.</p>
              </>
            ) : (
              <p className="small muted">A short note for the Commissioner or a memo, written from these figures.{status && !status.enabled ? ' Needs the AI service to be switched on.' : ''}</p>
            )}
          </div>

          {plan.bySubject.length > 0 && (
            <div className="card" style={{ marginBottom: 14 }}>
              <h2 style={{ marginTop: 0 }}>By subject</h2>
              <div className="tbl">
                <table>
                  <thead><tr><th>Subject</th><th className="num">Teachers short now</th><th className="num">After postings</th></tr></thead>
                  <tbody>{plan.bySubject.map((b) => <tr key={b.code}><td>{b.subject}</td><td className="num">{b.before}</td><td className="num">{b.after}</td></tr>)}</tbody>
                </table>
              </div>
            </div>
          )}

          <div className="card" style={{ marginBottom: 14 }}>
            <h2 style={{ marginTop: 0 }}>Suggested postings</h2>
            {plan.moves.length === 0 ? (
              <p className="muted">No postings can close these gaps without leaving another school short. The remaining gaps need new teachers.</p>
            ) : (
              <div className="tbl">
                <table>
                  <thead><tr><th>Teacher</th><th>Subject</th><th>From</th><th>To</th><th className="num">Distance</th></tr></thead>
                  <tbody>
                    {plan.moves.map((m) => (
                      <tr key={m.staffId}>
                        <td><Link to={`/staff/${m.staffId}`}>{m.staff}</Link><br /><span className="small muted mono">{m.staffNumber}</span></td>
                        <td>{m.subject}</td>
                        <td>{m.from.name}<br /><span className="small muted">{m.from.lga}</span></td>
                        <td>{m.to.name}<br /><span className="small muted">{m.to.lga}{m.sameLga ? '' : ' · another LGA'}</span></td>
                        <td className="num">{m.distanceKm === null ? 'unknown' : `${m.distanceKm} km`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="small muted mt">{plan.rule} Distances are straight lines between schools' map locations; "unknown" means a school has no location yet. Talk to the schools and teachers before posting anyone.</p>
          </div>

          {plan.stillShort.length > 0 && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Still short after these postings</h2>
              <p className="small muted">These gaps need new teachers or volunteers.</p>
              <div className="tbl">
                <table>
                  <thead><tr><th>School</th><th>Subject</th><th className="num">Pupils</th><th className="num">Teachers</th><th className="num">Still needed</th></tr></thead>
                  <tbody>
                    {plan.stillShort.map((s, i) => (
                      <tr key={i}><td><Link to={`/schools/${s.school.id}`}>{s.school.name}</Link><br /><span className="small muted">{s.school.lga}</span></td><td>{s.subject}</td><td className="num">{s.pupils}</td><td className="num">{s.teachers}</td><td className="num">{s.afterMoves}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
