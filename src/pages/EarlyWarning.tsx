import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { ErrorAlert, pct } from '../components/ui';
import { isOversight } from '../roles';

type Level = 'HIGH' | 'MEDIUM' | 'LOW';
interface PupilRow {
  studentId: string;
  name: string;
  learnerId: string;
  classId: string;
  className: string;
  risk: number;
  level: Level;
  reasons: string[];
  insufficient: boolean;
  signals: { attendanceRate: number | null; latestAverage: number | null; previousAverage: number | null; absenceStreak: number };
}
interface PupilsView {
  model: string;
  term: string | null;
  session: string;
  school: { id: string; name: string; lga: string } | null;
  classes: { id: string; name: string }[];
  pupils: PupilRow[];
  counts: { HIGH: number; MEDIUM: number; checked: number };
}
interface SchoolRow {
  id: string;
  name: string;
  code: string;
  lga: string;
  level: Level;
  reasons: string[];
  projectedPassRate: number | null;
  passRates: number[];
  attendanceLast4Weeks: number | null;
  highRiskPupils: number;
  pupils: number;
}
interface SchoolsView {
  model: string;
  session: string;
  term: string | null;
  schools: SchoolRow[];
  counts: { HIGH: number; MEDIUM: number; checked: number };
}

const LEVEL = { HIGH: { label: 'High risk', pill: 'p-bad' }, MEDIUM: { label: 'Some risk', pill: 'p-warn' }, LOW: { label: 'Low', pill: 'p-good' } } as const;

function Note({ model }: { model: string }) {
  return (
    <p className="small muted mt">
      How this works: each pupil gets points for low attendance this term, recent absences, absences in a row, an average below the pass mark, a falling
      average and failing several subjects (approved scores only). The points become a 0 to 100 risk score; 70 or more is high risk. It is a prompt to
      check in with the pupil and family, not a judgement. Model {model}; it will be re-tuned once a year of pilot data is in.
    </p>
  );
}

