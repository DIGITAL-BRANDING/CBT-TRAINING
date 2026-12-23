import React, { useEffect, useState } from 'react';
import { ApiClient } from 'adminjs';
import { Box, H2, Text, Label, Input, Button, MessageBox, Loader } from '@adminjs/design-system';

const FIELDS = [
  ['airtimePercent', 'Airtime service fee (%)'], ['dataPercent', 'Data bundle markup (%)'], ['dataFlatNaira', 'Data bundle extra (₦ per bundle)'],
  ['pinFlatNaira', 'Result PIN extra (₦ per PIN)'], ['lessonCommissionPercent', 'Commission on paid lessons (%)'],
];

export default function PricingPage() {
  const [form, setForm] = useState(null);
  const [status, setStatus] = useState({});
  const [busy, setBusy] = useState(false);
  const api = new ApiClient();
  const show = ({ data }) => {
    if (data.pricing) setForm(data.pricing);
    setStatus({ error: data.error, saved: data.saved });
  };
  const failed = () => setStatus({ error: 'The request failed. Sign in again and retry.' });
  useEffect(() => { api.getPage({ pageName: 'profit-pricing' }).then(show).catch(failed); }, []);
  async function save(event) {
    event.preventDefault(); setBusy(true); setStatus({});
    await api.getPage({ pageName: 'profit-pricing', method: 'post', data: form }).then(show).catch(failed);
    setBusy(false);
  }
  return <Box p="xl">
    <Box variant="container" style={{ maxWidth: 560 }}>
      <H2>Profit and pricing</H2>
      <Text mb="xl">Added on top of the supplier price. New orders use saved values immediately.</Text>
      {status.error && <MessageBox mb="lg" variant="danger" message={status.error}/>}
      {status.saved && <MessageBox mb="lg" variant="success" message="Prices saved."/>}
      {!form ? !status.error && <Loader/> : <form onSubmit={save}>
        {FIELDS.map(([key, label]) => <Box mb="lg" key={key}>
          <Label htmlFor={key}>{label}</Label>
          <Input id={key} type="number" min="0" step="0.1" required width={1} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })}/>
        </Box>)}
        <Button variant="contained" type="submit" disabled={busy}>Save prices</Button>
      </form>}
    </Box>
  </Box>;
}
