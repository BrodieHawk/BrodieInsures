async function loadApprovedReviews() {
    const list = document.querySelector('#approved-reviews');
    try {
        let reviews;
        let includeStatic = false;
        try {
            reviews = await reviewsApi.request('/rest/v1/rpc/get_published_testimonials');
        } catch (error) {
            if (error.status !== 404) throw error;
            includeStatic = true;
            reviews = await reviewsApi.request('/rest/v1/rpc/get_approved_reviews');
        }
        const cards = document.createDocumentFragment();
        for (const review of reviews) {
            const card = document.createElement('article');
            card.className = 'panel coverage-article';
            const name = document.createElement('h3');
            name.textContent = review.city ? `${review.display_name} · ${review.city}` : review.display_name;
            const rating = document.createElement('p');
            rating.className = 'eyebrow';
            rating.textContent = `${review.rating} out of 5 stars`;
            const quote = document.createElement('blockquote');
            const text = document.createElement('p');
            text.className = 'review-text';
            text.textContent = review.review;
            quote.append(text);
            card.append(name, rating, quote);
            cards.append(card);
        }
        // Keep the reviews already on the page if the database returns none.
        if (!reviews.length) return;
        if (includeStatic) list.prepend(cards);
        else list.replaceChildren(cards);
    } catch (error) {
        // The reviews written into the page stay visible if the database can't be reached.
        console.warn('Reviews database unavailable; showing saved reviews.', error);
    } finally {
        list.hidden = false;
    }
}

if (reviewsApi.configured) loadApprovedReviews();
else document.querySelector('#approved-reviews').hidden = false;
