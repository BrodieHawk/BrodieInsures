// Blog post manager. Changes are applied by a GitHub Action and go live with the next site deploy.
const blogAdmin = {
    list: document.querySelector('#blog-admin-list'),
    status: document.querySelector('#blog-admin-status'),
    editUrl: 'https://github.com/BrodieHawk/BrodieInsures/edit/main/',

    reset() {
        this.list.replaceChildren();
        this.status.textContent = '';
    },

    async load(token, isCurrent) {
        if (!this.list.childElementCount) this.list.textContent = 'Loading blog posts…';
        try {
            const result = await reviewsApi.request('/functions/v1/blog-admin', {
                method: 'POST', body: { action: 'list' }, token
            });
            if (!isCurrent()) return;
            this.render(result, token, isCurrent);
        } catch (error) {
            if (!isCurrent()) return;
            if (error.status === 401 || error.status === 403) throw error;
            const notice = document.createElement('p');
            notice.className = 'admin-notice';
            notice.textContent = error.status === 404 || error.status === 503
                ? 'Blog management setup is pending (see the setup steps for the blog-admin function).'
                : error.status === 502 ? 'The admin panel could not reach GitHub. Check the GITHUB_TOKEN secret.'
                    : 'Could not load blog posts. Use Refresh all to try again.';
            this.list.replaceChildren(notice);
        }
    },

    render({ posts, pending, lastFailed }, token, isCurrent) {
        const notes = [];
        if (pending) notes.push(`${pending} change${pending === 1 ? ' is' : 's are'} being applied. Refresh in a minute or two.`);
        if (lastFailed) notes.push('The last blog change failed to apply. Check Actions on GitHub.');
        this.status.textContent = notes.join(' ');
        if (!posts.length) {
            this.list.textContent = 'No blog posts yet.';
            return;
        }
        posts.forEach(post => { post.card_summary = post.card_summary ?? ''; });
        const sorted = [...posts].sort((a, b) => (a.unpublished - b.unpublished) || b.date.localeCompare(a.date));
        this.list.replaceChildren(...sorted.map(post => this.card(post, token, isCurrent)));
    },

    card(post, token, isCurrent) {
        const card = document.createElement('article');
        card.className = 'panel coverage-article admin-record admin-blog-post';
        const titleRow = document.createElement('div');
        titleRow.className = 'admin-card-title';
        const heading = document.createElement('h3');
        heading.textContent = post.title;
        titleRow.append(heading);
        if (post.unpublished) {
            const badge = document.createElement('span');
            badge.className = 'admin-stage';
            badge.dataset.stage = 'closed';
            badge.textContent = 'Unpublished';
            titleRow.append(badge);
        }
        const meta = document.createElement('p');
        const [year, month, day] = post.date.split('-').map(Number);
        meta.textContent = `${post.category} · ${new Date(year, month - 1, day).toLocaleDateString(undefined,
            { month: 'long', day: 'numeric', year: 'numeric' })}`;
        const summary = document.createElement('p');
        summary.className = 'review-text';
        summary.textContent = post.card_summary;

        const actions = document.createElement('div');
        actions.className = 'review-admin-actions';
        const link = (label, href) => {
            const anchor = document.createElement('a');
            anchor.className = 'btn secondary';
            anchor.href = href;
            anchor.target = '_blank';
            anchor.rel = 'noopener';
            anchor.textContent = label;
            return anchor;
        };
        const button = (label, className, handler) => {
            const element = document.createElement('button');
            element.type = 'button';
            element.className = className;
            element.textContent = label;
            element.addEventListener('click', handler);
            return element;
        };

        const editor = document.createElement('form');
        editor.className = 'admin-blog-editor';
        editor.hidden = true;
        const titleLabel = document.createElement('label');
        titleLabel.textContent = 'Headline';
        const titleInput = document.createElement('input');
        titleInput.maxLength = 140;
        titleInput.minLength = 10;
        titleInput.required = true;
        titleInput.value = post.title;
        titleLabel.append(titleInput);
        const summaryLabel = document.createElement('label');
        summaryLabel.textContent = 'Summary shown on the blog page';
        const summaryInput = document.createElement('textarea');
        summaryInput.rows = 3;
        summaryInput.maxLength = 300;
        summaryInput.minLength = 20;
        summaryInput.required = Boolean(post.card_summary);
        summaryInput.value = post.card_summary;
        summaryLabel.append(summaryInput);
        const save = document.createElement('button');
        save.type = 'submit';
        save.className = 'btn';
        save.textContent = 'Save wording';
        editor.append(titleLabel, summaryLabel, save);
        editor.addEventListener('submit', event => {
            event.preventDefault();
            const changes = {};
            if (titleInput.value.trim() !== post.title) changes.title = titleInput.value.trim();
            if (summaryInput.value.trim() && summaryInput.value.trim() !== post.card_summary) changes.summary = summaryInput.value.trim();
            if (!Object.keys(changes).length) {
                editor.hidden = true;
                return;
            }
            void this.send({ action: 'edit', slug: post.slug, ...changes }, card, token, isCurrent);
        });

        if (post.unpublished) {
            actions.append(button('Publish again', 'btn', () => {
                if (window.confirm(`Put “${post.title}” back on the blog?`)) {
                    void this.send({ action: 'restore', slug: post.slug }, card, token, isCurrent);
                }
            }));
        } else {
            actions.append(
                link('View', `${post.slug}.html`),
                button('Edit headline & summary', 'btn secondary', () => {
                    editor.hidden = !editor.hidden;
                    if (!editor.hidden) titleInput.focus();
                }),
                link('Edit full article on GitHub', this.editUrl + post.slug + '.html'),
                button('Unpublish', 'btn secondary admin-delete', () => {
                    if (window.confirm(`Take “${post.title}” off the website? You can publish it again later.`)) {
                        void this.send({ action: 'unpublish', slug: post.slug }, card, token, isCurrent);
                    }
                })
            );
        }
        card.append(titleRow, meta, summary, actions, editor);
        return card;
    },

    async send(body, card, token, isCurrent) {
        card.querySelectorAll('button, input, textarea').forEach(element => { element.disabled = true; });
        this.status.textContent = 'Sending your change…';
        try {
            await reviewsApi.request('/functions/v1/blog-admin', { method: 'POST', body, token });
            if (!isCurrent()) return;
            this.status.textContent = {
                edit: 'Wording change queued.', unpublish: 'Unpublish queued.', restore: 'Republish queued.'
            }[body.action] + ' It will be live on the site in about 2–3 minutes.';
            const note = document.createElement('p');
            note.className = 'admin-notice';
            note.textContent = 'Change in progress. Refresh all in a couple of minutes to see it here.';
            card.append(note);
        } catch (error) {
            if (!isCurrent()) return;
            card.querySelectorAll('button, input, textarea').forEach(element => { element.disabled = false; });
            if (error.status === 401 || error.status === 403) {
                showError(error);
                return;
            }
            this.status.textContent = error.status === 400
                ? 'Headlines need 10–140 characters and summaries 20–300.'
                : 'Could not send this change. Try again in a moment.';
        }
    }
};
