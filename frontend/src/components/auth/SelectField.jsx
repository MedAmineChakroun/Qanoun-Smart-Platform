import { useTranslation } from 'react-i18next';
import { localize } from '@/app/auth/authLogic';
import { Label } from '@/components/ui/label';
import { cn } from '@/utils/utils';

/** Liste déroulante avec libellé et message d'erreur. `options` : [{ value, label }] déjà traduites. */
export default function SelectField({
  id,
  label,
  placeholder,
  options,
  error,
  ...selectProps
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{localize(t, label)}</Label>
      <select
        id={id}
        name={id}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(
          'h-9 w-full rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-800',
          error && 'border-red-500',
        )}
        {...selectProps}
      >
        <option value="">{localize(t, placeholder)}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={`${id}-error`} className="text-xs text-red-600">
          {localize(t, error)}
        </p>
      )}
    </div>
  );
}
