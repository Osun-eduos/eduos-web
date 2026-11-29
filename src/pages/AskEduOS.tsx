import { FormEvent, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { BarChart, LineChart } from '../components/charts';
import { ErrorAlert } from '../components/ui';

interface Answer {
  answer: string;
  table: { columns: string[]; rows: (string | number | null)[][] } | null;
  chart: { type: 'bar' | 'line'; title: string; unit: string; labels: string[]; series: { name: string; values: (number | null)[] }[] } | null;
  followUps: string[];
  sources: string[];
}
interface Turn {
  question: string;
  answer?: Answer;
  error?: string;
}
export interface AiStatus {
  enabled: boolean;
  model: string | null;
  usage?: { requests: number; costUsd: number; dailyRequestsPerUser: number; monthlyBudgetUsd: number };
}

const STARTERS_STATE = [
  'Which LGAs had the lowest pass rate last term?',
  'How does attendance compare between girls and boys this term?',
  'Which subjects are we most short of teachers for?',
  'Which schools have not released this term’s results yet?',
  'How has the pass rate changed over the last three sessions?',
  'Compare Osogbo, Ilesa East and Iwo on attendance and results.',
];
const STARTERS_LGA = [
  'Which of my schools most need support, and why?',
  'What is our pass rate in Mathematics and English this session?',
  'Which schools have not released this term’s results yet?',
  'Which subjects are we most short of teachers for?',
];

const COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--muted)'];

function AnswerView({ a, onAsk, busy }: { a: Answer; onAsk: (q: string) => void; busy: boolean }) {
  return (
    <div className="card ask-a">
      <p>{a.answer}</p>
      {a.chart && (
        <div>
          {a.chart.title && <h3 className="small" style={{ margin: '0 0 8px' }}>{a.chart.title}</h3>}
          {a.chart.type === 'line' ? (
            <LineChart labels={a.chart.labels} lines={a.chart.series.map((s, i) => ({ name: s.name, color: COLORS[i], values: s.values }))} suffix={a.chart.unit} max={a.chart.unit === '%' ? 100 : undefined} label={a.chart.title || 'Chart'} />
          ) : (
            <BarChart labels={a.chart.labels} series={a.chart.series} suffix={a.chart.unit} label={a.chart.title || 'Chart'} />
          )}
        </div>
      )}
      {a.table && (
        <div className="tbl">
          <table>
            <thead><tr>{a.table.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>
              {a.table.rows.map((r, i) => (
                <tr key={i}>{r.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : undefined}>{v === null ? '–' : typeof v === 'number' ? v.toLocaleString('en-NG') : v}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {a.sources.length > 0 && <p className="ask-sources">From EduOS: {a.sources.join(' · ')}</p>}
      {a.followUps.length > 0 && (
        <div className="chips">
          {a.followUps.map((f) => <button key={f} type="button" className="chip" disabled={busy} onClick={() => onAsk(f)}>{f}</button>)}
        </div>
      )}
    </div>
  );
}

/** Ask EduOS: questions about the state's (or an LGA's) schools in plain English, answered from EduOS figures. */
export function AskEduOS() {
  const { user } = useAuth();
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<AiStatus>('/ai/status').then(setStatus).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns, busy]);

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    setQ('');
    setError(null);
    const history = turns
      .filter((t) => t.answer)
      .slice(-3)
      .flatMap((t) => [{ role: 'user' as const, content: t.question }, { role: 'assistant' as const, content: t.answer!.answer }]);
    setTurns((t) => [...t, { question: text }]);
    setBusy(true);
    try {
      const a = await api<Answer>('/ai/ask', { method: 'POST', json: { question: text, history } });
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, answer: a } : x)));
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'That did not work. Try again.';
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, error: msg } : x)));
    } finally {
      setBusy(false);
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    ask(q);
  };
  const starters = user?.role === 'LGA_OFFICER' || (user?.role === 'INSPECTOR' && user.lga) ? STARTERS_LGA : STARTERS_STATE;

  return (
    <>
      <div className="head">
        <div>
          <h1>Ask EduOS <span className="ai-tag">AI</span></h1>
          <p>Ask about enrolment, attendance, results, teachers and schools{user?.lga ? ` in ${user.lga} LGA` : ' across Osun State'}. Answers use only the EduOS figures you can already see.</p>
        </div>
        {turns.length > 0 && <button className="btn sm" type="button" disabled={busy} onClick={() => setTurns([])}>New conversation</button>}
      </div>
      <ErrorAlert error={error} />
      {status && !status.enabled && (
        <div className="alert info" style={{ marginBottom: 12 }}>
          Ask EduOS is not switched on yet. A Ministry administrator needs to add the OpenRouter key on the server.
        </div>
      )}

      <div className="ask-thread" aria-live="polite">
        {turns.length === 0 && (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Try asking</h2>
            <div className="chips">
              {starters.map((s) => <button key={s} type="button" className="chip" disabled={busy || status?.enabled === false} onClick={() => ask(s)}>{s}</button>)}
            </div>
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} style={{ display: 'grid', gap: 10 }}>
            <div className="ask-q">{t.question}</div>
            {t.answer && <AnswerView a={t.answer} onAsk={ask} busy={busy} />}
            {t.error && <div className="alert err">{t.error}</div>}
            {!t.answer && !t.error && busy && i === turns.length - 1 && (
              <div className="card"><span className="thinking" aria-label="Working out the answer"><i /><i /><i /> Reading the figures…</span></div>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>

      <form className="ask-box" onSubmit={submit}>
        <textarea
          aria-label="Your question"
          placeholder="Ask a question about your schools…"
          maxLength={1000}
          value={q}
          disabled={status?.enabled === false}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              ask(q);
            }
          }}
        />
        <button className="btn pri" type="submit" disabled={busy || !q.trim() || status?.enabled === false}>{busy ? 'Thinking…' : 'Ask'}</button>
      </form>
      <p className="small muted mt">
        AI can make mistakes. Check important figures on the dashboard before you act on them. Your questions are recorded in the activity log; pupils’ names are
        never sent to the AI service.
      </p>
    </>
  );
}
