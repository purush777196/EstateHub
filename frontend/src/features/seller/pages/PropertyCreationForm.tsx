import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import { ENV_CONFIG } from '@/services/apiClient';
import { propertySchema, type PropertyInput } from './propertyValidation';

export const labels = {
  title: 'Property title', description: 'Description', category: 'Property category',
  listingType: 'Listing type', price: 'Price (₹)', builtUpArea: 'Area (sq ft)',
  bedrooms: 'Bedrooms', bathrooms: 'Bathrooms', addressLine: 'Address',
  city: 'City', state: 'State', pincode: 'PIN code', furnishing: 'Furnishing status',
  amenities: 'Amenities (optional, comma-separated)',
};

const choices: Partial<Record<keyof PropertyInput, readonly string[]>> = {
  category: propertySchema.shape.category.options.filter(c => !ENV_CONFIG.useMockApi || c !== 'COMMERCIAL'),
  listingType: propertySchema.shape.listingType.options,
  furnishing: propertySchema.shape.furnishing.options,
};

const numbers = ['price', 'builtUpArea', 'bedrooms', 'bathrooms'];

interface Props {
  initial?: PropertyInput;
  saving: boolean;
  onSave: (input: PropertyInput) => Promise<void>;
  onCancel: () => void;
}

export default function PropertyCreationForm({ saving, onSave, onCancel, initial }: Props) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [rent, setRent] = useState(initial?.listingType === 'RENT');
  return (
    <form noValidate onSubmit={event => {
      event.preventDefault();
      if (saving) return;
      const form = new FormData(event.currentTarget);
      const result = propertySchema.safeParse({
        ...initial,
        ...Object.fromEntries(form),
        ...Object.fromEntries(numbers.map(key => [key, form.get(key) ? Number(form.get(key)) : NaN])),
        amenities: String(form.get('amenities')).split(',').map(name => name.trim()).filter(Boolean),
      });
      if (!result.success) {
        setErrors(Object.fromEntries(result.error.issues.map(issue => [
          issue.path[0], issue.code === 'invalid_type' ? 'Enter a number' : issue.message,
        ])));
        toast.error('Check the highlighted property details');
        return;
      }
      setErrors({});
      void onSave(result.data);
    }}>
      <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
        {(Object.keys(labels) as (keyof PropertyInput)[]).map(key => {
          if (initial && choices[key]) return null;
          const props = {
            defaultValue: key === 'amenities' ? initial?.amenities.join(', ') : initial?.[key],
            name: key, required: key !== 'amenities', 'aria-invalid': !!errors[key],
            className: 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:bg-slate-900 aria-invalid:border-red-500',
          };
          const options = choices[key];
          return (
            <label key={key} className={['title', 'description', 'addressLine', 'amenities'].includes(key) ? 'sm:col-span-2' : ''}>
              <span className="text-sm font-medium">{key === 'price' && rent ? 'Monthly rent (₹)' : labels[key]}</span>
              {options ? <select {...props} onChange={e => {
                if (key === 'listingType') setRent(e.target.value === 'RENT');
              }}>
                {options.map(value => <option key={value} value={value}>
                  {value[0] + value.slice(1).toLowerCase().replace(/_/g, ' ')}
                </option>)}
              </select> : key === 'description' ? <textarea {...props} rows={3} />
                : <input {...props} type={numbers.includes(key) ? 'number' : 'text'}
                    step={['price', 'builtUpArea'].includes(key) ? '0.01' : undefined}
                    inputMode={key === 'pincode' ? 'numeric' : undefined}
                    placeholder={key === 'amenities' ? 'Parking, lift, power backup' : undefined} />}
              {errors[key] && <span role="alert" className="text-sm text-red-600">{errors[key]}</span>}
            </label>
          );
        })}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button type="submit">{saving ? 'Saving…' : initial ? 'Save changes' : 'Save as draft'}</Button>
        </div>
      </fieldset>
    </form>
  );
}
