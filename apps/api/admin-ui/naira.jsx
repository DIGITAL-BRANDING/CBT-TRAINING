import React from 'react';
import { Box, Label, Text } from '@adminjs/design-system';

// Money is stored in kobo; show staff the naira amount.
export default function Naira({ record, property, where }) {
  const kobo = Number(record.params[property.path] || 0);
  const text = '₦' + (kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 });
  if (where === 'list') return <span>{text}</span>;
  return <Box mb="xl"><Label>{property.label}</Label><Text>{text}</Text></Box>;
}
