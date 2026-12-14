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
    <div className="studio-login">
      <div className="studio-login-form">
        <div className="studio-login-header">
          <h1>Studio</h1>
          <p>
            Sign in with an authorized GitHub account to open the writing
            studio.
          </p>
        </div>

        {authError ? (
          <p className="studio-login-error" role="alert">
            {authError}
          </p>
        ) : null}

        <button
          type="button"
          onClick={onLogin}
          disabled={authLoading}
          className="studio-login-btn"
        >
          {authLoading ? "Redirecting..." : "Continue with GitHub"}
        </button>
      </div>
    </div>
  );
}
