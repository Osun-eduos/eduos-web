import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

interface Finding {
  code: string;
  severity: 'high' | 'medium' | 'info';
  title: string;
  detail: string;
  students: { id: string; name: string }[];
}
interface SheetCheck {
  sheetId: string;
  subject: string;
  class: string;
  status: string;
  summary: { high: number; medium: number; info: number };
  findings: Finding[];
}
interface Pending {
  term: { id: string; name: string } | null;
  sheets: { sheetId: string; classSubjectId: string; classId: string; class: string; subject: string; status: string; summary: { high: number; medium: number; info: number }; top: string | null }[];
}

const LABEL = { high: 'Check before approving', medium: 'Worth a look', info: 'For information' } as const;

/** Integrity checks on one score sheet, shown above the marks to the school administrator and teachers. */
export function IntegrityPanel({ sheetId, refresh }: { sheetId: string; refresh?: unknown }) {
  const [data, setData] = useState<SheetCheck | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    api<SheetCheck>(`/ai/integrity/sheets/${sheetId}`).then((d) => {
      setData(d);
      setOpen(d.summary.high > 0);
    }).catch(() => setData(null));
  }, [sheetId, refresh]);
  if (!data) return null;
  const { high, medium, info } = data.summary;
  if (!high && !medium && !info) {
    return <div className="alert ok" style={{ marginBottom: 10 }}>Integrity checks: nothing unusual in these scores.</div>;
  }
  return (
    <div className={`alert ${high ? 'err' : 'info'}`} style={{ marginBottom: 10 }}>
      <div className="row between">
        <span>
          <b>Integrity checks <span className="ai-tag">AI</span></b>{' '}
          {[high && `${high} to check before approving`, medium && `${medium} worth a look`, info && `${info} for information`].filter(Boolean).join(' · ')}
        </span>
        <button className="btn sm" type="button" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Hide' : 'Show'}</button>
      </div>
      {open && (
        <div className="findings mt">
          {data.findings.map((f, i) => (
            <div key={i} className={`finding ${f.severity}`} style={{ background: 'var(--surface)', color: 'var(--ink)' }}>
              <b>{f.title}</b>
              <span className="small muted">{LABEL[f.severity]}. </span>
              <span className="small">{f.detail}</span>
              {f.students.length > 0 && <p className="small" style={{ margin: '6px 0 0' }}>Pupils: {f.students.map((s) => s.name).join(', ')}{f.students.length === 30 ? '…' : ''}</p>}
            </div>
          ))}
          <p className="small muted" style={{ margin: 0 }}>These checks look for patterns that often mean a slip or a copied column. They are prompts to look again, not proof of anything.</p>
        </div>
      )}
    </div>
  );
}

/** For the school administrator: submitted sheets this term where the checks found something. */
export function PendingChecks({ refresh }: { refresh?: unknown }) {
  const [data, setData] = useState<Pending | null>(null);
  useEffect(() => {
    api<Pending>('/ai/integrity/pending').then(setData).catch(() => setData(null));
  }, [refresh]);
  if (!data || !data.sheets.length) return null;
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <h2 style={{ marginTop: 0 }}>Integrity checks <span className="ai-tag">AI</span></h2>
      <p className="small muted">These score sheets have patterns worth a second look before you approve or release them.</p>
      <div className="tbl"><table>
        <thead><tr><th>Class</th><th>Subject</th><th>What was found</th><th>Status</th><th /></tr></thead>
        <tbody>
          {data.sheets.map((s) => (
            <tr key={s.sheetId}>
              <td>{s.class}</td>
              <td>{s.subject}</td>
              <td>{s.summary.high ? <span className="pill p-bad">{s.summary.high} to check</span> : <span className="pill p-warn">{s.summary.medium} worth a look</span>} <span className="small">{s.top}</span></td>
              <td className="small">{s.status === 'SUBMITTED' ? 'Awaiting approval' : 'Approved'}</td>
              <td><Link className="btn sm" to={`/scores/${s.classSubjectId}`}>Open</Link></td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </div>
  );
}
