import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";

import { useAuth } from "@/hooks/use-auth";
import { Brand } from "@/components/Brand";
import { ArrowRight, Github, Loader2, Mail, UserX } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

interface AuthProps {
  redirectAfterAuth?: string;
}

function resolveRedirectAfterAuth(
  returnTo: string | null,
  fallback = "/dashboard",
) {
  if (returnTo?.startsWith("/") && !returnTo.startsWith("//")) {
    return returnTo;
  }
  return fallback;
}

function Auth({ redirectAfterAuth }: AuthProps = {}) {
  const { isLoading: authLoading, isAuthenticated, signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = resolveRedirectAfterAuth(
    searchParams.get("returnTo"),
    redirectAfterAuth,
  );
  const [step, setStep] = useState<"signIn" | { email: string }>("signIn");
  const [otp, setOtp] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate(redirect);
    }
  }, [authLoading, isAuthenticated, navigate, redirect]);
  const handleEmailSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      const formData = new FormData(event.currentTarget);
      await signIn("email-otp", formData);
      setStep({ email: formData.get("email") as string });
      setIsLoading(false);
    } catch (error) {
      console.error("Email sign-in error:", error);
      setError(
        error instanceof Error
          ? error.message
          : "Failed to send verification code. Please try again.",
      );
      setIsLoading(false);
    }
  };

  const handleOtpSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      const formData = new FormData(event.currentTarget);
      await signIn("email-otp", formData);

      console.log("signed in");

      navigate(redirect);
    } catch (error) {
      console.error("OTP verification error:", error);

      setError("The verification code you entered is incorrect.");
      setIsLoading(false);

      setOtp("");
    }
  };

  const handleGuestLogin = async () => {
    setIsLoading(true);
    setError(null);
    try {
      console.log("Attempting anonymous sign in...");
      await signIn("anonymous");
      console.log("Anonymous sign in successful");
      navigate(redirect);
    } catch (error) {
      console.error("Guest login error:", error);
      console.error("Error details:", JSON.stringify(error, null, 2));
      setError(`Failed to sign in as guest: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setIsLoading(false);
    }
  };

  const handleGitHubLogin = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await signIn("github", { redirectTo: redirect });
      // The browser navigates to GitHub and this page unmounts. If control
      // comes back here, the provider isn't configured yet.
      setIsLoading(false);
      setError(
        "GitHub sign-in didn't start. Add your AUTH_GITHUB_ID and AUTH_GITHUB_SECRET keys to connect.",
      );
    } catch (error) {
      console.error("GitHub sign-in error:", error);
      setError(
        error instanceof Error && error.message
          ? error.message
          : "GitHub sign-in failed. Check that your OAuth app keys are configured.",
      );
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Top bar */}
      <header className="border-b-2 border-foreground/10">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-8">
          <Brand />
        </div>
      </header>

      <div className="flex items-center justify-center px-4 py-14">
        <div className="w-full max-w-[400px]">
          <div className="border-2 border-foreground bg-card shadow-hard-lg">
            {step === "signIn" ? (
              <>
                <div className="border-b-2 border-foreground/10 bg-muted/60 px-6 py-5">
                  <h1 className="text-xl font-bold tracking-tight">
                    Get started
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Sign in with your email, or continue as a guest.
                  </p>
                </div>
                <form onSubmit={handleEmailSubmit} className="px-6 py-6">
                  <label
                    htmlFor="auth-email"
                    className="mb-2 block font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                  >
                    Email address
                  </label>
                  <div className="flex items-stretch gap-2">
                    <div className="relative flex-1">
                      <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="auth-email"
                        name="email"
                        placeholder="name@example.com"
                        type="email"
                        className="h-11 border-2 border-foreground/20 bg-background pl-9 font-mono text-sm shadow-none focus-visible:border-primary focus-visible:ring-0"
                        disabled={isLoading}
                        required
                      />
                    </div>
                    <Button
                      type="submit"
                      variant="outline"
                      size="icon"
                      className="h-11 w-11 shrink-0 border-2 border-foreground/20 bg-background shadow-hard-sm hover:border-foreground hover:bg-accent"
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ArrowRight className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  {error && (
                    <p className="mt-3 border-2 border-chart-4/60 bg-chart-4/10 px-3 py-2 text-sm text-chart-4">
                      {error}
                    </p>
                  )}

                  <div className="my-6 flex items-center gap-3">
                    <span className="h-px flex-1 bg-foreground/15" />
                    <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      or
                    </span>
                    <span className="h-px flex-1 bg-foreground/15" />
                  </div>

                  <Button
                    type="button"
                    className="h-11 w-full border-2 border-foreground bg-background font-semibold shadow-hard-sm transition-colors hover:bg-accent"
                    onClick={handleGitHubLogin}
                    disabled={isLoading}
                  >
                    <Github className="mr-2 h-4 w-4" />
                    Continue with GitHub
                  </Button>
                  <p className="mt-2 text-center text-xs text-muted-foreground">
                    Connect GitHub to sync real commits and pull requests.
                  </p>

                  <div className="my-6 flex items-center gap-3">
                    <span className="h-px flex-1 bg-foreground/15" />
                    <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      or
                    </span>
                    <span className="h-px flex-1 bg-foreground/15" />
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 w-full border-2 border-foreground/20 bg-background shadow-hard-sm hover:border-foreground hover:bg-accent"
                    onClick={handleGuestLogin}
                    disabled={isLoading}
                  >
                    <UserX className="mr-2 h-4 w-4" />
                    Continue as guest
                  </Button>
                  <p className="mt-4 text-center text-xs text-muted-foreground">
                    Guests can browse, but connecting GitHub unlocks live data.
                  </p>
                </form>
              </>
            ) : (
              <>
                <div className="border-b-2 border-foreground/10 bg-muted/60 px-6 py-5">
                  <h1 className="text-xl font-bold tracking-tight">
                    Check your email
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    We've sent a 6-digit code to{" "}
                    <span className="font-mono text-foreground">
                      {step.email}
                    </span>
                  </p>
                </div>
                <form onSubmit={handleOtpSubmit} className="px-6 py-6">
                  <input type="hidden" name="email" value={step.email} />
                  <input type="hidden" name="code" value={otp} />

                  <div className="flex justify-center">
                    <InputOTP
                      value={otp}
                      onChange={setOtp}
                      maxLength={6}
                      disabled={isLoading}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && otp.length === 6 && !isLoading) {
                          const form = (e.target as HTMLElement).closest("form");
                          if (form) {
                            form.requestSubmit();
                          }
                        }
                      }}
                    >
                      <InputOTPGroup>
                        {Array.from({ length: 6 }).map((_, index) => (
                          <InputOTPSlot
                            key={index}
                            index={index}
                            className="size-11 border-2 border-foreground/20 bg-background font-mono text-base shadow-none data-[state=active]:border-primary data-[state=active]:ring-0"
                          />
                        ))}
                      </InputOTPGroup>
                    </InputOTP>
                  </div>
                  {error && (
                    <p className="mt-3 border-2 border-chart-4/60 bg-chart-4/10 px-3 py-2 text-center text-sm text-chart-4">
                      {error}
                    </p>
                  )}
                  <div className="mt-6">
                    <Button
                      type="submit"
                      className="h-11 w-full border-2 border-foreground bg-primary font-bold text-primary-foreground shadow-hard-sm hover:bg-primary hover:brightness-105"
                      disabled={isLoading || otp.length !== 6}
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Verifying…
                        </>
                      ) : (
                        <>
                          Verify code
                          <ArrowRight className="ml-2 h-4 w-4" />
                        </>
                      )}
                    </Button>
                  </div>
                  <p className="mt-4 text-center text-sm text-muted-foreground">
                    Didn't receive a code?{" "}
                    <Button
                      variant="link"
                      className="h-auto p-0 text-primary"
                      onClick={() => setStep("signIn")}
                    >
                      Try again
                    </Button>
                  </p>
                </form>
              </>
            )}
          </div>

          <p className="mt-5 text-center font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Secured by{" "}
            <a
              href="https://freebuff.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-foreground underline decoration-primary underline-offset-2"
            >
              freebuff.com
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function AuthPage(props: AuthProps) {
  return (
    <Suspense>
      <Auth {...props} />
    </Suspense>
  );
}
