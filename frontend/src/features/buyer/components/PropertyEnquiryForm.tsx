import React, { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Select, Textarea } from '@/components/ui';
import {
  enquiriesService,
  enquiryFormSchema,
  type BuyerEnquiryRecord,
  type CreateEnquiryInput,
} from '@/features/buyer/services/enquiries.service';
import { usePropertyStore } from '@/store/propertyStore';

export interface PropertyEnquiryFormProps {
  propertyId?: string;
  recipientLabel?: string;
  onSubmitEnquiry?: (input: CreateEnquiryInput) => Promise<BuyerEnquiryRecord | null>;
  onSubmitted?: (enquiry: BuyerEnquiryRecord) => void;
}

export const PropertyEnquiryForm: React.FC<PropertyEnquiryFormProps> = ({
  propertyId: fixedPropertyId,
  recipientLabel,
  onSubmitEnquiry,
  onSubmitted,
}) => {
  const properties = usePropertyStore((s) => s.properties);
  const [selectedPropertyId, setSelectedPropertyId] = useState(
    fixedPropertyId ?? properties[0]?.id ?? '',
  );
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (fixedPropertyId) {
      setSelectedPropertyId(fixedPropertyId);
    }
  }, [fixedPropertyId]);

  const activePropertyId = fixedPropertyId ?? selectedPropertyId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate: CreateEnquiryInput = {
      propertyId: activePropertyId,
      subject: subject.trim(),
      message: message.trim(),
    };

    const parsed = enquiryFormSchema.safeParse(candidate);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Please check your enquiry fields.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    setValidationError(null);
    setSubmitting(true);

    if (onSubmitEnquiry) {
      const created = await onSubmitEnquiry(parsed.data);
      setSubmitting(false);
      if (created) {
        setSubject('');
        setMessage('');
        onSubmitted?.(created);
      }
      return;
    }

    const res = await enquiriesService.createEnquiry(parsed.data);
    setSubmitting(false);

    if (res.success && res.data) {
      toast.success(res.message || 'Enquiry sent successfully.');
      setSubject('');
      setMessage('');
      onSubmitted?.(res.data);
    } else {
      const errMsg = res.error || 'Failed to send enquiry.';
      setValidationError(errMsg);
      toast.error(errMsg);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
      {recipientLabel && (
        <p className="text-xs font-medium text-[#059669]">
          Routed to {recipientLabel}
        </p>
      )}

      {!fixedPropertyId && (
        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Property</span>
          <Select
            aria-label="Property"
            value={selectedPropertyId}
            disabled={submitting}
            onChange={(e) => {
              setValidationError(null);
              setSelectedPropertyId(e.target.value);
            }}
          >
            {properties.slice(0, 20).map((prop) => (
              <option key={prop.id} value={prop.id}>
                {prop.title}
              </option>
            ))}
          </Select>
        </label>
      )}

      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Subject</span>
        <Input
          aria-label="Enquiry Subject"
          placeholder="e.g. Request for floor plan & site visit"
          value={subject}
          disabled={submitting}
          onChange={(e) => {
            setValidationError(null);
            setSubject(e.target.value);
          }}
        />
      </label>

      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Message</span>
        <Textarea
          rows={3}
          aria-label="Enquiry Message"
          placeholder="Ask about availability, pricing, floor plans, or site visits..."
          value={message}
          disabled={submitting}
          onChange={(e) => {
            setValidationError(null);
            setMessage(e.target.value);
          }}
        />
      </label>

      {validationError && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {validationError}
        </p>
      )}

      <Button type="submit" variant="secondary" className="w-full" disabled={submitting}>
        <Send className="h-4 w-4" /> {submitting ? 'Sending...' : 'Send Enquiry'}
      </Button>
    </form>
  );
};
