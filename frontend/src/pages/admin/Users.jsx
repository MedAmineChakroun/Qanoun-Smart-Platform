import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  fetchUsers,
  reactivateUser,
  removeUserPhoto,
  suspendUser,
} from '@/app/admin/adminApi';
import { ROLE_ADMIN, roleLabelKey } from '@/app/auth/authLogic';
import { formatDate } from '@/app/forum/forumLogic';
import useAsync from '@/app/forum/useAsync';
import useAction from '@/app/useAction';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import Page from '@/components/common/Page.jsx';
import ReasonForm from '@/components/common/ReasonForm.jsx';
import UserAvatar from '@/components/common/UserAvatar.jsx';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

function UserRow({ user, onChanged }) {
  const { t, i18n } = useTranslation();
  const { busy, errors, run } = useAction();
  const [suspending, setSuspending] = useState(false);

  return (
    <li className="space-y-3 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <UserAvatar
          name={user.fullName}
          email={user.email}
          photoId={user.photoId}
          className="h-12 w-12"
        />
        <div className="min-w-0 grow">
          <p className="break-words font-medium">
            <bdi>{user.fullName}</bdi>{' '}
            <span className="ms-1 whitespace-nowrap rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700">
              {t(roleLabelKey(user.role))}
            </span>
            {user.suspended && (
              <span className="ms-1 whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
                {t('admin.users.suspended')}
              </span>
            )}
          </p>
          <p className="break-words text-sm text-gray-600">
            <bdi>{user.email}</bdi>
          </p>
          <p className="text-xs text-gray-500">
            {t('admin.users.facts', {
              date: formatDate(user.createdAt, i18n.language) || '—',
              n: user.posts,
            })}
          </p>
        </div>
        {user.photoId && user.role !== ROLE_ADMIN && !suspending && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(async () => onChanged(await removeUserPhoto(user.id)))
            }
          >
            {t('account.photo.remove')}
          </Button>
        )}
        {user.role !== ROLE_ADMIN &&
          !suspending &&
          (user.suspended ? (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() =>
                run(async () => onChanged(await reactivateUser(user.id)))
              }
            >
              {t('admin.users.reactivate')}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-red-700"
              onClick={() => setSuspending(true)}
            >
              {t('admin.users.suspend.open')}
            </Button>
          ))}
      </div>
      {user.suspended && (
        <p className="text-sm text-gray-700">
          {t('admin.reasonGiven')} <bdi>{user.suspensionReason}</bdi>
        </p>
      )}
      <ErrorBanner messages={errors} />
      {suspending && (
        <ReasonForm
          id={`suspend-${user.id}`}
          prefix="admin.users.suspend"
          busy={busy}
          onCancel={() => setSuspending(false)}
          onSubmit={(reason) =>
            run(async () => {
              await suspendUser(user.id, reason);
              setSuspending(false);
              onChanged();
            })
          }
        />
      )}
    </li>
  );
}

/** Tous les comptes : recherche par nom ou adresse, suspension et réactivation. */
export default function Users() {
  const { t } = useTranslation();
  // La barre du haut ouvre « /admin/utilisateurs?q=amira ».
  const [params] = useSearchParams();
  const fromUrl = params.get('q') ?? '';
  const [draft, setDraft] = useState(fromUrl);
  const [query, setQuery] = useState({ search: fromUrl, page: 1 });
  useEffect(() => {
    setDraft(fromUrl);
    setQuery({ search: fromUrl, page: 1 });
  }, [fromUrl]);
  const { data, loading, error, reload } = useAsync(
    () => fetchUsers(query.search, query.page),
    [query],
  );
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <Page
      title={t('admin.users.title')}
      subtitle={t('admin.users.subtitle')}
      busy={loading && !data}
      error={error}
    >
      <form
        role="search"
        className="flex flex-wrap gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery({ search: draft.trim(), page: 1 });
        }}
      >
        <Input
          type="search"
          dir="auto"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t('admin.users.search')}
          aria-label={t('admin.users.search')}
          className="max-w-sm bg-white"
        />
        <Button type="submit">{t('admin.users.searchButton')}</Button>
      </form>

      {data && (
        <>
          <p className="text-sm text-gray-600" role="status">
            {t('admin.users.count', { n: data.total })}
          </p>
          {data.items.length > 0 && (
            <ul className="divide-y divide-board-line rounded-[14px] bg-board-card shadow-board">
              {data.items.map((user) => (
                <UserRow key={user.id} user={user} onChanged={reload} />
              ))}
            </ul>
          )}
          {pages > 1 && (
            <div className="flex items-center justify-center gap-4 text-sm">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={query.page <= 1}
                onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}
              >
                {t('admin.users.previous')}
              </Button>
              <span>{t('admin.users.page', { page: query.page, pages })}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={query.page >= pages}
                onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}
              >
                {t('admin.users.next')}
              </Button>
            </div>
          )}
        </>
      )}
    </Page>
  );
}
