import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/auth/AuthContext.jsx';
import { localize } from '@/app/auth/authLogic';
import { getFreshToken } from '@/app/authToken';
import { createAnswer, fetchQuestion, markSeen } from '@/app/forum/forumApi';
import { BODY_MAX, canAnswer, validateAnswer } from '@/app/forum/forumLogic';
import useAsync from '@/app/forum/useAsync';
import useMyLawyerStatus from '@/app/lawyers/useMyLawyerStatus';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import FormField from '@/components/auth/FormField.jsx';
import {
  AnswerStatus,
  ByLine,
  CategoryBadge,
  LawyerBadge,
  NotVerifiedNotice,
} from '@/components/forum/ForumParts.jsx';
import MessageActions from '@/components/forum/MessageActions.jsx';
import LegalNav from '@/components/legal/LegalNav.jsx';
import UserAvatar from '@/components/common/UserAvatar.jsx';
import { Button } from '@/components/ui/button';

export default function QuestionDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const lawyerStatus = useMyLawyerStatus();
  const {
    data: question,
    loading,
    error,
    reload,
  } = useAsync(
    async () => fetchQuestion(id, await getFreshToken()),
    [id, user?.id],
  );
  const [body, setBody] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [apiErrors, setApiErrors] = useState([]);
  const [sending, setSending] = useState(false);
  document.title = `${question?.title || t('forum.title')} - Qanoun-AI`;

  // L'auteur a ouvert sa question : les réponses ne sont plus « nouvelles » dans son espace.
  const mine = question?.mine;
  useEffect(() => {
    if (mine) markSeen(id).catch(() => {});
  }, [mine, id]);

  const submit = async (event) => {
    event.preventDefault();
    const errors = validateAnswer({ body });
    setFieldError(errors.body ?? '');
    setApiErrors([]);
    if (errors.body) return;
    setSending(true);
    try {
      await createAnswer(id, body, await getFreshToken());
      setBody('');
      reload();
    } catch (err) {
      setApiErrors(err.messages ?? ['auth.err.generic']);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F1F1] text-gray-900">
      <LegalNav />
      <main className="text-start mx-auto max-w-3xl space-y-6 px-4 py-8">
        <Link to="/forum" className="text-sm text-blue-700 hover:underline">
          {t('forum.backToForum')}
        </Link>

        {loading && !question && (
          <p className="text-gray-500">{t('forum.loading')}</p>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800"
          >
            {localize(t, error.message)}
          </p>
        )}

        {question && (
          <>
            <article className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <CategoryBadge category={question.category} />
                <AnswerStatus
                  count={question.answers?.length ?? question.answersCount}
                />
              </div>
              <h1 dir="auto" className="mt-3 text-2xl font-semibold">
                {question.title}
              </h1>
              <div className="mt-1">
                <ByLine
                  name={question.authorName}
                  createdAt={question.createdAt}
                />
              </div>
              <p
                dir="auto"
                className="mt-4 whitespace-pre-line leading-relaxed text-gray-800"
              >
                {question.body}
              </p>
              {isAuthenticated && (
                <MessageActions
                  kind="questions"
                  message={question}
                  onDeleted={() => navigate('/forum', { replace: true })}
                />
              )}
            </article>

            <section aria-live="polite" className="space-y-4">
              <h2 className="text-xl font-semibold">
                {t('forum.detail.answersTitle')}
              </h2>
              {(question.answers ?? []).map((answer) => (
                <article
                  key={answer.id}
                  className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      name={answer.lawyerName}
                      photoId={answer.lawyerPhotoId}
                      className="h-12 w-12"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <LawyerBadge verified={answer.lawyerVerified} />
                      <ByLine
                        name={answer.lawyerName}
                        createdAt={answer.createdAt}
                      />
                    </div>
                  </div>
                  <p
                    dir="auto"
                    className="mt-3 whitespace-pre-line leading-relaxed text-gray-800"
                  >
                    {answer.body}
                  </p>
                  {isAuthenticated && (
                    <MessageActions
                      kind="answers"
                      message={answer}
                      onDeleted={reload}
                    />
                  )}
                </article>
              ))}
              {(question.answers ?? []).length === 0 && (
                <p className="rounded-lg border border-gray-200 bg-white p-5 text-gray-600">
                  {t('forum.detail.noAnswers')}
                </p>
              )}
            </section>

            {canAnswer(user) && lawyerStatus && lawyerStatus !== 'verified' && (
              <NotVerifiedNotice status={lawyerStatus} />
            )}
            {lawyerStatus === 'verified' && (
              <form
                onSubmit={submit}
                noValidate
                className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
              >
                <ErrorBanner messages={apiErrors} />
                <FormField
                  id="answer"
                  multiline
                  label="forum.detail.yourAnswer"
                  hint="forum.new.qBodyHint"
                  maxLength={BODY_MAX + 500}
                  dir="auto"
                  value={body}
                  onChange={(event) => {
                    setBody(event.target.value);
                    setFieldError('');
                  }}
                  error={fieldError}
                />
                <Button type="submit" disabled={sending}>
                  {sending
                    ? t('forum.detail.sending')
                    : t('forum.detail.sendAnswer')}
                </Button>
              </form>
            )}
            {!canAnswer(user) && (
              <p className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700">
                {isAuthenticated
                  ? t('forum.detail.onlyLawyers')
                  : t('forum.detail.loginToAnswer')}{' '}
                {!isAuthenticated && (
                  <Link
                    to="/sign-in"
                    state={{ from: `/forum/${id}` }}
                    className="font-medium text-blue-700 hover:underline"
                  >
                    {t('nav.login')}
                  </Link>
                )}
              </p>
            )}
            <p className="text-xs text-gray-500">
              {t('forum.detail.disclaimer')}
            </p>
          </>
        )}
      </main>
    </div>
  );
}
