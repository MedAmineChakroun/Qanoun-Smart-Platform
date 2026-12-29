import { useTranslation } from 'react-i18next';
import { GOVERNORATES, SECTIONS } from '@/app/lawyers/lawyerInfo';
import FormField from './FormField.jsx';
import SelectField from './SelectField.jsx';

/** Numéro, section et gouvernorat : ce que l'administrateur compare avec l'annuaire de l'Ordre. */
export default function LawyerFields({ form, errors, onChange }) {
  const { t } = useTranslation();
  return (
    <>
      <FormField
        id="barNumber"
        label="auth.barNumber"
        maxLength={50}
        value={form.barNumber}
        onChange={onChange}
        error={errors.barNumber}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="section"
          label="lawyer.section"
          placeholder="lawyer.choose"
          options={SECTIONS.map((value) => ({
            value,
            label: t(`lawyer.sections.${value}`),
          }))}
          value={form.section}
          onChange={onChange}
          error={errors.section}
        />
        <SelectField
          id="governorate"
          label="lawyer.governorate"
          placeholder="lawyer.choose"
          options={GOVERNORATES.map((value) => ({
            value,
            label: t(`lawyer.governorates.${value}`),
          }))}
          value={form.governorate}
          onChange={onChange}
          error={errors.governorate}
        />
      </div>
    </>
  );
}
