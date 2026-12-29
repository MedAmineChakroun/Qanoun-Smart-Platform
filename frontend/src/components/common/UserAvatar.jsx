import { useEffect, useState } from 'react';
import { photoUrl } from '@/app/auth/authApi';
import { initials } from '@/app/auth/authLogic';
import { cn } from '@/utils/utils';

/** Photo de profil, ou les initiales si la personne n'en a pas (ou si l'image ne se charge pas). */
export default function UserAvatar({ name, email, photoId, className }) {
  const url = photoUrl(photoId);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-board-green-soft text-sm font-semibold text-board-green-ink',
        className,
      )}
    >
      {url && !failed ? (
        <img
          src={url}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        initials(name, email)
      )}
    </span>
  );
}
