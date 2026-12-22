import NextAuth, { type NextAuthConfig } from "next-auth";
import { signInJourney } from "./insights/sign-in";
import { validId } from "./insights/events";
import { record } from "./insights/store";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Resend from "next-auth/providers/resend";
import { logFailure } from "@/lib/log-failure";
import { prisma } from "./prisma";
import { sendSignInEmail, sendOnboardingEmail } from "./resend";

const config = {
  adapter: {
    ...PrismaAdapter(prisma),
    // Override createUser to allow partial user creation (email only)
    createUser: async (user: { email: string; emailVerified: Date | null }) => {
      return await prisma.user.create({
        data: {
          email: user.email.toLowerCase(),
          emailVerified: user.emailVerified,
          name: null, // Explicitly set to null - will be collected during onboarding
          // name and username are optional now, will be collected during onboarding
          onboardingStep: "NAME", // Start at NAME step for new users
          onboardingCompleted: false,
        },
      });
    },
  },
  providers: [
    Resend({
      apiKey: process.env.RESEND_API_KEY,
      from: process.env.EMAIL_FROM || "noreply@localhost",
      // Custom email sender - will be called for both new and existing users
      sendVerificationRequest: async ({ identifier: email, url }) => {
        const journey = await signInJourney(url);
        try {
          // Check if user exists to determine which email template to use
          const user = await prisma.user.findUnique({
            where: { email: email.toLowerCase() },
            select: { id: true, onboardingCompleted: true },
          });

          if (user && user.onboardingCompleted) {
            // Existing user - send sign-in email
            await sendSignInEmail(email, journey.url);
          } else {
            // New user or incomplete onboarding - send onboarding email
            await sendOnboardingEmail(email, journey.url);
          }
          await journey.sent?.(true);
        } catch (error) {
          await journey.sent?.(false);
          logFailure("Failed to send authentication email:", error);
          throw new Error("Failed to send authentication email");
        }
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },
  // Provider failures can include addresses and callback URLs.
  logger: {
    error(error) {
      logFailure("Authentication failed:", error);
    },
  },
  pages: {
    signIn: "/login",
    verifyRequest: "/auth/check-email",
    error: "/auth/error",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.username = user.username;
        token.firstName = user.firstName;
        token.lastName = user.lastName;
        token.onboardingCompleted = user.onboardingCompleted;
        token.onboardingStep = user.onboardingStep;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.username = token.username;
        session.user.firstName = token.firstName;
        session.user.lastName = token.lastName;
        session.user.onboardingCompleted = token.onboardingCompleted;
        session.user.onboardingStep = token.onboardingStep;
      }
      return session;
    },
    // Simple redirect — post-login routing is handled by /auth/post-login page
    async redirect({ url, baseUrl }) {
      // Allow same-origin URLs through
      if (url.startsWith(baseUrl)) {
        return url;
      }
      // Allow relative URLs
      if (url.startsWith("/")) {
        return `${baseUrl}${url}`;
      }
      // Default to post-login routing
      return `${baseUrl}/auth/post-login`;
    },
  },
} satisfies NextAuthConfig;

export const { handlers, signIn, signOut, auth } = NextAuth((request) => ({
  ...config,
  events: {
    async signIn({ user, isNewUser }) {
      if (!user.id) return;
      const flow = request?.nextUrl.searchParams.get("journey");
      await record({
        kind: isNewUser ? "signed_up" : "signed_in",
        userId: user.id,
        flowId: validId(flow) ? flow : null,
      });
    },
  },
}));
