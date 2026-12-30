import { useState } from 'react';
import { toast } from 'sonner';
import { Button, Card } from '@/components/ui';
import { profileSchema, type Profile } from './useSellerProfile';

const labels = {
  fullName: 'Full name', phone: 'Contact number', companyName: 'Business name',
  sellerType: 'Seller type', address: 'Business address', city: 'City', state: 'State',
  avatarUrl: 'Profile image URL', bio: 'Business description',
};
const fields = Object.keys(labels) as (keyof Profile)[];

interface Props {
  profile: Profile;
  editing: boolean;
  saving: boolean;
  setEditing: (editing: boolean) => void;
  save: (values: Profile) => Promise<boolean>;
}

export default function SellerProfileForm({ profile, editing, saving, setEditing, save }: Props) {
  const [draft, setDraft] = useState(profile);
  const [broken, setBroken] = useState('');
  const [errors, setErrors] = useState<Partial<Record<keyof Profile, string>>>({});
  const complete = fields.filter(key => draft[key].trim() && profileSchema.shape[key].safeParse(draft[key]).success);
  const percent = Math.round(100 * complete.length / fields.length);
  const preview = draft.avatarUrl.trim();

  return (
    <Card>
      <div className="flex items-center gap-5 border-b pb-5">
        {preview && preview !== broken && profileSchema.shape.avatarUrl.safeParse(preview).success
          ? <img className="h-20 w-20 rounded-full object-cover" src={preview} referrerPolicy="no-referrer"
              alt="Profile preview" onError={() => setBroken(preview)} />
          : <span className="grid h-20 w-20 place-items-center rounded-full bg-blue-50 text-2xl text-blue-800">
              {draft.fullName.trim()[0]?.toUpperCase() || '?'}
            </span>}
        <div className="flex-1">
          <p className="font-semibold">Profile completion · {percent}%</p>
          <progress className="w-full accent-blue-600" aria-label="Profile completion" max={100} value={percent} />
          {preview && preview === broken && <p role="status">Image preview unavailable</p>}
        </div>
      </div>
      <form className="mt-5 grid gap-5 sm:grid-cols-2" noValidate onSubmit={async event => {
        event.preventDefault();
        if (!editing || saving) return;
        const result = profileSchema.safeParse(draft);
        if (!result.success) {
          setErrors(Object.fromEntries(result.error.issues.map(issue => [issue.path[0], issue.message])));
          toast.error('Check the highlighted fields');
          return;
        }
        if (await save(result.data)) setEditing(false);
      }}>
        {fields.map(key => {
          const props = {
            name: key, value: draft[key], disabled: saving,
            required: ['fullName', 'phone', 'sellerType'].includes(key),
            'aria-invalid': !!errors[key],
            className: 'mt-1 block w-full rounded-lg border bg-transparent px-3 py-2 aria-invalid:border-red-500',
            onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
              setDraft({ ...draft, [key]: event.target.value });
              setErrors({ ...errors, [key]: undefined });
            },
          };
          return (
            <label key={key} className={['address', 'bio', 'avatarUrl'].includes(key) ? 'sm:col-span-2' : ''}>
              <span className="text-sm font-medium">{labels[key]}{editing && props.required && ' *'}</span>
              {!editing ? <span className="block whitespace-pre-wrap break-words">{draft[key] || '—'}</span>
                : key === 'sellerType' ? <select {...props}>
                    <option value="">Select seller type</option>
                    {profileSchema.shape.sellerType.options.map(type => <option key={type}>{type}</option>)}
                  </select>
                : key === 'bio' ? <textarea {...props} rows={4} />
                : <input {...props} type={key === 'phone' ? 'tel' : key === 'avatarUrl' ? 'url' : 'text'}
                    placeholder={key === 'avatarUrl' ? 'https://…' : undefined} />}
              {errors[key] && <span role="alert" className="text-sm text-red-600">{errors[key]}</span>}
            </label>
          );
        })}
        <div className="flex justify-end gap-3 sm:col-span-2">
          {editing ? <>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setEditing(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
          </> : <Button type="button" onClick={() => setEditing(true)}>Edit profile</Button>}
        </div>
      </form>
    </Card>
  );
}
