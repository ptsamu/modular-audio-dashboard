import "server-only";

import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { and, eq, isNull } from "drizzle-orm";
import NextAuth, { type NextAuthConfig } from "next-auth";
import GitHub from "next-auth/providers/github";
import { z } from "zod";
import { getDatabase } from "@/server/db";
import { accounts, sessions, users, verificationTokens } from "@/server/db/schema";

const githubProfileSchema = z.object({
  id: z.number(),
  login: z.string(),
  name: z.string().nullish(),
  avatar_url: z.string().url(),
  email: z.string().nullish(),
});

const githubEmailsSchema = z.array(
  z.object({ email: z.email(), verified: z.boolean(), primary: z.boolean() }),
);

function ownerGitHubId() {
  const id = process.env.DASHBOARD_OWNER_GITHUB_ID?.trim();
  return id && /^[1-9]\d{0,19}$/.test(id) ? id : null;
}

export function isAuthConfigured() {
  return Boolean(process.env.DATABASE_URL && process.env.AUTH_SECRET
    && process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET && ownerGitHubId());
}

export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const ownerId = ownerGitHubId();
  const database = getDatabase();
  const adapter = DrizzleAdapter(database, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  });
  const providers: NextAuthConfig["providers"] = [
      GitHub({
        clientId: process.env.AUTH_GITHUB_ID,
        clientSecret: process.env.AUTH_GITHUB_SECRET,
        checks: ["pkce", "state"],
        // This provider reads only verified addresses from GitHub before linking accounts.
        allowDangerousEmailAccountLinking: true,
        userinfo: {
          url: "https://api.github.com/user",
          async request({ tokens }: { tokens: { access_token?: string } }) {
            if (!tokens.access_token) throw new Error("GitHub did not return an access token.");

            const request = {
              headers: {
                Authorization: `Bearer ${tokens.access_token}`,
                "User-Agent": "Modular Dashboard",
                Accept: "application/vnd.github+json",
              },
              cache: "no-store" as const,
            };
            const [profileResponse, emailResponse] = await Promise.all([
              fetch("https://api.github.com/user", request),
              fetch("https://api.github.com/user/emails?per_page=100", request),
            ]);
            if (!profileResponse.ok || !emailResponse.ok) {
              throw new Error("GitHub could not verify this account's email address.");
            }

            const profile = githubProfileSchema.parse(await profileResponse.json());
            const addresses = githubEmailsSchema.parse(await emailResponse.json());
            const verifiedAddress = addresses.find((entry) => entry.verified && entry.primary)
              ?? addresses.find((entry) => entry.verified && entry.email === profile.email)
              ?? addresses.find((entry) => entry.verified);
            if (!verifiedAddress) throw new Error("A verified GitHub email is required.");

            return { ...profile, email: verifiedAddress.email.toLowerCase() };
          },
        },
      }),
  ];

  return {
    adapter: {
      ...adapter,
      async getSessionAndUser(token) {
        if (!ownerId) return null;
        const result = await adapter.getSessionAndUser?.(token);
        if (!result) return null;

        const [ownerAccount] = await database
          .select({ userId: accounts.userId })
          .from(accounts)
          .where(and(
            eq(accounts.userId, result.user.id),
            eq(accounts.provider, "github"),
            eq(accounts.providerAccountId, ownerId),
          ))
          .limit(1);
        return ownerAccount ? result : null;
      },
    },
    providers,
    pages: { signIn: "/sign-in", error: "/sign-in" },
    session: { strategy: "database" },
    trustHost: true,
    callbacks: {
      signIn({ account }) {
        return Boolean(ownerId && account?.provider === "github" && account.providerAccountId === ownerId);
      },
      session({ session, user }) {
        session.user.id = user.id;
        return session;
      },
    },
    events: {
      async signIn({ user, account, profile }) {
        if (account?.provider !== "github" || !user.id || !user.email || profile?.email !== user.email) {
          return;
        }

        await getDatabase()
          .update(users)
          .set({ emailVerified: new Date() })
          .where(and(eq(users.id, user.id), eq(users.email, user.email), isNull(users.emailVerified)));
      },
    },
  };
});
