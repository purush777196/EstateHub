import type { BuyerEnquiryRecord } from '@/features/buyer/services/enquiries.service';
import { SafeImage } from '@/components/common';
import { StatusBadge } from '@/components/ui';

export default function EnquiryConversation({ item }: { item: BuyerEnquiryRecord }) {
  const messages = [
    { id: item.id, senderName: item.buyerName, message: item.message, createdAt: item.createdAt },
    ...item.responses,
  ];
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-3">
      <SafeImage src={item.propertyImage || '/images/property-fallback.svg'} alt={item.propertyTitle}
        className="h-16 w-20 rounded-lg object-cover" />
      <div className="min-w-0 flex-1 break-words">
        <p className="font-semibold">{item.propertyTitle}</p>
        <p className="text-sm">{item.propertyCity}</p>
        <p className="text-xs">{item.buyerName} · {item.buyerEmail}</p>
      </div>
      <StatusBadge status={item.status} />
    </div>
    <h3 className="break-words font-semibold">{item.subject}</h3>
    <ol className="space-y-3" aria-label="Conversation">
      {messages.map((message, index) => <li key={message.id} className={index === 0
        ? 'mr-6 rounded-xl bg-slate-100 p-3 dark:bg-slate-800'
        : 'ml-6 rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950'}>
        <div className="flex flex-wrap justify-between gap-2 text-xs">
          <strong>{message.senderName}</strong>
          <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString('en-IN')}</time>
        </div>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm">{message.message}</p>
      </li>)}
    </ol>
    {item.status === 'CLOSED' && <p className="text-sm">Enquiry closed · {new Date(item.updatedAt).toLocaleString('en-IN')}</p>}
  </div>;
}
