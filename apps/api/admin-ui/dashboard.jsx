import React, { useEffect, useState } from 'react';
import { ApiClient } from 'adminjs';
import { Box, H2, H4, Text, Table, TableHead, TableBody, TableRow, TableCell, Loader, MessageBox } from '@adminjs/design-system';

const naira = kobo => '₦' + (kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 });

function Card({ label, value, href, alert }) {
  const body = <Box variant="container" style={{ height: '100%', borderTop: '4px solid ' + (alert && value ? '#d9534f' : '#3218b3') }}>
    <Text color="grey60">{label}</Text><H2 mb="0">{value}</H2>
  </Box>;
  return href ? <a href={href} style={{ textDecoration: 'none', color: 'inherit' }}>{body}</a> : <div>{body}</div>;
}
const Grid = ({ children }) => <Box mb="xl" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 16 }}>{children}</Box>;

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    new ApiClient().getDashboard().then(response => setData(response.data)).catch(() => setError('Could not load the figures. Refresh the page.'));
  }, []);
  if (error) return <Box p="xl"><MessageBox variant="danger" message={error}/></Box>;
  if (!data) return <Loader/>;
  const list = name => '/admin/resources/' + name;
  const isAdmin = data.role === 'ADMIN';
  const most = Math.max(1, ...(data.signups || []).map(s => s.count));
  return <Box p="xl">
    <H2>Kindness One dashboard</H2>
    <H4 mt="xl">Needs attention</H4>
    <Grid>
      <Card alert label="Help requests waiting" value={data.helpOpen} href={list('AssistRequest')}/>
      <Card alert label="Orders to check" value={data.ordersToReview} href={list('ServiceOrder')}/>
      {isAdmin && <Card alert label="Teachers awaiting approval" value={data.teachersPending} href={list('TeacherProfile')}/>}
      {isAdmin && <Card alert label="Lesson disputes" value={data.disputes} href={list('LessonRequest')}/>}
      <Card alert label="Education news awaiting review" value={data.newsDrafts} href={list('EducationNews')}/>
    </Grid>
    {isAdmin && <>
      <H4>Money, last 30 days</H4>
      <Grid>
        <Card label="Wallet funding" value={naira(data.fundedKobo)} href={list('WalletTransaction')}/>
        <Card label="Student payments (before supplier costs)" value={naira(data.paymentsKobo)} href={list('WalletTransaction')}/>
        <Card label="Paid to teachers" value={naira(data.teacherEarningsKobo)}/>
        <Card label="Held in all wallets now" value={naira(data.walletsKobo)} href={list('Wallet')}/>
      </Grid>
    </>}
    <H4>Platform</H4>
    <Grid>
      {isAdmin && <Card label="Students" value={data.students} href={list('User')}/>}
      {isAdmin && <Card label="Exam sessions, 30 days" value={data.sessions}/>}
      <Card label="Published questions" value={data.questions} href={list('Question')}/>
      <Card label="Published books" value={data.books} href={list('Book')}/>
      <Card label="News posts live" value={data.news} href={list('EducationNews')}/>
    </Grid>
    <H4>Question bank</H4>
    <Grid><Card label="Import JAMB, WAEC or NECO questions" value="CSV / XLSX" href="/admin/pages/question-import"/></Grid>
    <H4>Student announcements</H4>
    <Grid><Card label="Publish an in-app update or popup" value="Open notifications" href="/admin/pages/system-updates"/></Grid>
    {isAdmin && <><H4>Admin tools</H4><Grid><Card label="Manage prices for all services" value="Open service pricing" href="/admin/pages/profit-pricing"/></Grid></>}
    {isAdmin && <Box style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
      <Box variant="container">
        <H4>New accounts, last 7 days</H4>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 160 }}>
          {data.signups.map(s => <div key={s.day} style={{ flex: 1, textAlign: 'center' }}>
            <Text fontSize="sm">{s.count}</Text>
            <div style={{ height: Math.max(2, (s.count / most) * 110), background: '#3218b3', borderRadius: 4 }}/>
            <Text fontSize="sm" color="grey60">{s.day.slice(5)}</Text>
          </div>)}
        </div>
      </Box>
      <Box variant="container">
        <H4>Latest wallet activity</H4>
        {data.recent.length ? <Table>
          <TableHead><TableRow><TableCell>What</TableCell><TableCell>Amount</TableCell><TableCell>Status</TableCell></TableRow></TableHead>
          <TableBody>{data.recent.map(r => <TableRow key={r.id}><TableCell>{r.description}</TableCell><TableCell>{naira(r.amountKobo)}</TableCell><TableCell>{r.status}</TableCell></TableRow>)}</TableBody>
        </Table> : <Text>No activity yet.</Text>}
      </Box>
    </Box>}
    <Text mt="xl" color="grey60">Upload books, teacher and result documents on the website’s Board page.</Text>
  </Box>;
}
