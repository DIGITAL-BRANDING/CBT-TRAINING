import React, { useEffect, useState } from 'react';
import { ApiClient } from 'adminjs';
import { Box, Button, H2, H4, Label, MessageBox, Table, TableBody, TableCell, TableHead, TableRow, Text } from '@adminjs/design-system';

const api = new ApiClient();
const MAX_BYTES = 10 * 1024 * 1024;

function base64Of(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

export default function QuestionImportPage() {
  const [file, setFile] = useState(null);
  const [strict, setStrict] = useState(true);
  const [publish, setPublish] = useState(false);
  const [busy, setBusy] = useState('');
  const [data, setData] = useState(null);
  const [batches, setBatches] = useState([]);
  const [error, setError] = useState('');

  const loadHistory = async () => {
    try {
      const response = await api.getPage({ pageName: 'question-import' });
      setBatches(response.data?.batches || []);
      if (response.data?.error) setError(response.data.error);
    } catch { setError('Could not load question import history. Refresh the page and try again.'); }
  };
  useEffect(() => { void loadHistory(); }, []);

  const run = async mode => {
    if (mode !== 'template' && !file) { setError('Choose a CSV or XLSX file first.'); return; }
    if (file && file.size > MAX_BYTES) { setError('Choose a file that is 10 MB or smaller.'); return; }
    setBusy(mode); setError('');
    try {
      if (mode === 'template') {
        const response = await api.getPage({ pageName: 'question-import', method: 'post', data: { mode: 'template' } });
        const blob = new Blob([response.data?.template || ''], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a'); link.href = url; link.download = 'kindness-one-questions-template.csv'; link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
      const fileBase64 = base64Of(await file.arrayBuffer());
      const response = await api.getPage({ pageName: 'question-import', method: 'post', data: {
        mode, filename: file.name, fileBase64, strict, publish: mode === 'import' && publish,
      } });
      setData(response.data || {});
      if (response.data?.error) setError(response.data.error);
      else if (mode === 'import' && response.data?.committed) await loadHistory();
    } catch (e) { setError(e?.response?.data?.message || 'Question import failed. Check the file and try again.'); }
    finally { setBusy(''); }
  };

  return <Box p="xl"><Box variant="container">
    <H2>Import question file</H2>
    <Text mb="lg">Import multiple choice questions for JAMB, WAEC or NECO from a CSV or XLSX file. Set <b>exam_body</b> to JAMB, WAEC or NECO and <b>subject</b> to a matching subject code or name, such as MTH or Mathematics. Set <b>year</b> so students can filter past questions and CBT practice by year. Questions are saved as drafts unless you choose to publish them.</Text>
    <Box mb="lg"><Button variant="outlined" disabled={!!busy} onClick={() => run('template')}>{busy === 'template' ? 'Preparing…' : 'Download CSV template'}</Button></Box>
    {error && <MessageBox mb="lg" variant="danger" message={error}/>}
    {data?.committed && <MessageBox mb="lg" variant="success" message={`Import complete: ${data.created || 0} new, ${data.updated || 0} updated, ${data.failed || 0} row errors.`}/>}
    {data?.committed === false && data?.reason && <MessageBox mb="lg" variant={data.failed ? 'danger' : 'info'} message={`${data.reason}. ${data.valid || 0} valid, ${data.failed || 0} with errors.`}/>}

    <Box mb="lg"><Label htmlFor="question-import-file">Question file (.csv or .xlsx, max 10 MB)</Label>
      <input id="question-import-file" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={event => { setFile(event.target.files?.[0] || null); setData(null); setError(''); }}/>
      {file && <Text mt="sm">Selected: {file.name} · {(file.size / 1024).toFixed(1)} KB</Text>}
    </Box>

    <Box mb="lg" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <label><input type="checkbox" checked={strict} onChange={event => setStrict(event.target.checked)}/> Strict import: if any row is invalid, save nothing</label>
      <label><input type="checkbox" checked={publish} onChange={event => setPublish(event.target.checked)}/> Publish imported questions immediately</label>
      <Text color="grey60">Preview only validates the file. It does not write to the question bank. Re-importing the same question updates it instead of creating a duplicate.</Text>
    </Box>
    <Button mr="lg" variant="outlined" disabled={!!busy || !file} onClick={() => run('preview')}>{busy === 'preview' ? 'Checking file…' : 'Preview and validate'}</Button>
    <Button variant="contained" disabled={!!busy || !file} onClick={() => run('import')}>{busy === 'import' ? 'Importing questions…' : 'Import questions'}</Button>

    {data && typeof data.total === 'number' && <Box mt="xl"><H4>Import summary</H4>
      <Text>Total rows: {data.total} · Valid: {data.valid} · Errors: {data.failed} · Created: {data.created || 0} · Updated: {data.updated || 0}</Text>
      {data.errors?.length > 0 && <Table mt="lg"><TableHead><TableRow><TableCell>File row</TableCell><TableCell>Issue</TableCell></TableRow></TableHead><TableBody>
        {data.errors.map((item, index) => <TableRow key={index}><TableCell>{item.row}</TableCell><TableCell>{(item.messages || []).join('; ')}</TableCell></TableRow>)}
      </TableBody></Table>}
      {data.errorsTruncated && <Text mt="sm" color="grey60">Only the first 200 errors are shown.</Text>}
    </Box>}

    <Box mt="xl"><H4>Recent imports</H4>{batches.length ? <Table><TableHead><TableRow><TableCell>File</TableCell><TableCell>Imported by</TableCell><TableCell>Rows</TableCell><TableCell>Created</TableCell><TableCell>Updated</TableCell><TableCell>Errors</TableCell><TableCell>Date</TableCell></TableRow></TableHead>
      <TableBody>{batches.map(batch => <TableRow key={batch.id}><TableCell>{batch.filename}</TableCell><TableCell>{batch.user?.name || '—'}</TableCell><TableCell>{batch.total}</TableCell><TableCell>{batch.created}</TableCell><TableCell>{batch.updated}</TableCell><TableCell>{batch.failed}</TableCell><TableCell>{new Date(batch.createdAt).toLocaleString()}</TableCell></TableRow>)}</TableBody></Table>
      : <Text color="grey60">No question imports yet.</Text>}</Box>
  </Box></Box>;
}
