import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  changePassword,
  deleteAccount,
  fetchProfile,
  updateProfile,
} from '@/app/account/accountApi';
import { passwordChangeErrors } from '@/app/account/accountLogic';
import { useAuth } from '@/app/auth/AuthContext.jsx';
import { ROLE_CITOYEN, hasRole } from '@/app/auth/authLogic';
import { formatDate } from '@/app/forum/forumLogic';
import useAsync from '@/app/forum/useAsync';
import useAction from '@/app/useAction';
import PhotoEditor from '@/components/account/PhotoEditor.jsx';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import FormField from '@/components/auth/FormField.jsx';
import Page, { CARD } from '@/components/common/Page.jsx';
import { Button } from '@/components/ui/button';

function CheckboxField({ id, label, hint, checked, onChange }) {
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-4 w-4"
      />
      <label htmlFor={id} className="text-sm">
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-gray-600">{hint}</span>}
      </label>
    </div>
  );
}

function InfoForm({ profile }) {
  const { t, i18n } = useTranslation();
  const { renewSession } = useAuth();
  const { busy, errors, run } = useAction();
  const [form, setForm] = useState(profile);
  const [nameError, setNameError] = useState('');
  const [saved, setSaved] = useState(false);

  const change = (field, value) => {
    setForm((old) => ({ ...old, [field]: value }));
    setNameError('');
    setSaved(false);
  };
  const submit = (event) => {
    event.preventDefault();
    if (form.fullName.trim().length < 2) {
      setNameError('auth.err.nameRequired');
      return;
    }
    run(async () => {
      renewSession(await updateProfile(form));
      setSaved(true);
    });
  };

  return (
    <form onSubmit={submit} noValidate className={`${CARD} space-y-4`}>
      <h2>{t('account.info')}</h2>
      <PhotoEditor />
      <p className="text-sm text-gray-700">
        {t('auth.email')} : <bdi className="font-medium">{profile.email}</bdi>
        {Number.isFinite(profile.createdAt) && (
          <span className="block text-gray-500">
            {t('account.since', {
              date: formatDate(profile.createdAt, i18n.language),
            })}
          </span>
        )}
      </p>
      <FormField
        id="fullName"
        dir="auto"
        label="auth.fullName"
        autoComplete="name"
        maxLength={100}
        disabled={!profile.canRename}
        hint={profile.canRename ? undefined : 'account.err.nameLocked'}
        value={form.fullName}
        onChange={(event) => change('fullName', event.target.value)}
        error={nameError}
      />
      {hasRole(profile, ROLE_CITOYEN) && (
        <CheckboxField
          id="emailNotifications"
          label={t('account.notifications')}
          checked={form.emailNotifications}
          onChange={(value) => change('emailNotifications', value)}
        />
      )}
      <ErrorBanner messages={errors} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {t('account.save')}
        </Button>
        <span role="status" className="text-sm font-medium text-green-700">
          {saved ? t('account.saved') : ''}
        </span>
      </div>
    </form>
  );
}

const EMPTY = { current: '', password: '', confirm: '' };

function PasswordForm() {
  const { t } = useTranslation();
  const { renewSession } = useAuth();
  const { busy, errors, run } = useAction();
  const [form, setForm] = useState(EMPTY);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saved, setSaved] = useState(false);

  const submit = (event) => {
    event.preventDefault();
    const problems = passwordChangeErrors(form);
    setFieldErrors(problems);
    setSaved(false);
    if (Object.keys(problems).length > 0) return;
    run(async () => {
      renewSession(await changePassword(form));
      setForm(EMPTY);
      setSaved(true);
    });
  };

  const field = (id, label, autoComplete, hint) => (
    <FormField
      id={id}
      type="password"
      label={label}
      hint={hint}
      autoComplete={autoComplete}
      value={form[id]}
      onChange={(event) =>
        setForm((old) => ({ ...old, [id]: event.target.value }))
      }
      error={fieldErrors[id]}
    />
  );

  return (
    <form onSubmit={submit} noValidate className={`${CARD} space-y-4`}>
      <h2>{t('account.password')}</h2>
      <p className="text-sm text-gray-700">{t('account.passwordHelp')}</p>
      {field('current', 'account.currentPassword', 'current-password')}
      {field(
        'password',
        'account.newPassword',
        'new-password',
        'auth.passwordHint',
      )}
      {field('confirm', 'auth.confirm', 'new-password')}
      <ErrorBanner messages={errors} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {t('account.changePassword')}
        </Button>
        <span role="status" className="text-sm font-medium text-green-700">
          {saved ? t('account.passwordChanged') : ''}
        </span>
      </div>
    </form>
  );
}

function DeleteForm({ profile }) {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { busy, errors, run } = useAction();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [deletePosts, setDeletePosts] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (!password) {
      setError('auth.err.passwordRequired');
      return;
    }
    const done = await run(() => deleteAccount({ password, deletePosts }));
    if (!done) return;
    navigate('/', { replace: true });
    logout();
  };

  return (
    <section className={`${CARD} space-y-4`}>
      <h2>{t('account.delete.title')}</h2>
      <p className="text-sm text-gray-700">
        {t(
          profile.canDelete ? 'account.delete.help' : 'account.err.adminDelete',
        )}
      </p>
      {profile.canDelete && !open && (
        <Button
          type="button"
          variant="outline"
          className="text-red-700"
          onClick={() => setOpen(true)}
        >
          {t('account.delete.open')}
        </Button>
      )}
      {open && (
        <form
          onSubmit={submit}
          noValidate
          className="space-y-4 rounded-lg border border-red-200 bg-red-50 p-4"
        >
          {profile.posts > 0 && (
            <CheckboxField
              id="deletePosts"
              label={t('account.delete.posts', { n: profile.posts })}
              hint={t('account.delete.postsHint')}
              checked={deletePosts}
              onChange={setDeletePosts}
            />
          )}
          <FormField
            id="deletePassword"
            type="password"
            label="account.delete.password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setError('');
            }}
            error={error}
          />
          <ErrorBanner messages={errors} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="destructive" disabled={busy}>
              {t('account.delete.submit')}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              {t('lawyer.cancel')}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

/** « Mon profil » : nom, e-mails reçus, mot de passe, suppression du compte. */
export default function Profile() {
  const { t } = useTranslation();
  const { data, loading, error } = useAsync(fetchProfile);
  return (
    <Page title={t('nav.profile')} busy={loading && !data} error={error}>
      {data && (
        <div className="grid grid-cols-1 items-start gap-7 xl:grid-cols-2">
          <InfoForm profile={data} />
          <div className="space-y-7">
            <PasswordForm />
            <DeleteForm profile={data} />
          </div>
        </div>
      )}
    </Page>
  );
}
