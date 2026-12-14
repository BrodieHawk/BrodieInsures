// Lists blog posts and queues edits for the blog-admin GitHub Action.
// Secrets (Edge Functions → Secrets): GITHUB_TOKEN, a fine-grained token for BrodieHawk/BrodieInsures
// with Contents: Read and write. Optional: GITHUB_REPO (defaults to BrodieHawk/BrodieInsures).
const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
};
const slugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function reply(body: unknown, status = 200) {
    return Response.json(body, { status, headers: cors });
}

function cleanText(value: unknown, min: number, max: number) {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value !== 'string') return null;
    const text = value.replace(/\s+/g, ' ').trim();
    return text.length >= min && text.length <= max ? text : null;
}

Deno.serve(async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);
    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return reply({ error: 'sign_in_required' }, 401);

    try {
        const permission = await fetch(Deno.env.get('SUPABASE_URL') + '/rest/v1/rpc/is_review_admin', {
            headers: { Authorization: authorization, apikey: request.headers.get('apikey') ?? '' },
        });
        if (permission.status === 401) return reply({ error: 'sign_in_required' }, 401);
        if (!permission.ok || await permission.json() !== true) return reply({ error: 'admin_required' }, 403);

        const githubToken = Deno.env.get('GITHUB_TOKEN');
        if (!githubToken) return reply({ error: 'blog_setup_required' }, 503);
        const repo = Deno.env.get('GITHUB_REPO') || 'BrodieHawk/BrodieInsures';
        const github = (path: string, init: RequestInit = {}) => fetch(`https://api.github.com/repos/${repo}${path}`, {
            ...init,
            headers: {
                Authorization: `Bearer ${githubToken}`,
                Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28',
                'User-Agent': 'brodieinsures-admin',
                ...(init.headers ?? {}),
            },
        });

        const body = await request.json().catch(() => null);
        const action = body?.action;

        if (action === 'list') {
            const file = await github('/contents/tools/posts.json', { headers: { Accept: 'application/vnd.github.raw+json' } });
            if (file.status === 401 || file.status === 403 || file.status === 404) return reply({ error: 'github_access' }, 502);
            if (!file.ok) throw new Error('GitHub read failed');
            const posts = await file.json();
            if (!Array.isArray(posts)) throw new Error('posts.json is not a list');
            const runs = await github('/actions/workflows/blog-admin.yml/runs?per_page=5');
            const recent = runs.ok ? (await runs.json()).workflow_runs ?? [] : [];
            return reply({
                posts: posts.map(post => ({
                    slug: post.slug, title: post.title, category: post.category, date: post.date,
                    image: post.image, card_summary: post.card_summary ?? '', unpublished: post.unpublished === true,
                })),
                pending: recent.filter((run: { status: string }) => run.status !== 'completed').length,
                lastFailed: recent[0]?.conclusion === 'failure',
            });
        }

        if (!['edit', 'unpublish', 'restore'].includes(action)) return reply({ error: 'invalid_action' }, 400);
        if (typeof body?.slug !== 'string' || !slugPattern.test(body.slug)) return reply({ error: 'invalid_slug' }, 400);
        const payload: Record<string, string> = { action, slug: body.slug };
        if (action === 'edit') {
            const title = cleanText(body.title, 10, 140);
            const summary = cleanText(body.summary, 20, 300);
            if (title === null || summary === null || (title === undefined && summary === undefined)) {
                return reply({ error: 'invalid_text' }, 400);
            }
            if (title) payload.title = title;
            if (summary) payload.summary = summary;
        }
        const dispatch = await github('/dispatches', {
            method: 'POST',
            body: JSON.stringify({ event_type: 'blog-admin', client_payload: payload }),
        });
        if (dispatch.status === 401 || dispatch.status === 403 || dispatch.status === 404) return reply({ error: 'github_access' }, 502);
        if (!dispatch.ok) throw new Error('GitHub dispatch failed');
        return reply({ queued: true });
    } catch (error) {
        console.error(error);
        return reply({ error: 'blog_admin_failed' }, 500);
    }
});
