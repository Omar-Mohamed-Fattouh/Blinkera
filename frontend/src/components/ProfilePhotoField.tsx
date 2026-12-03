'use client';

import { useEffect, useId, useRef, useState } from 'react';

type ProfilePhotoFieldProps = {
  initialSrc?: string | null;
  initials: string;
  label: string;
  chooseLabel: string;
  changeLabel: string;
  hint: string;
  pendingHint: string;
};

export function ProfilePhotoField({
  initialSrc,
  initials,
  label,
  chooseLabel,
  changeLabel,
  hint,
  pendingHint
}: ProfilePhotoFieldProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialSrc ?? null);
  const [pendingFile, setPendingFile] = useState(false);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setPreviewUrl(initialSrc ?? null);
    setBroken(false);
    setPendingFile(false);
  }, [initialSrc]);

  useEffect(() => {
    return () => {
      if (previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const showImage = Boolean(previewUrl) && !broken;

  return (
    <div className="profile-photo-row">
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- local blob or API avatar route
        <img
          src={previewUrl!}
          alt=""
          className="profile-photo-preview"
          width={88}
          height={88}
          onError={() => setBroken(true)}
        />
      ) : (
        <span className="profile-photo-fallback" aria-hidden>
          {initials}
        </span>
      )}

      <div className="profile-photo-field">
        <p className="profile-photo-label">{label}</p>
        <div className="profile-photo-actions">
          <button
            type="button"
            className="button ghost profile-photo-choose"
            onClick={() => inputRef.current?.click()}
          >
            {previewUrl || pendingFile ? changeLabel : chooseLabel}
          </button>
          <input
            ref={inputRef}
            id={inputId}
            name="avatar"
            type="file"
            className="profile-photo-input"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              if (previewUrl?.startsWith('blob:')) {
                URL.revokeObjectURL(previewUrl);
              }
              if (!file) {
                setPreviewUrl(initialSrc ?? null);
                setPendingFile(false);
                setBroken(false);
                return;
              }
              setPreviewUrl(URL.createObjectURL(file));
              setPendingFile(true);
              setBroken(false);
            }}
          />
        </div>
        <p className="field-hint">{pendingFile ? pendingHint : hint}</p>
      </div>
    </div>
  );
}
