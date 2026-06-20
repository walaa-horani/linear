"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string };

/**
 * Handles both sign-in and sign-up from a single form. The `intent` hidden
 * field decides which path to take. Errors are logged raw on the server and
 * only a clean, generic message is returned to the UI (Rules 1 & 2).
 */
export async function authenticate(
  _prevState: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const intent = String(formData.get("intent") ?? "signin");

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  const supabase = await createClient();

  try {
    if (intent === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: email.split("@")[0] } },
      });
      if (error) throw error;

      // If email confirmation is enabled, no session is returned yet.
      if (!data.session) {
        return {
          message:
            "Account created. Check your email to confirm, then sign in.",
        };
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
    }
  } catch (error) {
    console.error("[auth] Authentication failed:", error);
    return {
      error:
        intent === "signup"
          ? "Could not create account. Try a different email or a stronger password (min 6 characters)."
          : "Invalid email or password.",
    };
  }

  // Success: go to the user's active organization board.
  // redirect() must run outside the try/catch (it works by throwing).
  revalidatePath("/", "layout");
  redirect("/");
}
