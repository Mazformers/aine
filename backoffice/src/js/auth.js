// Email-link sign-in. Only people already added in Supabase can sign in; nobody can sign up.

export function createAuth(client, { onSignOut }) {
  return {
    async session() {
      const { data } = await client.auth.getSession();
      return data?.session ?? null;
    },
    async sendLink(email, redirectTo) {
      const { error } = await client.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
      });
      if (error) throw new Error('That link could not be sent. Check the address, or ask to be added.');
    },
    async verifyCode(email, code) {
      const { error } = await client.auth.verifyOtp({ email: email.trim(), token: String(code).replace(/\s+/g, ''), type: 'email' });
      if (error) throw new Error('That code did not work. Check it, or send a new one.');
    },
    async signOut() {
      await onSignOut();
      await client.auth.signOut();
    },
    memberFor(email, members) {
      const want = String(email ?? '').toLowerCase();
      return members.find((m) => m.email.toLowerCase() === want) ?? null;
    },
  };
}
