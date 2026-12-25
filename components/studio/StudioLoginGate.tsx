"use client";

interface StudioLoginGateProps {
  authError: string | null;
  authLoading: boolean;
  onLogin: () => void;
}

export function StudioLoginGate({
  authError,
  authLoading,
  onLogin,
}: StudioLoginGateProps) {
  return (
    <div className="min-h-[60vh] flex items-center">
      <div className="w-full max-w-[22rem] flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5 mb-1">
          <h1 className="text-ds-base font-medium text-ink mt-3">Studio</h1>
          <p className="text-ds-sm text-muted">
            Sign in with an authorized GitHub account to open the writing
            studio.
          </p>
        </div>

        {authError ? (
          <p className="text-ds-sm text-error" role="alert">
            {authError}
          </p>
        ) : null}

        <button
          type="button"
          onClick={onLogin}
          disabled={authLoading}
          className="self-start px-3 py-1.5 text-ds-sm font-medium text-paper bg-ink rounded-md transition-opacity duration-150 hover:opacity-85"
        >
          {authLoading ? "Redirecting..." : "Continue with GitHub"}
        </button>
      </div>
    </div>
  );
}
