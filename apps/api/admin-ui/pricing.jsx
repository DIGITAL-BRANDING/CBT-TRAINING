import React, { useEffect, useState } from 'react';
import { ApiClient } from 'adminjs';
import { Box, H2, H4, Text, Label, Input, Button, MessageBox, Loader } from '@adminjs/design-system';

const api = new ApiClient();
const GLOBAL_FIELDS = [
  ['airtimePercent', 'Airtime service fee (%)', 20], ['dataPercent', 'Data bundle markup (%)', 50],
  ['dataFlatNaira', 'Data bundle extra (₦ per bundle)', 5000], ['pinFlatNaira', 'Result PIN extra (₦ per PIN)', 5000],
  ['lessonCommissionPercent', 'Commission on paid lessons (%)', 50],
];
const JAMB_SERVICES = [
  'cbt_practice_software', 'original_result', 'admission_letter', 'exam_slip', 'result_slip',
  'admission_status', 'reprint_registration_slip', 'reprint_change_of_course_slip',
  'reprint_original_result_slip', 'caps_score_screenshot', 'retrieve_jamb_email',
  'check_olevel_upload', 'reprint_indemnity_form', 'check_transfer_approval',
];
const IDENTITY_SERVICES = [
  'NIN_BY_NIN_PREMIUM', 'NIN_BY_NIN_STANDARD', 'NIN_BY_NIN_REGULAR', 'NIN_BY_NIN_VNIN',
  'NIN_BY_PHONE_PREMIUM', 'NIN_BY_PHONE_STANDARD', 'NIN_BY_PHONE_REGULAR',
  'NIN_PERSONAL_INFO_BY_NIN', 'NIN_PERSONAL_INFO_BY_PHONE', 'NIN_BY_DEMOGRAPHIC',
  'BVN_SLIP_PREMIUM', 'BVN_SLIP_STANDARD',
];
const title = value => value.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());

export default function PricingPage() {
  const [form, setForm] = useState(null);
  const [status, setStatus] = useState({});
  const [busy, setBusy] = useState(false);
  const show = ({ data }) => {
    if (data.pricing) setForm({
      pricing: data.pricing,
      jambPrices: data.jambPrices || {},
      identityPrices: data.identityPrices || {},
    });
    setStatus({ error: data.error, saved: data.saved });
  };
  const failed = error => {
    const message = error?.response?.data?.message || error?.response?.data?.error || error?.message;
    setStatus({ error: message ? String(message) : 'The request failed. Sign in again and retry.' });
  };
  useEffect(() => { api.getPage({ pageName: 'profit-pricing' }).then(show).catch(failed); }, []);

  async function save(event) {
    event.preventDefault(); setBusy(true); setStatus({});
    const payload = {
      pricing: Object.fromEntries(Object.entries(form.pricing).map(([key, value]) => [key, Number(value)])),
      jambPrices: Object.fromEntries(JAMB_SERVICES.map(code => [code, Number(form.jambPrices[code] ?? 0)])),
      identityPrices: Object.fromEntries(IDENTITY_SERVICES.map(code => [code, Number(form.identityPrices[code] ?? 0)])),
    };
    await api.getPage({ pageName: 'profit-pricing', method: 'post', data: payload }).then(show).catch(failed);
    setBusy(false);
  }

  const setGlobal = (key, value) => setForm(previous => ({ ...previous, pricing: { ...previous.pricing, [key]: value } }));
  const setService = (group, key, value) => setForm(previous => ({ ...previous, [group]: { ...previous[group], [key]: value } }));
  if (!form) return status.error ? <Box p="xl"><MessageBox variant="danger" message={status.error}/></Box> : <Loader/>;

  return <Box p="xl"><Box variant="container">
    <H2>Service pricing</H2>
    <Text mb="xl">Manage customer prices and markups used by student service orders. Changes apply to new orders immediately.</Text>
    {status.error && <MessageBox mb="lg" variant="danger" message={status.error}/>}
    {status.saved && <MessageBox mb="lg" variant="success" message="Service prices saved."/>}
    <form onSubmit={save}>
    <H4>VTU, result tokens and lessons</H4>
    <Text mb="lg" color="grey60">Airtime fees and data/result-token markups are added to K-Tech’s current supplier prices. Airtime amount is chosen by the customer; lesson commission is applied when a lesson is paid.</Text>
    <Box style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14 }} mb="xl">
      {GLOBAL_FIELDS.map(([key, label, max]) => <Box key={key}><Label htmlFor={key}>{label}</Label>
        <Input id={key} type="number" min="0" max={max} step="0.1" required width={1} value={form.pricing[key]} onChange={event => setGlobal(key, event.target.value)}/>
      </Box>)}
    </Box>

    <H4>JAMB services</H4>
    <Text mb="lg" color="grey60">Set the exact amount students pay for each K-Tech JAMB service. Enter 0 to hide a service from purchase.</Text>
    <Box style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 14 }} mb="xl">
      {JAMB_SERVICES.map(code => <Box key={code}><Label htmlFor={'jamb-' + code}>{title(code)} · ₦</Label>
        <Input id={'jamb-' + code} type="number" min="0" max="10000000" step="1" required width={1} value={form.jambPrices[code] ?? 0} onChange={event => setService('jambPrices', code, event.target.value)}/>
      </Box>)}
    </Box>

    <H4>NIN and BVN services</H4>
    <Text mb="lg" color="grey60">Set the exact amount students pay for each available verification or slip service. Enter 0 to hide a service.</Text>
    <Box style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 14 }} mb="xl">
      {IDENTITY_SERVICES.map(code => <Box key={code}><Label htmlFor={'identity-' + code}>{title(code)} · ₦</Label>
        <Input id={'identity-' + code} type="number" min="0" max="10000000" step="1" required width={1} value={form.identityPrices[code] ?? 0} onChange={event => setService('identityPrices', code, event.target.value)}/>
      </Box>)}
    </Box>
    <Button variant="contained" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save all service prices'}</Button>
    </form>
  </Box></Box>;
}
