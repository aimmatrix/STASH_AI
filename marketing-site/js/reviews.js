/*
 * Live App Store reviews for stashai.co.uk (index + /audit).
 *
 * The HTML ships with the real UK App Store reviews baked in, so the page is
 * complete with no JavaScript, offline, or when Apple is unreachable. This script
 * only ever REFRESHES that content, and any failure leaves the baked copy alone.
 *
 * Containers opt in with [data-reviews] (+ data-max="N" for how many cards):
 *   [data-rv="avg"]   average rating text, e.g. "5.0"
 *   [data-rv="count"] "7 ratings"
 *   [data-rv="list"]  the <ul>; its FIRST child is the card template
 *   cards use [data-f="stars|title|text|author|date|link"]
 *
 * Reviews are shown as published, including their real star rating (we never
 * filter by stars). The owner's own review is left out: presenting it as a
 * customer review would be a fake review. Everything from Apple goes in via
 * textContent, never innerHTML.
 */
(function () {
  'use strict';

  var APP_ID = '6760971684';
  var EXCLUDED_AUTHORS = ['Ammad04'];
  var FEED_URL = 'https://itunes.apple.com/gb/rss/customerreviews/id=' + APP_ID + '/sortBy=mostRecent/json';
  var LOOKUP_URL = 'https://itunes.apple.com/lookup?id=' + APP_ID + '&country=gb';
  var REVIEWS_URL = 'https://apps.apple.com/gb/app/id' + APP_ID + '?see-all=reviews';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var roots = document.querySelectorAll('[data-reviews]');
  if (!roots.length || typeof fetch !== 'function') return;

  var excluded = EXCLUDED_AUTHORS.map(function (a) { return String(a).trim().toLowerCase(); });

  function getJson(url) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
    return fetch(url, ctl ? { signal: ctl.signal } : undefined)
      .then(function (res) { if (timer) clearTimeout(timer); if (!res.ok) throw new Error('http ' + res.status); return res.json(); }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  function label(node) { return node && typeof node.label === 'string' ? node.label : ''; }

  /* feed.entry is an array, or a single object when there is one review. */
  function parseReviews(feed) {
    var entries = feed && feed.feed && feed.feed.entry;
    if (!entries) return [];
    if (!Array.isArray(entries)) entries = [entries];
    var out = [];
    entries.forEach(function (e) {
      if (!e || !e['im:rating']) return;                      // the feed's first entry can be app metadata
      var rating = parseInt(label(e['im:rating']), 10);
      var text = label(e.content), title = label(e.title);
      var author = label(e.author && e.author.name);
      var updated = label(e.updated);
      if (!(rating >= 1 && rating <= 5) || !text || !author) return;
      if (excluded.indexOf(author.trim().toLowerCase()) !== -1) return;
      var time = Date.parse(updated);
      out.push({ rating: rating, title: title, text: text, author: author, updated: updated, time: isNaN(time) ? 0 : time });
    });
    out.sort(function (a, b) { return b.time - a.time; });
    return out;
  }

  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    if (!m) return '';
    return parseInt(m[3], 10) + ' ' + MONTHS[parseInt(m[2], 10) - 1] + ' ' + m[1];
  }

  function setStars(holder, rating) {
    holder.textContent = '';
    holder.setAttribute('aria-label', rating + ' out of 5 stars');
    var on = document.createElement('span'); on.className = 'on'; on.textContent = new Array(rating + 1).join('★');
    holder.appendChild(on);
    if (rating < 5) { var off = document.createElement('span'); off.className = 'off'; off.textContent = new Array(6 - rating).join('★'); holder.appendChild(off); }
  }
  function put(card, field, value) { var n = card.querySelector('[data-f="' + field + '"]'); if (n) n.textContent = value; return n; }

  function renderCards(root, reviews) {
    var list = root.querySelector('[data-rv="list"]');
    var template = list && list.firstElementChild;
    if (!list || !template || !reviews.length) return;
    var max = parseInt(root.getAttribute('data-max'), 10) || 3;
    var proto = template.cloneNode(true);
    var frag = document.createDocumentFragment();
    reviews.slice(0, max).forEach(function (r) {
      var card = proto.cloneNode(true);
      var stars = card.querySelector('[data-f="stars"]'); if (stars) setStars(stars, r.rating);
      put(card, 'title', r.title || '');
      var titleEl = card.querySelector('[data-f="title"]'); if (titleEl) titleEl.hidden = !r.title;
      put(card, 'text', r.text);
      put(card, 'author', r.author);
      put(card, 'date', fmtDate(r.updated));
      var link = card.querySelector('[data-f="link"]');
      if (link) { link.setAttribute('href', REVIEWS_URL); link.setAttribute('aria-label', 'Read on the App Store, review by ' + r.author); }
      frag.appendChild(card);
    });
    list.textContent = '';
    list.appendChild(frag);
  }

  function renderLine(root, info) {
    var avg = Number(info.averageUserRating), count = Number(info.userRatingCount);
    if (!(avg > 0) || !(count > 0)) return;
    var a = root.querySelector('[data-rv="avg"]'), c = root.querySelector('[data-rv="count"]');
    if (a) a.textContent = avg.toFixed(1);
    if (c) c.textContent = count + (count === 1 ? ' rating' : ' ratings');
  }

  getJson(LOOKUP_URL).then(function (data) {
    var info = data && data.results && data.results[0];
    if (info) Array.prototype.forEach.call(roots, function (root) { renderLine(root, info); });
  }).catch(function () { /* keep the baked line */ });

  getJson(FEED_URL).then(function (feed) {
    var reviews = parseReviews(feed);
    if (reviews.length) Array.prototype.forEach.call(roots, function (root) { renderCards(root, reviews); });
  }).catch(function () { /* keep the baked cards */ });
})();
