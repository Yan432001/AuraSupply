import React from 'react';
import { useSearchParams } from 'react-router-dom';
import QuoteFormEditor from './QuoteFormEditor';

export default function AddQuotePage() {
  const [searchParams] = useSearchParams();
  const duplicateId = searchParams.get('quote_id') || searchParams.get('duplicate_id');
  return <QuoteFormEditor mode="add" duplicateId={duplicateId} />;
}
