import React, { useState } from 'react';
import { ApiClient } from 'adminjs';
import { Box, H2, H4, Text, Label, Input, Select, Button, MessageBox, Table, TableHead, TableBody, TableRow, TableCell } from '@adminjs/design-system';

const api = new ApiClient();
const initial = { subject: '', examType: 'jamb', year: '', limit: '15', cursor: '', commit: false, publish: false };
const examOptions = [{ value: 'jamb', label: 'JAMB' }, { value: 'waec', label: 'WAEC' }, { value: 'neco', label: 'NECO' }];
const subjectOptions = ['mathematics', 'english language', 'physics', 'chemistry', 'biology', 'economics', 'government', 'literature in english', 'commerce', 'financial accounting', 'geography', 'agricultural science'].map(value => ({ value, label: value.replace(/\b\w/g, letter => letter.toUpperCase()) }));
export default function AlocImportPage() {
  const [form, setForm] = useState(initial);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const run = async mode => {
    setBusy(mode); setError('');
    try {
      const response = await api.getPage({ pageName: 'aloc-import', method: 'post', data: { ...form, mode } });
      const payload = response.data || {};
      const pagination = payload.pagination || {};
      const nextCursor = pagination.nextCursor || pagination.next_cursor || pagination.next || '';
      setData(payload);
      setForm(previous => ({ ...previous, cursor: nextCursor }));
    }
    catch (e) { setError('ALOC request failed. Check the API key, filters and ALOC credit/rate limit.'); }
    finally { setBusy(''); }
  };
  const items = data?.items || [];
  const nextCursor = data?.pagination?.nextCursor || data?.pagination?.next_cursor || data?.pagination?.next || '';
  return <Box p="xl"><Box variant="container"><H2>ALOC question import</H2><Text mb="xl">Preview ALOC questions, then import a reviewed page into the local question bank. Draft is the safe default.</Text>
    {error && <MessageBox mb="lg" variant="danger" message={error}/>} {data?.error && <MessageBox mb="lg" variant="danger" message={data.error}/>} {data?.committed && <MessageBox mb="lg" variant="success" message={`Imported ${data.created || 0} new and ${data.updated || 0} updated questions.`}/>} 
    <Box style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }} mb="lg">
      <Box><Label>Exam type</Label><Select isSearchable={false} options={examOptions} value={examOptions.find(option => option.value === form.examType) || null} onChange={option => setForm({ ...form, examType: option?.value || '' })}/></Box>
      <Box><Label>Subject</Label><Select isClearable isSearchable options={subjectOptions} placeholder="Choose a subject" value={subjectOptions.find(option => option.value === form.subject) || null} onChange={option => setForm({ ...form, subject: option?.value || '' })}/></Box>
      <Box><Label>Year</Label><Input type="number" min="1990" max="2030" placeholder="2019" value={form.year} onChange={e => setForm({ ...form, year: e.target.value })}/></Box>
      <Box><Label>Page size</Label><Input type="number" min="1" max="15" value={form.limit} onChange={e => setForm({ ...form, limit: e.target.value })}/></Box>
    </Box>
    <Box mb="lg"><Label>Next cursor (optional)</Label><Input value={form.cursor} onChange={e => setForm({ ...form, cursor: e.target.value })}/></Box>
    <Box mb="xl"><label style={{ marginRight: 18 }}><input type="checkbox" checked={form.publish} onChange={e => setForm({ ...form, publish: e.target.checked })}/> Publish imported questions</label><Text mt="sm" color="grey60">Commit is always explicit: preview never writes to the database.</Text></Box>
    <Button mr="lg" variant="outlined" disabled={!!busy} onClick={() => run('preview')}>{busy === 'preview' ? 'Loading…' : 'Preview questions'}</Button><Button variant="contained" disabled={!!busy} onClick={() => run('import')}>{busy === 'import' ? 'Importing…' : 'Import this page'}</Button>
    {items.length > 0 && <Box mt="xl"><H4>Preview ({items.length})</H4><Table><TableHead><TableRow><TableCell>Exam</TableCell><TableCell>Subject</TableCell><TableCell>Year</TableCell><TableCell>Question</TableCell><TableCell>Answer</TableCell></TableRow></TableHead><TableBody>{items.map((item, index) => <TableRow key={item.id || index}><TableCell>{item.examType}</TableCell><TableCell>{item.subject}</TableCell><TableCell>{item.year || '—'}</TableCell><TableCell>{item.text}</TableCell><TableCell>{item.correctAnswer || '—'}</TableCell></TableRow>)}</TableBody></Table></Box>}
    {nextCursor && <Box mt="lg" variant="container"><Text color="grey60">More questions are available. The cursor has been filled into the field above:</Text><Box mt="sm" style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Input value={nextCursor} readOnly style={{ flex: 1 }}/><Button variant="outlined" onClick={() => setForm({ ...form, cursor: nextCursor })}>Use next cursor</Button></Box></Box>}
  </Box></Box>;
}