function Pupils({ schoolId }: { schoolId?: string }) {
  const [classId, setClassId] = useState('');
  const [data, setData] = useState<PupilsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setData(null);
    const qs = new URLSearchParams();
    if (schoolId) qs.set('schoolId', schoolId);
    if (classId) qs.set('classId', classId);
    api<PupilsView>(`/ai/early-warning/pupils?${qs}`).then(setData).catch((e) => setError(e.message));
  }, [schoolId, classId]);
  if (!data) return error ? <ErrorAlert error={error} /> : <p className="muted">Checking pupils…</p>;
  return (
    <>
      {data.school && <p className="small">{data.school.name} · {data.school.lga} LGA{schoolId && <> · <Link to="/early-warning">← All schools</Link></>}</p>}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="card kpi"><div className="k">High risk</div><div className="v">{data.counts.HIGH}</div></div>
        <div className="card kpi"><div className="k">Some risk</div><div className="v">{data.counts.MEDIUM}</div></div>
        <div className="card kpi"><div className="k">Pupils checked</div><div className="v">{data.counts.checked}</div></div>
        <div className="card kpi"><div className="k">Term</div><div className="v" style={{ fontSize: '1.1rem' }}>{data.term ?? '–'}<br /><span className="small muted">{data.session}</span></div></div>
      </div>
      {data.classes.length > 1 && (
        <p className="row">
          <label className="small" htmlFor="ew-class">Class</label>
          <select id="ew-class" className="inline" value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">All classes</option>
            {data.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </p>
      )}
      {data.pupils.length === 0 ? (
        <div className="alert ok">No pupils are showing warning signs. Keep the registers and scores up to date so this stays accurate.</div>
      ) : (
        <div className="tbl">
          <table>
            <thead><tr><th>Pupil</th><th>Class</th><th>Risk</th><th>Why</th><th className="num">Attendance</th><th className="num">Average</th></tr></thead>
            <tbody>
              {data.pupils.map((p) => (
                <tr key={p.studentId}>
                  <td><Link to={`/students/${p.studentId}`}>{p.name}</Link><br /><span className="small muted mono">{p.learnerId}</span></td>
                  <td>{p.className}</td>
                  <td><span className={`pill ${LEVEL[p.level].pill}`}>{LEVEL[p.level].label} · {p.risk}</span></td>
                  <td><ul className="reasons small">{p.reasons.map((r) => <li key={r}>{r}</li>)}</ul></td>
                  <td className="num">{pct(p.signals.attendanceRate)}</td>
                  <td className="num">{p.signals.latestAverage ?? '–'}{p.signals.previousAverage !== null && p.signals.latestAverage !== null ? <span className="small muted"> (was {p.signals.previousAverage})</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Note model={data.model} />
    </>
  );
}

function Schools() {
  const [data, setData] = useState<SchoolsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<SchoolsView>('/ai/early-warning/schools').then(setData).catch((e) => setError(e.message));
  }, []);
  if (!data) return error ? <ErrorAlert error={error} /> : <p className="muted">Checking schools…</p>;
  return (
    <>
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="card kpi"><div className="k">Schools at high risk</div><div className="v">{data.counts.HIGH}</div></div>
        <div className="card kpi"><div className="k">Schools to watch</div><div className="v">{data.counts.MEDIUM}</div></div>
        <div className="card kpi"><div className="k">Schools checked</div><div className="v">{data.counts.checked}</div></div>
        <div className="card kpi"><div className="k">Session</div><div className="v" style={{ fontSize: '1.1rem' }}>{data.session}<br /><span className="small muted">{data.term ?? ''}</span></div></div>
      </div>
      {data.schools.length === 0 ? (
        <div className="alert ok">No schools are showing warning signs right now.</div>
      ) : (
        <div className="tbl">
          <table>
            <thead><tr><th>School</th><th>LGA</th><th>Outlook</th><th>Why</th><th className="num">Pass rate next term</th><th className="num">Pupils at high risk</th><th /></tr></thead>
            <tbody>
              {data.schools.map((s) => (
                <tr key={s.id}>
                  <td><Link to={`/schools/${s.id}`}>{s.name}</Link><br /><span className="small muted mono">{s.code}</span></td>
                  <td>{s.lga}</td>
                  <td><span className={`pill ${LEVEL[s.level].pill}`}>{s.level === 'HIGH' ? 'Heading for trouble' : 'Watch'}</span></td>
                  <td><ul className="reasons small">{s.reasons.map((r) => <li key={r}>{r}</li>)}</ul></td>
                  <td className="num">{s.projectedPassRate === null ? '–' : `≈ ${s.projectedPassRate}%`}{s.passRates.length ? <><br /><span className="small muted">now {s.passRates.at(-1)}%</span></> : null}</td>
                  <td className="num">{s.highRiskPupils} of {s.pupils}</td>
                  <td><Link className="btn sm" to={`/early-warning?school=${s.id}`}>Pupils</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="small muted mt">
        "Pass rate next term" continues the line through the school's last four terms of released results. Schools are flagged when that line falls below 50%, the
        pass rate fell 10 points or more, attendance dropped over the last four weeks, or at least one pupil in ten is at high risk.
      </p>
    </>
  );
}

/** Early warning: pupils at risk of failing or dropping out, and schools heading into difficulty. */
export function EarlyWarning() {
  const { user } = useAuth();
  const [search] = useSearchParams();
  const school = search.get('school') ?? undefined;
  const oversight = isOversight(user!.role);
  return (
    <>
      <div className="head">
        <div>
          <h1>Early warning <span className="ai-tag">AI</span></h1>
          <p>{oversight && !school ? 'Schools whose results or attendance are heading the wrong way, so support can reach them before the end of term.' : 'Pupils showing signs of falling behind or dropping out, so the school can act early.'}</p>
        </div>
      </div>
      {oversight && !school ? <Schools /> : <Pupils schoolId={oversight ? school : undefined} />}
    </>
  );
}
