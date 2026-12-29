import { useTranslation } from 'react-i18next';
import { DELETED_AUTHOR } from '@/app/forum/forumLogic';

/** Nom d'un auteur, isolé du sens de la phrase ; « Compte supprimé » est traduit. */
export default function AuthorName({ name }) {
  const { t } = useTranslation();
  return (
    <bdi>
      {name === DELETED_AUTHOR ? t('forum.deletedAuthor') : name || '—'}
    </bdi>
  );
}
