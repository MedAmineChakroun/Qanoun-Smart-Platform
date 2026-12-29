import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import { CameraIcon } from 'lucide-react';
import { removePhoto, savePhoto } from '@/app/account/accountApi';
import { useAuth } from '@/app/auth/AuthContext.jsx';
import { ROLE_LAWYER, hasRole, localize } from '@/app/auth/authLogic';
import { PHOTO_MAX_FILE, PHOTO_SIDE, cropSquare } from '@/app/board/boardLogic';
import useAction from '@/app/useAction';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import UserAvatar from '@/components/common/UserAvatar.jsx';
import { Button } from '@/components/ui/button';

const VIEW = 256; // côté de l'aperçu, en pixels

/**
 * Dessine le carré choisi. L'image envoyée est toujours refaite ici : elle ne contient plus les informations
 * cachées de la photo d'origine (lieu, appareil, date).
 */
function toJpeg(image, position) {
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_SIDE;
  canvas.height = PHOTO_SIDE;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff'; // fond des images transparentes
  context.fillRect(0, 0, PHOTO_SIDE, PHOTO_SIDE);
  const { side, left, top } = cropSquare(
    image.naturalWidth,
    image.naturalHeight,
    position,
  );
  context.drawImage(image, left, top, side, side, 0, 0, PHOTO_SIDE, PHOTO_SIDE);
  return new Promise((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', 0.88);
  });
}

function CropDialog({ image, onClose, onSaved }) {
  const { t } = useTranslation();
  const { busy, errors, run } = useAction();
  const [position, setPosition] = useState({ zoom: 1, x: 0, y: 0 });
  const drag = useRef(null);

  const { naturalWidth: w, naturalHeight: h } = image;
  const { side, left, top } = cropSquare(w, h, position);
  const scale = VIEW / side;

  /** Garde un déplacement que l'image peut vraiment suivre, sinon la souris « tire dans le vide ». */
  const place = (next) => {
    const crop = cropSquare(w, h, next);
    setPosition({
      zoom: next.zoom,
      x: ((w - crop.side) / 2 - crop.left) / crop.side,
      y: ((h - crop.side) / 2 - crop.top) / crop.side,
    });
  };
  const move = (dx, dy) =>
    place({ ...position, x: position.x + dx, y: position.y + dy });

  const onKeyDown = (event) => {
    const step = {
      ArrowLeft: [-0.05, 0],
      ArrowRight: [0.05, 0],
      ArrowUp: [0, -0.05],
      ArrowDown: [0, 0.05],
    }[event.key];
    if (!step) return;
    event.preventDefault();
    move(...step);
  };

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          aria-describedby="photo-help"
          className="board text-start fixed left-1/2 top-1/2 z-50 w-[22rem] max-w-[92vw] -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-[14px] !bg-board-card p-6"
        >
          <Dialog.Title asChild>
            <h2>{t('account.photo.crop')}</h2>
          </Dialog.Title>
          <p id="photo-help" className="text-sm text-board-soft">
            {t('account.photo.cropHelp')}
          </p>
          {/* cadre que l'on déplace à la souris, au doigt ou au clavier */}
          {/* eslint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */}
          <div
            role="application"
            aria-label={t('account.photo.cropHelp')}
            tabIndex={0}
            dir="ltr"
            onKeyDown={onKeyDown}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = [event.clientX, event.clientY];
            }}
            onPointerMove={(event) => {
              if (!drag.current) return;
              const [x, y] = drag.current;
              drag.current = [event.clientX, event.clientY];
              move((event.clientX - x) / VIEW, (event.clientY - y) / VIEW);
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
            className="relative mx-auto touch-none cursor-move overflow-hidden rounded-full bg-white outline-none ring-board-green focus-visible:ring-2"
            style={{ width: VIEW, height: VIEW }}
          >
            <img
              src={image.src}
              alt=""
              draggable={false}
              className="absolute max-w-none select-none"
              style={{
                width: w * scale,
                height: h * scale,
                left: -left * scale,
                top: -top * scale,
              }}
            />
          </div>
          {/* eslint-enable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */}
          <label htmlFor="photo-zoom" className="block text-sm">
            {t('account.photo.zoom')}
            <input
              id="photo-zoom"
              type="range"
              min="1"
              max="4"
              step="0.05"
              value={position.zoom}
              onChange={(event) =>
                place({ ...position, zoom: Number(event.target.value) })
              }
              className="mt-1 w-full accent-[var(--board-green-fill)]"
            />
          </label>
          <ErrorBanner messages={errors} />
          <div className="flex gap-3">
            <Button
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () =>
                  onSaved(await savePhoto(await toJpeg(image, position))),
                )
              }
            >
              {t('account.photo.save')}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('lawyer.cancel')}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Photo de profil : choisir un fichier, le recadrer, l'enregistrer, ou revenir aux initiales. */
export default function PhotoEditor() {
  const { t } = useTranslation();
  const { user, updateUser } = useAuth();
  const { busy, errors, setErrors, run } = useAction();
  const [image, setImage] = useState(null);
  const input = useRef(null);
  useEffect(() => () => image && URL.revokeObjectURL(image.src), [image]);

  const choose = (event) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // le même fichier peut être choisi deux fois
    setErrors([]);
    if (!file) return;
    if (file.size > PHOTO_MAX_FILE) {
      setErrors(['account.err.photoSize']);
      return;
    }
    const picture = new Image();
    picture.onload = () => setImage(picture);
    picture.onerror = () => {
      URL.revokeObjectURL(picture.src);
      setErrors(['account.err.photoFormat']);
    };
    picture.src = URL.createObjectURL(file);
  };

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <button
        type="button"
        onClick={() => input.current?.click()}
        aria-label={t('account.photo.choose')}
        className="group relative shrink-0 rounded-full"
      >
        <UserAvatar
          name={user.fullName}
          email={user.email}
          photoId={user.photoId}
          className="h-28 w-28 text-3xl"
        />
        <span className="absolute bottom-0 end-0 flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-board-card bg-board-green-fill text-white">
          <CameraIcon className="h-4 w-4" aria-hidden="true" />
        </span>
      </button>
      <div className="space-y-3 text-center sm:text-start">
        <p className="text-sm text-board-soft">
          {t(
            hasRole(user, ROLE_LAWYER)
              ? 'account.photo.helpLawyer'
              : 'account.photo.help',
          )}
        </p>
        <div className="flex flex-wrap justify-center gap-3 sm:justify-start">
          <Button type="button" onClick={() => input.current?.click()}>
            {t(user.photoId ? 'account.photo.change' : 'account.photo.choose')}
          </Button>
          {user.photoId && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await removePhoto();
                  updateUser({ photoId: null });
                })
              }
            >
              {t('account.photo.remove')}
            </Button>
          )}
        </div>
        <ErrorBanner messages={errors} />
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={localize(t, 'account.photo.choose')}
        onChange={choose}
        className="hidden"
      />
      {image && (
        <CropDialog
          image={image}
          onClose={() => setImage(null)}
          onSaved={({ photoId }) => {
            updateUser({ photoId });
            setImage(null);
          }}
        />
      )}
    </div>
  );
}
