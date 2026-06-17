"use client";

import { useActionState, useState } from "react";

import { authenticate, type AuthState } from "./actions";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const initialState: AuthState = {};

export default function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [state, formAction, pending] = useActionState(
    authenticate,
    initialState,
  );

  const isSignin = mode === "signin";

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{isSignin ? "Welcome back" : "Create your account"}</CardTitle>
          <CardDescription>
            {isSignin
              ? "Sign in to open your board."
              : "Sign up to start building your board."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction}>
            {/* Reliable way to pass intent through the form submission. */}
            <input type="hidden" name="intent" value={mode} />
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={isSignin ? "current-password" : "new-password"}
                  required
                />
                {!isSignin ? (
                  <FieldDescription>At least 6 characters.</FieldDescription>
                ) : null}
              </Field>

              {state.error ? <FieldError>{state.error}</FieldError> : null}
              {state.message ? (
                <p className="text-sm text-muted-foreground">{state.message}</p>
              ) : null}

              <Button type="submit" disabled={pending}>
                {pending
                  ? "Please wait…"
                  : isSignin
                    ? "Sign in"
                    : "Create account"}
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
        <CardFooter className="justify-center">
          <p className="text-sm text-muted-foreground">
            {isSignin
              ? "Don't have an account? "
              : "Already have an account? "}
            <Button
              type="button"
              variant="link"
              size="sm"
              className="px-0"
              onClick={() => setMode(isSignin ? "signup" : "signin")}
            >
              {isSignin ? "Sign up" : "Sign in"}
            </Button>
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
