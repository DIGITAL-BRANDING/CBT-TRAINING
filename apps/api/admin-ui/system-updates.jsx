import React, { useEffect, useState } from 'react';
import { ApiClient } from 'adminjs';
import { Box, H2, H4, Text, Button, Loader, MessageBox } from '@adminjs/design-system';

const kinds = [
  ['UPDATE', 'Platform update'], ['NEWS', 'Education news'], ['BOOK', 'New learning resource'],
  ['QUESTIONS', 'New CBT questions'], ['SERVICE', 'Service update'],
];

export default function SystemUpdatesPage() {
  const [items, setItems] = useState(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [kind, setKind] = useState('UPDATE');
  const [href, setHref] = useState('#/overview');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [push, setPush] = useState(null);
  const client = new ApiClient();

  useEffect(() => { client.getPage({ pageName: 'system-updates' }).then(response => { setItems(response.data.items || []); setPush(response.data.push || null); }).catch(() => setNotice({ type: 'error', text: 'Could not load recent updates. Refresh the page.' })); }, []);

  async function publish(event) {
    event.preventDefault(); setBusy(true); setNotice(null);
    try {
      const response = await client.getPage({ pageName: 'system-updates', method: 'post', data: { title, message, kind, href } });
      const data = response.data;
      if (data.error) { setNotice({ type: 'error', text: data.error }); return; }
      setItems(data.items || []); setPush(data.push || null); setTitle(''); setMessage(''); setNotice({ type: 'success', text: data.push?.devices ? `Published to the inbox and queued for ${data.push.devices} active devices.` : 'Published to the in-app inbox. No devices have enabled push notifications yet.' });
    } catch { setNotice({ type: 'error', text: 'Could not confirm publication. Refresh and check Recent announcements before trying again.' }); }
    finally { setBusy(false); }
  }

  async function retryPush() {
    setBusy(true); setNotice(null);
    try {
      const { data } = await client.getPage({ pageName: 'system-updates', method: 'post', data: { mode: 'retry-push' } });
      if (data.error) { setNotice({ type: 'error', text: data.error }); return; }
      setPush(data.push); setNotice({ type: 'success', text: `${data.retried || 0} failed deliveries queued for retry.` });
    } catch { setNotice({ type: 'error', text: 'Could not retry deliveries.' }); }
    finally { setBusy(false); }
  }

  return <Box p="xl">
    <H2>System updates</H2>
    <Text mb="xl" color="grey60">Publish a short in-app announcement. Signed-in users receive it in their inbox and see one popup on their next active visit.</Text>
    {notice && <MessageBox mb="lg" variant={notice.type === 'error' ? 'danger' : 'success'} message={notice.text}/>}
    {push && <Box mb="lg" variant="container"><H4>Push delivery</H4>
      <Text>{push.configured ? 'Configured' : 'Not configured'} · {push.devices} active devices</Text>
      <Text>{['PENDING', 'PROCESSING', 'DELIVERED', 'FAILED'].map(status => `${status}: ${push.statuses?.[status] || 0}`).join(' · ')}</Text>
      <Button mt="md" variant="outlined" disabled={busy || !push.statuses?.FAILED} onClick={retryPush}>Retry failed deliveries</Button>
    </Box>}
    <Box as="form" variant="container" onSubmit={publish}>
      <H4>New announcement</H4>
      <Box mb="lg"><label htmlFor="update-title">Title</label><input id="update-title" required minLength={4} maxLength={100} value={title} onChange={event => setTitle(event.target.value)} style={{ display: 'block', width: '100%', padding: 10, marginTop: 6 }}/></Box>
      <Box mb="lg"><label htmlFor="update-message">Message</label><textarea id="update-message" required minLength={8} maxLength={400} rows={4} value={message} onChange={event => setMessage(event.target.value)} style={{ display: 'block', width: '100%', padding: 10, marginTop: 6, resize: 'vertical' }}/></Box>
      <Box mb="lg" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 16 }}>
        <label>Type<select value={kind} onChange={event => setKind(event.target.value)} style={{ display: 'block', width: '100%', padding: 10, marginTop: 6 }}>{kinds.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Destination<select value={href} onChange={event => setHref(event.target.value)} style={{ display: 'block', width: '100%', padding: 10, marginTop: 6}}>{[
          ['#/overview', 'Dashboard'], ['#/news', 'Education news'], ['#/practice', 'CBT Practice'], ['#/library', 'Books and learning'], ['#/services', 'Services'], ['#/wallet', 'Wallet'],
        ].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </Box>
      <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Publishing…' : 'Publish update'}</Button>
    </Box>
    <Box mt="xl" variant="container"><H4>Recent announcements</H4>{items === null ? <Loader/> : !items.length ? <Text color="grey60">No announcements have been published yet.</Text> : items.map(item => <Box key={item.id} p="default" style={{ borderTop: '1px solid #e5e7eb' }}>
      <Text fontWeight="bold">{item.title} <small style={{ color: '#777' }}>· {item.kind}</small></Text><Text mt="sm">{item.message}</Text><Text mt="sm" color="grey60">{new Date(item.createdAt).toLocaleString()}</Text>
    </Box>)}</Box>
  </Box>;
}
