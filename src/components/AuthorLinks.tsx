import type { FC } from 'react';
import { useLocale } from '../i18n';

export const AUTHOR_NAME = 'Linying Assad';
export const AUTHOR_GITHUB_URL = 'https://github.com/Al-assad/makea';
export const AUTHOR_X_URL = 'https://x.com/assad_lin';

export const GitHubIcon: FC<{ size?: number }> = ({ size = 15 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.69-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a10.97 10.97 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
  </svg>
);

export const XIcon: FC<{ size?: number }> = ({ size = 14 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
  </svg>
);

export interface AuthorLinkButtonsProps {
  showDivider?: boolean;
}

export const AuthorLinkButtons: FC<AuthorLinkButtonsProps> = ({
  showDivider = true,
}) => {
  return (
    <>
      {showDivider && <span className="makea-tool-divider" aria-hidden="true" />}
      <a
        href={AUTHOR_GITHUB_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="paper-button icon makea-social-btn"
        aria-label="GitHub · MAKEA"
        title="GitHub · MAKEA"
      >
        <GitHubIcon size={15} />
      </a>
      <a
        href={AUTHOR_X_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="paper-button icon makea-social-btn"
        aria-label={`X · ${AUTHOR_NAME} (@assad_lin)`}
        title={`X · ${AUTHOR_NAME} (@assad_lin)`}
      >
        <XIcon size={13.5} />
      </a>
    </>
  );
};

export interface AuthorColophonProps {
  className?: string;
}

export const AuthorColophon: FC<AuthorColophonProps> = ({ className }) => {
  const { t } = useLocale();
  return (
    <p className={className ? `makea-author-colophon ${className}` : 'makea-author-colophon'}>
      <span>{t('unofficialNote')}</span>
      <span className="makea-colophon-sep" aria-hidden="true">·</span>
      <span className="makea-colophon-credit">
        <span>by {AUTHOR_NAME}</span>
        <span className="makea-colophon-sep" aria-hidden="true">·</span>
        <a href={AUTHOR_GITHUB_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
        <span className="makea-colophon-sep" aria-hidden="true">·</span>
        <a href={AUTHOR_X_URL} target="_blank" rel="noopener noreferrer">X</a>
      </span>
    </p>
  );
};
