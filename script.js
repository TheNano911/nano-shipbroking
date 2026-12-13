(() => {
  const navToggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('primary-nav');
  if (navToggle && nav) {
    const close = () => {
      nav.classList.remove('open');
      navToggle.setAttribute('aria-expanded', 'false');
      navToggle.setAttribute('aria-label', 'Open navigation');
      document.body.classList.remove('menu-open');
    };
    navToggle.addEventListener('click', () => {
      const open = !nav.classList.contains('open');
      nav.classList.toggle('open', open);
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
      document.body.classList.toggle('menu-open', open);
    });
    nav.addEventListener('click', (e) => {
      if (e.target.closest('a')) close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 850) close();
    });
    navToggle.dataset.ready = 'true';
  }
  document.querySelectorAll('[data-year]').forEach((el) => {
    el.textContent = String(new Date().getFullYear());
  });

  const one = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];

  function excerpt(text) {
    const plain = text.replace(/\s+/g, ' ').trim();
    const sentence = plain.match(/^.*?[.!?](?=\s|$)/u)?.[0] || plain;
    return sentence.length > 185 ? sentence.slice(0, 182).replace(/\s+\S*$/, '') + '…' : sentence;
  }

  // The existing RSS publication timestamps break ties between same-day articles.
  async function loadDesk(card) {
    const feed = new URL(one('link[rel="alternate"][type="application/rss+xml"]').href);
    const response = await fetch(feed.pathname, { mode: 'same-origin', redirect: 'error' });
    if (!response.ok) return;
    const xml = new DOMParser().parseFromString(await response.text(), 'application/xml');
    if (one('parsererror', xml)) return;
    let latest;
    for (const item of all('channel > item', xml)) {
      const value = (key) => one(key, item)?.textContent.trim() || '';
      const date = Date.parse(value('pubDate'));
      const title = value('title'),
        summary = excerpt(value('description'));
      if (!title || !summary || !Number.isFinite(date) || date > Date.now() || date <= latest?.date)
        continue;
      let link;
      try {
        link = new URL(value('link'), feed);
      } catch {
        continue;
      }
      if (
        link.origin !== feed.origin ||
        !link.pathname.startsWith('/insights/') ||
        (link.pathname === '/insights/' && !link.hash)
      )
        continue;
      latest = { date, title, summary, path: link.pathname + link.hash };
    }
    if (!latest) return;
    const when = new Date(latest.date);
    const time = one('time', card);
    time.dateTime = when.toISOString().slice(0, 10);
    time.textContent = when.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    one('h2 a', card).textContent = latest.title;
    one('p', card).textContent = latest.summary;
    for (const a of all('a', card)) a.href = latest.path;
    card.hidden = false;
  }

  async function copy(field, status, success) {
    const value = field.value ?? field.textContent;
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = success;
    } catch {
      field.focus();
      if (field.select) field.select();
      else {
        const range = document.createRange();
        range.selectNodeContents(field);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }
      status.textContent = 'Text selected. Use your device’s Copy command.';
    }
  }

  function initInsights(news) {
    const topics = one('.topics', news);
    const records = all('.results article[id]', news).map((article) => {
      const full = one('.full', article);
      const paragraphs = all('p', full).map((p) => p.textContent.trim());
      const count = paragraphs.join(' ').split(/\s+/u).filter(Boolean).length;
      const duration = document.createElement('span');
      duration.textContent = Math.max(1, Math.ceil(count / 200)) + ' min read';
      one('.meta', article).append(duration);
      const intro = one('.excerpt', article);
      intro.textContent = excerpt(paragraphs[0]);
      intro.hidden = false;
      const read = one('.read', article);
      read.hidden = false;
      read.setAttribute('aria-label', 'Read full article — ' + one('h2', article).textContent);
      const labels = one('.category', article)
        .textContent.split('·')
        .map((t) => t.trim());
      return { article, labels, full };
    });
    function display(label, open) {
      for (const b of all('button', topics))
        b.setAttribute('aria-pressed', String(label === b.textContent));
      let count = 0;
      for (const { article, labels, full } of records) {
        article.hidden = label !== 'All' && !labels.includes(label);
        if (!article.hidden) count++;
        full.hidden = article !== open;
        article.classList.toggle('open', article === open);
      }
      one('#filter-count', news).textContent =
        count + (count === 1 ? ' article' : ' articles') + ' shown';
    }
    for (const label of ['All', 'Dry Bulk', 'Chartering', 'Voyage Economics']) {
      if (label !== 'All' && !records.some((r) => r.labels.includes(label))) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', () => {
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
        display(label);
      });
      topics.insertBefore(button, one('a', topics));
    }
    // Keep incoming feed links, browser history and the existing fragment IDs working.
    function route() {
      const id = location.hash.slice(1);
      const open = records.find((r) => r.article.id === id)?.article;
      display('All', open);
      const target = open || (id === 'publications' ? news : id === 'follow' ? one('#follow') : null);
      if (target) {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    }
    window.addEventListener('hashchange', route);
    route();
    const rssButton = one('.follow button', news);
    rssButton.hidden = false;
    rssButton.addEventListener('click', () =>
      copy(one('.follow input', news), one('.follow .status', news), 'RSS link copied.'),
    );
  }

  function initEnquiry(form) {
    const type = one('#enquiry-type', form);
    const status = one('#form-status', form);
    const preview = one('.message', form);
    const name = one('#enquiry-name', form);
    const labels = {
      cargo: [
        'Commodity',
        'Quantity (MT)',
        'Loading port',
        'Discharge port',
        'Laycan',
        'Freight terms',
        'Loading rate (MT/day)',
        'Discharge rate (MT/day)',
        'Additional requirements',
      ],
      vessel: [
        'Vessel name',
        'IMO number',
        'DWT (MT)',
        'Opening port or area',
        'Opening dates',
        'Preferred trading direction',
        'Gear and lifting capacity',
        'Additional requirements',
      ],
      bunker: [
        'Vessel name',
        'IMO number',
        'Supply port',
        'ETA',
        'Fuel grades',
        'Quantity per grade (MT)',
        'Delivery method',
        'Additional requirements',
      ],
      general: ['Nature of cooperation', 'Message'],
    };
    // Keep separate, in-memory drafts. Disabled groups never enter the message.
    for (const [key, names] of Object.entries(labels)) {
      const panel = document.createElement('div');
      panel.className = 'form-grid';
      panel.id = 'fields-' + key;
      names.forEach((title, i) => {
        const area = title === 'Message' || title === 'Additional requirements';
        const div = document.createElement('div');
        div.className = 'field' + (area || title === 'Nature of cooperation' ? ' full' : '');
        const label = document.createElement('label');
        label.textContent = title;
        const input = document.createElement(area ? 'textarea' : 'input');
        input.id = key + '-' + i;
        input.dir = 'auto';
        input.maxLength = area ? 1800 : 140;
        input.autocomplete = 'off';
        label.htmlFor = input.id;
        if (title === 'IMO number' || title === 'DWT (MT)') input.inputMode = 'numeric';
        div.append(label, input);
        panel.append(div);
      });
      one('.fields', form).append(panel);
    }
    const activeFields = () => all('.fields input:enabled,.fields textarea:enabled', form);
    const personal = all('.personal input', form);
    const typeLabel = () => type.selectedOptions[0].textContent;
    function refresh() {
      one('#field-error', form)?.remove();
      for (const field of all('input,textarea', form)) {
        field.setCustomValidity('');
        field.removeAttribute('aria-describedby');
        field.removeAttribute('aria-invalid');
      }
      status.textContent = '';
      const lines = ['Nano Shipbroking website enquiry', 'Type: ' + typeLabel()];
      for (const field of [...personal, ...activeFields()]) {
        const value = field.value.trim();
        const title = field === name ? 'Name' : field.labels[0].textContent;
        if (value) lines.push(title + ': ' + value);
      }
      preview.textContent = lines.join('\n');
    }
    function switchType() {
      for (const panel of all('.fields .form-grid', form)) {
        panel.hidden = panel.id !== 'fields-' + type.value;
        for (const field of all('input,textarea', panel)) field.disabled = panel.hidden;
      }
      refresh();
    }
    function validate() {
      refresh();
      const fields = activeFields();
      if (!fields.some((f) => f.value.trim()))
        fields[0].setCustomValidity('Add at least one detail about your enquiry.');
      if (!name.value.trim()) name.setCustomValidity('Enter your name.');
      for (const field of fields) {
        const v = field.value.trim();
        if (!v) continue;
        const title = field.labels[0].textContent;
        if (title === 'IMO number' && !/^(?:IMO\s*)?\d{7}$/i.test(v))
          field.setCustomValidity('Use seven digits or leave this field blank.');
        if (title === 'DWT (MT)' && !/^(?:[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)$/.test(v))
          field.setCustomValidity('Enter a positive deadweight in metric tonnes.');
        if (
          title === 'Quantity (MT)' &&
          /^[+-]?[\d.,]+$/.test(v) &&
          !(Number(v.replaceAll(',', '')) > 0)
        )
          field.setCustomValidity('Enter a positive quantity.');
      }
      const invalid = one(':invalid', form);
      if (!invalid) return true;
      const error = document.createElement('small');
      error.id = 'field-error';
      error.setAttribute('role', 'alert');
      error.textContent = invalid.validationMessage;
      invalid.after(error);
      invalid.setAttribute('aria-describedby', error.id);
      invalid.setAttribute('aria-invalid', 'true');
      invalid.focus();
      invalid.scrollIntoView({ block: 'center' });
      return false;
    }
    function openDraft(channel) {
      if (!validate()) return;
      const body = preview.textContent;
      let url;
      if (channel === 'WhatsApp') {
        const wa = new URL(one('#direct-whatsapp').href);
        wa.searchParams.set('text', body);
        url = wa.href;
      } else {
        const subject = encodeURIComponent('Nano Shipbroking - ' + typeLabel());
        url =
          one('#direct-email').href +
          '?subject=' +
          subject +
          '&body=' +
          encodeURIComponent(body.replace(/\n/g, '\r\n'));
      }
      if (url.length > 2000) {
        status.textContent =
          'This draft may be too long for your app. Copy the enquiry and paste it into a message instead.';
        return;
      }
      status.textContent = 'Review your draft and press Send in ' + channel + '.';
      window.location.assign(url);
    }
    form.addEventListener('submit', (event) => event.preventDefault());
    type.addEventListener('change', switchType);
    form.addEventListener('input', (event) => {
      if (event.target !== type) refresh();
    });
    window.addEventListener('pageshow', switchType);
    one('#send-whatsapp-enquiry', form).addEventListener('click', () => openDraft('WhatsApp'));
    one('#send-email-enquiry', form).addEventListener('click', () => openDraft('your email app'));
    one('#copy-enquiry', form).addEventListener('click', () => {
      if (validate()) copy(preview, status, 'Enquiry copied. Paste it into WhatsApp or webmail.');
    });
    switchType();
    form.hidden = false;
  }

  const card = one('.desk');
  if (card)
    loadDesk(card).catch(() => {
      card.hidden = true;
    });
  const news = one('.news');
  if (news) initInsights(news);
  const form = one('#enquiry-form');
  if (form) initEnquiry(form);
})();
