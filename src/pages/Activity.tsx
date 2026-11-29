import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { ErrorAlert, formatDate } from '../components/ui';
import type { AuditEntry } from '../types';

const LABEL: Record<string, string> = {
  'auth.login': 'Signed in',
  'auth.login_failed': 'Failed sign-in',
  'auth.account_locked': 'Account locked after failed sign-ins',
  'auth.password_changed': 'Changed password',
  'auth.refresh_reuse_detected': 'Suspicious session reuse: signed out everywhere',
  'user.created': 'Created account',
  'user.updated': 'Updated account',
  'user.deactivated': 'Deactivated account',
  'user.reactivated': 'Reactivated account',
  'user.password_reset': 'Reset password',
  'school.created': 'Registered school',
  'school.updated': 'Updated school',
  'school.deactivated': 'Deactivated school',
  'school.reactivated': 'Reactivated school',
  'auth.password_ok_code_needed': 'Password accepted, code requested',
  'auth.recovery_code_used': 'Signed in with a recovery code',
  'auth.recovery_codes_replaced': 'Made new recovery codes',
  'auth.two_step_enabled': 'Turned on two-step sign-in',
  'auth.two_step_disabled': 'Turned off two-step sign-in',
  'user.two_step_reset': 'Reset two-step sign-in',
  'ai.asked': 'Asked EduOS',
  'ai.deployment.briefed': 'Wrote a deployment briefing',
  'ai.remarks.drafted': 'Drafted remarks with AI',
  'attendance.taken': 'Took the register',
  'attendance.updated': 'Corrected the register',
  'class.created': 'Added a class',
  'class.updated': 'Updated a class',
  'class.removed': 'Removed a class',
  'exams.timetable_saved': 'Saved the exam timetable',
  'grading.updated': 'Changed the grading system',
  'grading.reset': 'Reset the grading system',
  'holiday.created': 'Added a holiday',
  'holiday.national_added': 'Added national holidays',
  'holiday.removed': 'Removed a holiday',
  'indicators.exported': 'Downloaded indicators',
  'records.exported': 'Downloaded exam records',
  'inspection.recorded': 'Recorded an inspection',
  'inspection.follow_up': 'Updated an inspection follow-up',
  'inspection.photo_added': 'Added an inspection photo',
  'notice.sent': 'Sent a notice',
  'population.saved': 'Saved population estimates',
  'remarks.saved': 'Saved report card remarks',
  'results.released': 'Released results',
  'scores.saved': 'Saved scores',
  'scores.submitted': 'Submitted scores for approval',
  'scores.approved': 'Approved scores',
  'scores.returned': 'Returned scores to the teacher',
  'session.created': 'Added a session',
  'session.made_current': 'Made a session current',
  'term.created': 'Added a term',
  'term.updated': 'Updated a term',
  'term.made_current': 'Made a term current',
  'term.resumption_announced': 'Announced resumption',
  'sms.test': 'Sent a test text',
  'sms.absence_on': 'Turned on absence texts',
  'sms.absence_off': 'Turned off absence texts',
  'sms.results_on': 'Turned on report card texts',
  'sms.results_off': 'Turned off report card texts',
  'staff.created': 'Added staff',
  'staff.updated': 'Updated a staff record',
  'staff.posted': 'Posted staff to a school',
  'staff.qualification_added': 'Added a qualification',
  'staff.training_added': 'Added training',
  'staff.register_saved': 'Saved the staff register',
  'staff.account_linked': 'Linked a sign-in account to staff',
  'staff.account_unlinked': 'Unlinked a staff sign-in account',
  'staff.transfer_requested': 'Requested a staff transfer',
  'staff.transfer_approved': 'Approved a staff transfer',
  'staff.transfer_rejected': 'Rejected a staff transfer',
  'staff.transfer_cancelled': 'Cancelled a staff transfer',
  'student.enrolled': 'Enrolled a student',
  'student.updated': 'Updated a student',
  'student.withdrawn': 'Withdrew a student',
  'student.placed': 'Placed a student in a class',
  'student.moved': 'Moved a student to another class',
  'student.unplaced': 'Removed a student from a class',
  'student.guardian_added': 'Linked a parent',
  'student.guardian_removed': 'Unlinked a parent',
  'students.imported': 'Imported students',
  'students.auto_allocated': 'Auto-allocated classes',
  'subject.added': 'Added a subject',
  'subject.removed': 'Removed a subject',
  'subject.teacher_set': 'Set a subject teacher',
  'transfer.requested': 'Started a student transfer',
  'transfer.accepted': 'Accepted a student transfer',
  'transfer.received': 'Received a student transfer',
  'transfer.rejected': 'Rejected a student transfer',
  'transfer.cancelled': 'Cancelled a student transfer',
};

/** Any action without a label still reads as words: "results.released" would read "Results: released". */
const describe = (action: string) => LABEL[action] ?? (action.charAt(0).toUpperCase() + action.slice(1)).replace('.', ': ').replace(/[._]/g, ' ');

const SEVERE = new Set(['auth.account_locked', 'auth.refresh_reuse_detected']);

export function Activity() {
  const { user } = useAuth();
  const [rows, setRows] = useState<AuditEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<AuditEntry[]>('/audit?take=200').then(setRows).catch((e) => setError(e.message));
  }, []);

  return (
    <>
      <div className="head">
        <div>
          <h1>Activity</h1>
          <p>
            Sign-ins and changes{user?.role === 'SCHOOL_ADMIN' ? ' at your school' : ' across the system'}. The latest 200 events are shown.
          </p>
        </div>
      </div>
      <ErrorAlert error={error} />
      <div className="card tbl">
        <table>
          <thead>
            <tr><th>When</th><th>Who</th><th>What</th><th>Account</th><th>IP address</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="small" style={{ whiteSpace: 'nowrap' }}>{formatDate(r.createdAt)}</td>
                <td>{r.actorName ?? <span className="muted">Unknown</span>}</td>
                <td>
                  {SEVERE.has(r.action) ? <span className="pill p-bad">{describe(r.action)}</span> : describe(r.action)}
                  {r.action === 'school.created' && r.meta?.code ? <span className="mono small"> {String(r.meta.code)}</span> : null}
                </td>
                <td>{r.targetName ?? ''}</td>
                <td className="mono small">{r.ip ?? ''}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="muted">No activity yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
