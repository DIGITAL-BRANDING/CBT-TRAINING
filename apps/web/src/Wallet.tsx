import { useCallback, useEffect, useState } from 'react';
import { api, messageOf } from './api';
import type { AuthState, User } from './types';
import { Icon } from './visuals';
import { usePortalContent } from './PortalProvider';

type Bank = { bankCode: string; bankName: string };
type Account = { account_number?: string; account_name?: string; bank_name?: string; accountNumber?: string; accountName?: string; bankName?: string };
type Tx = { id: string; kind: string; status: string; amountKobo: number; reference: string; description?: string | null; createdAt: string; details?: unknown };
type Overview = { balanceKobo: number; accounts: Account[]; transactions: Tx[]; katpayConfigured: boolean };
const naira = (kobo: number) => '₦' + (kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function detailsOf(value: unknown) { return value && typeof value === 'object' ? value as Record<string, unknown> : {}; }

export function WalletPage({ auth, onAuth, onProfileSaved, onSignedOut }: { auth: AuthState | null; onAuth: () => void; onProfileSaved: (user: User) => void; onSignedOut: () => void }) {
  const { settings } = usePortalContent();
  const [data, setData] = useState<Overview | null>(null);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [amount, setAmount] = useState('1000');
  const [transfer, setTransfer] = useState({ amount: '1000', bankCode: '', accountNumber: '', accountName: '' });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [contact, setContact] = useState({ email: auth?.user.email || '', phone: auth?.user.phone || '' });
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [showPasswords, setShowPasswords] = useState({ current: false, new: false, confirm: false });
  const token = auth?.token;
  const load = useCallback(async () => {
    if (!token) return;
    setError('');
    try {
      const overview = await api<Overview>('/wallet', { token });
      setData(overview);
      const bankList = overview.katpayConfigured ? await api<Bank[]>('/wallet/banks', { token }).catch(() => []) : [];
      setBanks(bankList);
      if (bankList.length) setTransfer(old => ({ ...old, bankCode: old.bankCode || bankList[0].bankCode }));
    } catch (e) { setError(messageOf(e)); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  async function startFunding(event: React.FormEvent) {
    event.preventDefault(); if (!token) return;
    setBusy('fund'); setError(''); setNotice('');
    try {
      const tx = await api<Tx>('/wallet/fund', { token, method: 'POST', body: { amountNaira: Number(amount) } });
      const response = detailsOf(tx.details); const payload = detailsOf(response.data); const checkout = payload.checkout_url;
      if (typeof checkout === 'string') window.location.assign(checkout);
      else { setNotice('Transfer request created. Use the account details shown and then verify the payment below.'); await load(); }
    } catch (e) { setError(messageOf(e)); } finally { setBusy(''); }
  }

  async function verify(reference: string) {
    if (!token) return; setBusy(reference); setError(''); setNotice('');
    try {
      const tx = await api<Tx>('/wallet/fund/' + encodeURIComponent(reference) + '/verify', { token, method: 'POST' });
      setNotice(tx.status === 'COMPLETED' ? 'Payment confirmed and wallet credited.' : 'Payment status: ' + tx.status.toLowerCase() + '.'); await load();
    } catch (e) { setError(messageOf(e)); } finally { setBusy(''); }
  }

  async function sendTransfer(event: React.FormEvent) {
    event.preventDefault(); if (!token) return;
    if (!window.confirm(`Transfer ₦${Number(transfer.amount).toLocaleString()} to ${transfer.accountName} (${transfer.accountNumber})?`)) return;
    setBusy('transfer'); setError(''); setNotice('');
    try {
      const tx = await api<Tx>('/wallet/transfers', { token, method: 'POST', body: {
        amountKobo: Number(transfer.amount) * 100, bankCode: transfer.bankCode,
        accountNumber: transfer.accountNumber, accountName: transfer.accountName,
      } });
      setNotice('Transfer submitted. Current status: ' + tx.status.toLowerCase() + '.'); await load();
    } catch (e) { setError(messageOf(e)); } finally { setBusy(''); }
  }

  async function refreshTransfer(reference: string) {
    if (!token) return; setBusy(reference); setError('');
    try { const tx = await api<Tx>('/wallet/transfers/' + encodeURIComponent(reference) + '/refresh', { token, method: 'POST' });
      setNotice('Transfer status: ' + tx.status.toLowerCase() + '.'); await load();
    } catch (e) { setError(messageOf(e)); } finally { setBusy(''); }
  }

  async function saveContact(event: React.FormEvent) {
    event.preventDefault(); if (!token) return;
    setBusy('profile'); setError(''); setNotice('');
    try {
      const user = await api<User>('/auth/profile', { token, method: 'PATCH', body: contact });
      onProfileSaved(user); setNotice('Profile details saved. Checking for your KatPay account numbers…'); await load();
    } catch (e) { setError(messageOf(e)); } finally { setBusy(''); }
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault(); if (!token) return;
    if (password.newPassword !== password.confirm) { setError('The new passwords do not match.'); return; }
    setBusy('password'); setError(''); setNotice('');
    try {
      await api('/auth/password/change', { token, method: 'POST', body: { currentPassword: password.currentPassword, newPassword: password.newPassword } });
      setPassword({ currentPassword: '', newPassword: '', confirm: '' });
      setNotice('Password changed. Sign in again to continue.');
      window.setTimeout(onSignedOut, 700);
    } catch (e) { setError(messageOf(e)); } finally { setBusy(''); }
  }

  if (!auth) return <div className="content-page directory-page"><div className="page-title"><span className="eyebrow">ACCOUNT</span><h1>Your wallet</h1><p>Sign in to view your balance, fund your account and make bank transfers.</p></div><section className="panel service-detail"><h2>Sign in to continue</h2><button className="button primary" onClick={onAuth}>Sign in</button></section></div>;

  return <div className="content-page wallet-page">
    <div className="page-title"><span className="eyebrow">ACCOUNT</span><h1>Wallet</h1><p>Manage your balance, receive transfers and send money to a bank account.</p></div>
    {error && <div className="banner error" role="alert">{error}<button className="text-button" onClick={() => void load()}>Retry</button></div>}
    {notice && <div className="banner" role="status">{notice}</div>}
    {(!auth.user.email || !auth.user.phone) && <section className="panel wallet-panel wallet-contact"><div className="section-heading"><div><span className="eyebrow">PROFILE DETAILS</span><h2>Add your contact details</h2></div><Icon name="user" size={22}/></div><p>KatPay needs an email address and phone number to create your personal account numbers.</p>
      <form className="wallet-form wallet-contact-form" onSubmit={saveContact}><label>Email address<input type="email" autoComplete="email" required value={contact.email} onChange={e => setContact({ ...contact, email: e.target.value })} placeholder="you@example.com"/></label>
        <label>Phone number<input type="tel" inputMode="tel" autoComplete="tel-national" required pattern="\+?[0-9\s()-]{10,18}" value={contact.phone} onChange={e => setContact({ ...contact, phone: e.target.value })} placeholder="08012345678"/></label>
        <button className="button primary" disabled={busy === 'profile'}>{busy === 'profile' ? 'Saving details…' : 'Save and get account numbers'} <Icon name="arrow" size={16}/></button></form>
    </section>}
    <section className="panel wallet-panel wallet-contact"><div className="section-heading"><div><span className="eyebrow">ACCOUNT SECURITY</span><h2>Change password</h2></div><Icon name="lock" size={22}/></div><p>Changing your password signs out all other active sessions.</p>
      <form className="wallet-form wallet-contact-form" onSubmit={changePassword}><label>Current password<span className="password-field"><input type={showPasswords.current ? 'text' : 'password'} required minLength={8} value={password.currentPassword} onChange={e => setPassword({ ...password, currentPassword: e.target.value })}/><button type="button" className="password-toggle" aria-label={showPasswords.current ? 'Hide current password' : 'Show current password'} onClick={() => setShowPasswords(old => ({ ...old, current: !old.current }))}><Icon name={showPasswords.current ? 'eye-off' : 'eye'} size={18}/></button></span></label>
        <label>New password<span className="password-field"><input type={showPasswords.new ? 'text' : 'password'} required minLength={8} value={password.newPassword} onChange={e => setPassword({ ...password, newPassword: e.target.value })}/><button type="button" className="password-toggle" aria-label={showPasswords.new ? 'Hide new password' : 'Show new password'} onClick={() => setShowPasswords(old => ({ ...old, new: !old.new }))}><Icon name={showPasswords.new ? 'eye-off' : 'eye'} size={18}/></button></span></label>
        <label>Confirm new password<span className="password-field"><input type={showPasswords.confirm ? 'text' : 'password'} required minLength={8} value={password.confirm} onChange={e => setPassword({ ...password, confirm: e.target.value })}/><button type="button" className="password-toggle" aria-label={showPasswords.confirm ? 'Hide password confirmation' : 'Show password confirmation'} onClick={() => setShowPasswords(old => ({ ...old, confirm: !old.confirm }))}><Icon name={showPasswords.confirm ? 'eye-off' : 'eye'} size={18}/></button></span></label>
        <button className="button secondary" disabled={busy === 'password'}>{busy === 'password' ? 'Changing password…' : 'Change password'} <Icon name="arrow" size={16}/></button></form>
    </section>
    <section className="wallet-balance"><span className="eyebrow">AVAILABLE BALANCE</span><strong>{naira(data?.balanceKobo || 0)}</strong><span>{settings.siteName} student wallet</span>
      {data?.accounts.length ? <div className="balance-accounts"><div className="balance-accounts-heading"><span className="eyebrow">YOUR BANK ACCOUNTS</span><span>Transfer in to fund your wallet</span></div><div className="balance-account-list">{data.accounts.map((a, i) => { const number = a.account_number || a.accountNumber; return <article key={(number || '') + i}><div><span>{a.bank_name || a.bankName || 'KatPay account'}</span><b>{number || 'Unavailable'}</b><small>{a.account_name || a.accountName || auth.user.name}</small></div><button type="button" aria-label={'Copy ' + (a.bank_name || a.bankName || 'bank') + ' account number'} onClick={() => number && void navigator.clipboard.writeText(number)}><Icon name="clipboard" size={16}/><span>Copy</span></button></article>; })}</div><small className="balance-account-note">Use Fund wallet below for automatically verified deposits. Transfers to these permanent account numbers may need manual verification.</small></div> : <div className="balance-accounts-empty"><Icon name="briefcase" size={18}/><span>{data?.katpayConfigured ? 'Your KatPay account numbers will appear here when ready.' : 'Your account numbers will appear here after KatPay is configured.'}</span></div>}
      <button className="button secondary" onClick={() => void load()} disabled={!!busy}><Icon name="refresh" size={16}/> Refresh</button></section>
    {!data?.katpayConfigured && <div className="banner">KatPay is not configured yet. Add the merchant credentials to the Railway API service to enable funding and bank transfers.</div>}
    <div className="wallet-grid">
      <section className="panel wallet-panel"><div className="section-heading"><div><span className="eyebrow">ADD MONEY</span><h2>Fund wallet</h2></div><Icon name="cloud" size={22}/></div>
        <p>Choose an amount and complete a secure KatPay bank transfer.</p>
        <form onSubmit={startFunding} className="wallet-form"><label>Amount (₦)<input type="number" min="100" max="10000000" step="1" required value={amount} onChange={e => setAmount(e.target.value)}/></label>
          <button className="button primary" disabled={busy === 'fund' || !data?.katpayConfigured}>{busy === 'fund' ? 'Preparing transfer…' : 'Continue to payment'} <Icon name="arrow" size={16}/></button></form>
      </section>
      <section className="panel wallet-panel"><div className="section-heading"><div><span className="eyebrow">SEND MONEY</span><h2>Bank transfer</h2></div><Icon name="briefcase" size={22}/></div>
        <form onSubmit={sendTransfer} className="wallet-form"><label>Amount (₦)<input type="number" min="100" step="1" required value={transfer.amount} onChange={e => setTransfer({ ...transfer, amount: e.target.value })}/></label>
          <label>Bank<select required value={transfer.bankCode} onChange={e => setTransfer({ ...transfer, bankCode: e.target.value })}>{banks.map(b => <option key={b.bankCode} value={b.bankCode}>{b.bankName}</option>)}</select></label>
          <label>Account number<input inputMode="numeric" pattern="[0-9]{10}" maxLength={10} required value={transfer.accountNumber} onChange={e => setTransfer({ ...transfer, accountNumber: e.target.value })}/></label>
          <label>Account name<input minLength={3} required value={transfer.accountName} onChange={e => setTransfer({ ...transfer, accountName: e.target.value })}/></label>
          <button className="button primary" disabled={busy === 'transfer' || !data?.katpayConfigured || !banks.length}>{busy === 'transfer' ? 'Submitting…' : 'Transfer to bank'} <Icon name="arrow" size={16}/></button></form>
      </section>
    </div>
    <section className="panel wallet-panel"><div className="section-heading"><div><span className="eyebrow">ACTIVITY</span><h2>Recent transactions</h2></div></div>
      {!data?.transactions.length ? <div className="wallet-empty">No wallet transactions yet.</div> : <div className="wallet-transactions">{data.transactions.map(tx => <article key={tx.id}><div><strong>{tx.description || (tx.kind === 'FUNDING' ? 'Wallet funding' : tx.kind === 'PAYOUT' ? 'Bank transfer' : 'Payment')}</strong><span>{new Date(tx.createdAt).toLocaleString()} · {tx.status}</span></div><b className={tx.kind === 'FUNDING' || tx.kind === 'EARNING' ? 'credit' : ''}>{tx.kind === 'FUNDING' || tx.kind === 'EARNING' ? '+' : '−'}{naira(tx.amountKobo)}</b>
        {tx.kind === 'FUNDING' && ['PENDING', 'PROCESSING', 'REVIEW'].includes(tx.status) && <button className="text-button" disabled={busy === tx.reference} onClick={() => void verify(tx.reference)}>{busy === tx.reference ? 'Checking…' : 'Verify payment'}</button>}
        {tx.kind === 'PAYOUT' && ['PENDING', 'PROCESSING', 'REVIEW'].includes(tx.status) && <button className="text-button" disabled={busy === tx.reference} onClick={() => void refreshTransfer(tx.reference)}>{busy === tx.reference ? 'Checking…' : 'Refresh status'}</button>}
      </article>)}</div>}
    </section>
  </div>;
}
