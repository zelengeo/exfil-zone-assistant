import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SITE_URL } from '@/lib/seo';
import { AuthHandler } from '../../../node_modules/next-auth/core/index.js';

vi.mock('@/lib/mongodb', () => ({}));
vi.mock('@/models/User', () => ({ User: {} }));
vi.mock('@/models/Account', () => ({ Account: {} }));

import { authOptions } from '@/app/api/auth/[...nextauth]/route';

// Keep NextAuth's real state, PKCE, issuer checks and token request. Only the two
// Discord endpoints and the account/database callbacks are replaced.
const exchanges: URLSearchParams[] = [];
const server = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/token') {
        let body = '';
        for await (const chunk of req) body += chunk;
        exchanges.push(new URLSearchParams(body));
        res.end(JSON.stringify({ access_token: 'fixture', token_type: 'Bearer' }));
    } else {
        res.end(JSON.stringify({ id: '123', username: 'operator', avatar: null, discriminator: '0',
            verified: true, email: 'test@example.com' }));
    }
});

beforeAll(async () => {
    vi.stubEnv('NEXTAUTH_URL', SITE_URL);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
});

afterAll(() => {
    server.close();
    vi.unstubAllEnvs();
});

beforeEach(() => { exchanges.length = 0; });

async function startSignIn() {
    const discord = authOptions.providers.find(provider => provider.id === 'discord');
    const address = server.address();
    if (discord?.type !== 'oauth' || !address || typeof address === 'string') throw new Error('Missing fixture');
    const origin = `http://127.0.0.1:${address.port}`;
    const signIn = vi.fn(async () => true);
    const options = {
        ...authOptions,
        secret: 'test-only-secret',
        providers: [{
            ...discord,
            token: `${origin}/token`,
            userinfo: `${origin}/me`,
            options: { ...discord.options, clientId: 'fixture', clientSecret: 'fixture' },
        }],
        callbacks: { redirect: authOptions.callbacks?.redirect, signIn },
        logger: { error: vi.fn() },
        events: {},
    };
    const csrf = await AuthHandler<{ csrfToken: string }>({ options, req: { action: 'csrf', method: 'GET' } });
    const cookies = Object.fromEntries((csrf.cookies ?? []).map(cookie => [cookie.name, cookie.value]));
    const start = await AuthHandler({
        options,
        req: { action: 'signin', method: 'POST', providerId: 'discord', body: csrf.body, cookies },
    });
    for (const cookie of start.cookies ?? []) cookies[cookie.name] = cookie.value;
    const url = new URL(start.redirect!);
    const query: Record<string, string> = {
        state: url.searchParams.get('state')!, code: 'fixture-code', iss: 'https://discord.com',
    };
    const finish = () => AuthHandler({
        options,
        req: { action: 'callback', method: 'GET', providerId: 'discord', cookies, query },
    });
    return { start, url, cookies, query, finish, signIn };
}

describe('Discord authorization code flow', () => {
    it('validates the Discord issuer and exchanges the code on the same origin with PKCE', async () => {
        const { start, url, finish, signIn } = await startSignIn();
        const result = await finish();
        expect(signIn).toHaveBeenCalledOnce();
        expect(result.redirect).toBe(SITE_URL);
        expect(url.origin).toBe('https://discord.com');
        expect(url.searchParams.get('scope')).toBe('identify email');
        expect(url.searchParams.get('redirect_uri')).toBe(`${SITE_URL}/api/auth/callback/discord`);
        expect(url.searchParams.get('code_challenge_method')).toBe('S256');
        expect(exchanges).toHaveLength(1);
        expect(exchanges[0].get('redirect_uri')).toBe(url.searchParams.get('redirect_uri'));
        const verifier = exchanges[0].get('code_verifier')!;
        expect(createHash('sha256').update(verifier).digest('base64url')).toBe(url.searchParams.get('code_challenge'));
        for (const name of ['__Secure-next-auth.state', '__Secure-next-auth.pkce.code_verifier']) {
            const cookie = start.cookies?.find(cookie => cookie.name === name);
            expect(cookie?.options).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax' });
            expect(cookie?.options?.domain).toBeUndefined();
        }
    });

    it.each(['missing issuer', 'wrong issuer', 'missing state cookie', 'wrong state', 'missing verifier'])(
        'rejects %s before contacting the token endpoint',
        async failure => {
            const { cookies, query, finish, signIn } = await startSignIn();
            if (failure === 'missing issuer') delete query.iss;
            if (failure === 'wrong issuer') query.iss = 'https://example.org';
            if (failure === 'missing state cookie') delete cookies['__Secure-next-auth.state'];
            if (failure === 'wrong state') query.state = 'different';
            if (failure === 'missing verifier') delete cookies['__Secure-next-auth.pkce.code_verifier'];
            expect((await finish()).redirect).toBe(`${SITE_URL}/api/auth/error?error=OAuthCallback`);
            expect(exchanges).toHaveLength(0);
            expect(signIn).not.toHaveBeenCalled();
        },
    );
});
