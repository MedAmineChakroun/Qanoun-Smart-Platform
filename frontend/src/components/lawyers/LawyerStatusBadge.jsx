import { useTranslation } from 'react-i18next';
import { cn } from '@/utils/utils';

const STYLES = {
  pending: 'bg-amber-100 text-amber-800',
  code_sent: 'bg-blue-100 text-blue-800',
  verified: 'bg-green-100 text-green-800',
  expired: 'bg-amber-100 text-amber-800',
  rejected: 'bg-red-100 text-red-800',
};

export default function LawyerStatusBadge({ status }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        'whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold',
        STYLES[status],
      )}
    >
      {t(`lawyer.status.${status}`)}
    </span>
  );
}
