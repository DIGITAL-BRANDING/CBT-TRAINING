import { useState } from 'react';
import { api, messageOf } from './api';
import type { AuthState } from './types';
import { Icon } from './visuals';
import { resultBoards } from './result-services';
import './admin-workspace.css';

type ImportReport = {
  committed: boolean; total: number; valid: number; failed: number; created: number; updated: number;
  errors: { row: number; messages: string[] }[]; errorsTruncated?: boolean; reason?: string;
};

function downloadTemplate() {
  const csv = 'exam_body,subject,question,option_a,option_b,option_c,option_d,correct,topic,year,explanation,difficulty,source\n';
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'kindness-cbt-questions-template.csv'; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdminWorkspace({ auth, onAuth }: { auth: AuthState | null; onAuth: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [publish, setPublish] = useState(false);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function runImport(commit: boolean) {
    if (!auth) { onAuth(); return; }
    if (!file || busy) return;
    if (file.size > 10 * 1024 * 1024 || !/\.(csv|xlsx)$/i.test(file.name)) {
      setError('Choose a CSV or XLSX file up to 10 MB.'); return;
    }
    const form = new FormData(); form.append('file', file);
    setBusy(true); setError('');
    try {
      const query = commit ? '?commit=true&strict=true' + (publish ? '&publish=true' : '') : '';
      setReport(await api<ImportReport>('/admin/import/questions' + query, { method: 'POST', token: auth.token, body: form }));
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }

  return <div className="content-page admin-workspace">
    <div className="page-title"><span className="eyebrow">STAFF WORKSPACE</span><h1>Admin dashboard</h1>
      <p>Manage question imports and view the status of student services.</p></div>
    {!auth && <div className="banner admin-signin"><span>Sign in with an existing staff account to import questions.</span>
      <button className="button primary" onClick={onAuth}>Sign in</button></div>}
    <section className="panel admin-section">
      <div className="admin-section-heading"><div><h2>Question imports</h2><p>Validate a CSV or XLSX file before saving questions.</p></div>
        <button className="text-button" onClick={downloadTemplate}><Icon name="download" size={17}/> CSV template</button></div>
      <label className="admin-file">Question file<input type="file" accept=".csv,.xlsx" disabled={busy} onChange={e => {
        setFile(e.target.files?.[0] || null); setReport(null); setError('');
      }}/></label>
      <label className="admin-checkbox"><input type="checkbox" checked={publish} disabled={busy} onChange={e => { setPublish(e.target.checked); setReport(null); }}/>
        Publish imported questions immediately</label>
      <div className="admin-actions">
        <button className="button secondary" disabled={!file || busy} onClick={() => { void runImport(false); }}>{busy ? 'Working…' : 'Validate file'}</button>
        <button className="button primary" disabled={!file || busy || !report || report.committed || report.failed > 0 || report.valid === 0} onClick={() => { void runImport(true); }}>Save import</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {report && <div className="admin-report" role="status"><strong>{report.committed ? 'Import saved' : 'Validation complete'}</strong>
        <p>{report.total} rows · {report.valid} valid · {report.failed} failed</p>
        {report.committed && <p>{report.created} created · {report.updated} updated</p>}
        {!!report.errors.length && <ul>{report.errors.map((item, index) => <li key={index}>Row {item.row} · {item.messages.join('. ')}</li>)}</ul>}
        {report.errorsTruncated && <p>Additional errors were omitted from the report.</p>}
      </div>}
    </section>
    <section className="panel admin-section"><h2>Result services</h2><p>K-Tech integration is awaiting provider documentation.</p>
      <div className="admin-service-list">{resultBoards.map(board => <div key={board}><strong>{board}</strong><span>Not connected</span></div>)}</div>
    </section>
  </div>;
}
