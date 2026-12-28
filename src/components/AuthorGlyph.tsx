import type { AIModelSpec } from '../shared/models';

export function OmniRouterLogo({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M16 3h5v5" />
      <path d="M4 20L21 3" />
      <path d="M21 16v5h-5" />
      <path d="M15 15l6 6" />
      <path d="M4 4l5 5" />
    </svg>
  );
}

export function AuthorGlyph({ model }: { model: AIModelSpec }) {
  return (
    <span
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold tracking-tight select-none"
      style={{
        borderColor: `${model.accentColor}44`,
        backgroundColor: `${model.accentColor}16`,
        color: model.accentColor,
      }}
      aria-hidden="true"
    >
      {model.glyph}
    </span>
  );
}
