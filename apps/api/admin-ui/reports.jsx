import React, { useEffect, useState } from 'react';
import { ApiClient } from 'adminjs';
import { Box, H2, H4, Text, Table, TableHead, TableBody, TableRow, TableCell, Loader, MessageBox } from '@adminjs/design-system';

const naira = kobo => '₦' + (Number(kobo || 0) / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 });
const Grid = ({ children }) => <Box mb="xl" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 16 }}>{children}</Box>;
const Card = ({ label, value }) => <Box variant="container"><Text color="grey60">{label}</Text><H2 mb="0">{value}</H2></Box>;

export default function ReportsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    new ApiClient().getPage({ pageName: 'reports' }).then(response => setData(response.data)).catch(() => setError('Could not load the report. Refresh the page.'));
  }, []);
  if (error) return <Box p="xl"><MessageBox variant="danger" message={error}/></Box>;
  if (!data) return <Loader/>;
  if (data.error) return <Box p="xl"><MessageBox variant="danger" message={data.error}/></Box>;
  return <Box p="xl">
    <H2>Operational reports</H2>
    <Text mb="xl" color="grey60">A 30-day view of students, CBT activity, services and wallet movement. Generated {new Date(data.generatedAt).toLocaleString()}.</Text>
    <H4>Students and content</H4>
    <Grid>
      <Card label="Students" value={data.students}/><Card label="Exam sessions" value={data.sessions}/><Card label="Submitted sessions" value={data.submittedSessions}/>
      <Card label="Published questions" value={data.questions}/><Card label="Published books" value={data.books}/><Card label="Live news posts" value={data.news}/>
    </Grid>
    <H4>Money, last 30 days</H4>
    <Grid>
      <Card label="Wallet funding" value={naira(data.fundedKobo)}/><Card label="Service payments" value={naira(data.servicePaymentsKobo)}/>
      <Card label="Completed payouts" value={naira(data.payoutsKobo)}/><Card label="Held in wallets" value={naira(data.walletBalanceKobo)}/>
      <Card label="Legacy movement variance" value={naira(data.balanceDifferenceKobo)}/>
      <Card label="Wallet ledger projection" value={naira(data.walletLedgerBalanceKobo)}/>
      <Card label="Wallet / ledger projection variance" value={naira(data.walletLedgerDifferenceKobo)}/>
      <Card label="Posted ledger transactions" value={data.ledgerTransactions || 0}/>
      <Card label="Ledger entries" value={data.ledgerEntries || 0}/>
      <Card label="Funding needing review" value={data.staleFunding}/>
    </Grid>
    <Box style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
      <Box variant="container"><H4>Wallet transactions</H4><Table><TableHead><TableRow><TableCell>Kind</TableCell><TableCell>Status</TableCell><TableCell>Count</TableCell><TableCell>Total</TableCell></TableRow></TableHead><TableBody>
        {(data.transactionGroups || []).map(row => <TableRow key={row.kind + row.status}><TableCell>{row.kind}</TableCell><TableCell>{row.status}</TableCell><TableCell>{row._count?._all || 0}</TableCell><TableCell>{naira(row._sum?.amountKobo)}</TableCell></TableRow>)}
      </TableBody></Table></Box>
      <Box variant="container"><H4>Service orders</H4><Table><TableHead><TableRow><TableCell>Service</TableCell><TableCell>Status</TableCell><TableCell>Count</TableCell></TableRow></TableHead><TableBody>
        {(data.serviceOrders || []).map(row => <TableRow key={row.kind + row.status}><TableCell>{row.kind}</TableCell><TableCell>{row.status}</TableCell><TableCell>{row._count?._all || 0}</TableCell></TableRow>)}
      </TableBody></Table></Box>
    </Box>
    <Box variant="container" mt="xl"><H4>Latest wallet activity</H4><Table><TableHead><TableRow><TableCell>Description</TableCell><TableCell>Reference</TableCell><TableCell>Amount</TableCell><TableCell>Status</TableCell></TableRow></TableHead><TableBody>
      {(data.recent || []).map(row => <TableRow key={row.id}><TableCell>{row.description}</TableCell><TableCell>{row.reference}</TableCell><TableCell>{naira(row.amountKobo)}</TableCell><TableCell>{row.status}</TableCell></TableRow>)}
    </TableBody></Table></Box>
  </Box>;
}
