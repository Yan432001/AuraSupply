import React from 'react';
import { useParams } from 'react-router-dom';
import QuoteFormEditor from './QuoteFormEditor';

export default function EditQuotePage() {
  const { id } = useParams();
  return <QuoteFormEditor mode="edit" quoteId={id} />;
}
