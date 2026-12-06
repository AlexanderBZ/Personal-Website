"use client";

interface FreewriteLoginGateProps {
  authError: string | null;
  authLoading: boolean;
  onLogin: () => void;
}

export function FreewriteLoginGate({
  authError,
  authLoading,
  onLogin,
}: FreewriteLoginGateProps) {
  return (
    <div className="freewrite-login">
      <div className="freewrite-login-form">
        <div className="freewrite-login-header">
          <h1>freewrite</h1>
          <p>
            Sign in with an authorized GitHub account to open the writing
            studio.
          </p>
        </div>

        {authError ? (
          <p className="freewrite-error" role="alert">
            {authError}
          </p>
        ) : null}

        <button
          type="button"
          onClick={onLogin}
          disabled={authLoading}
          className="freewrite-primary-btn"
        >
          {authLoading ? "Redirecting..." : "Continue with GitHub"}
        </button>
      </div>
    </div>
  );
}
