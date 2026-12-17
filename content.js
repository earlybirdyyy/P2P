(() => {
  'use strict';
  const form = document.querySelector('#inquiry-form');
  if(form) {
    const surveyField = form.elements['Type of Survey Needed'];
    const requestedService = new URLSearchParams(location.search).get('service');
    if (surveyField && [...surveyField.options].some(option => option.value === requestedService)) surveyField.value = requestedService;
    const method = form.elements['Preferred Contact Method'];
    const phone = form.elements['Phone Number'];
    const other = form.elements['Other Contact Preference'];
    const result = document.querySelector('#inquiry-result');
    const summary = document.querySelector('#inquiry-summary');
    const status = document.querySelector('#inquiry-status');
    const link = document.querySelector('#inquiry-contact');
    const handoffs = [...form.querySelectorAll('[data-inquiry-method]')];
    const english = {
      'validation.required': 'Please fill out this field.',
      'validation.email': 'Enter a valid email address.',
      'validation.phone': 'Enter your phone number, including the area or country code where needed.',
      'validation.other': 'Enter your preferred contact method and contact details.',
      'status.copied': 'Request details copied. Paste them into your message and press Send.',
      'status.copyFailed': 'We could not copy automatically. Select and copy the request summary, then paste it into your message.',
      'status.other': 'Your request is ready to copy. Send it using the contact links beside this form so we can follow your preference. Nothing has been sent.',
      'status.callOpening': 'Opening your dialer. Your details cannot transfer into a call; keep the summary ready. Nothing has been sent.',
      'status.opening': 'Your request is ready. Opening your contact app; review the details and press Send there. Nothing has been sent.',
      'status.prepared': 'Your request is ready. Choose Messenger, email or SMS, review the details and press Send in the app. Nothing has been sent.',
      'status.callPrepared': 'Your request is ready. Your details cannot transfer into a call; keep the summary ready. Nothing has been sent.',
      'destination.email': 'Open your prepared email',
      'destination.text': 'Open your prepared text message',
      'destination.call': 'Call Point to Point',
      'destination.messenger': 'Open your prepared Messenger message',
      'destination.messengerManual': 'Open Messenger (paste your copied details)',
      'handoff.messenger': 'Open Messenger',
      'handoff.email': 'Open email',
      'handoff.sms': 'Open SMS',
      'summary.greeting': 'Hello Point to Point,',
      'summary.unspecified': 'Not specified',
      'summary.name': 'Full Name',
      'summary.email': 'Email Address',
      'summary.method': 'Preferred Contact Method',
      'summary.phone': 'Phone Number',
      'summary.survey': 'Type of Survey Needed',
      'summary.purpose': 'Purpose of Survey',
      'summary.details': 'Property Concern / Additional Details',
      'summary.documents': 'Available Documents',
      'summary.subject': 'Survey inquiry — {survey}'
    };
    const message = (name, params = {}) => {
      const key = 'inquiry.' + name;
      const i18n = window.SiteI18n;
      const translated = i18n && (!i18n.has || i18n.has(key)) ? i18n.t(key, params) : null;
      return translated && translated !== key ? translated : english[name].replace(/\{(\w+)\}/g, (_, param) => params[param] ?? '{' + param + '}');
    };
    // These values belong to the form controller, not the static text renderer.
    [summary, status].forEach(element => { element.dataset.i18nDynamic = 'inquiry'; });
    let revision = 0;
    const validate = field => {
      if (typeof field.setCustomValidity !== 'function') return;
      field.setCustomValidity('');
      if (field.disabled || field.readOnly) return;
      let key;
      if (field === phone && (!/^\+?[\d\s().-]{7,40}$/.test(phone.value.trim()) || phone.value.replace(/\D/g, '').length < 7)) key = 'validation.phone';
      else if (field === other && !other.value.trim()) key = 'validation.other';
      else if (field.validity.valueMissing) key = 'validation.required';
      else if (field.type === 'email' && field.validity.typeMismatch) key = 'validation.email';
      if (key) field.setCustomValidity(message(key));
    };
    const validateAll = () => [...form.elements].forEach(validate);
    const update = () => {
      const needsPhone = ['Text', 'Voice Call'].includes(method.value);
      const needsOther = method.value === 'Other';
      document.querySelector('#inquiry-phone-field').hidden = !needsPhone;
      document.querySelector('#inquiry-other-field').hidden = !needsOther;
      phone.disabled = !needsPhone; phone.required = needsPhone;
      other.disabled = !needsOther; other.required = needsOther;
      phone.setCustomValidity(''); other.setCustomValidity('');
      revision++;
      result.hidden = true;
      handoffs.forEach(anchor => anchor.removeAttribute('href'));
      status.textContent = '';
      delete status.dataset.i18nKey;
    };
    form.addEventListener('input', event => {
      if (event.target !== summary) { update(); validate(event.target); }
    });
    form.addEventListener('invalid', event => validate(event.target), true);
    method.addEventListener('change', update);
    update();
    const selectedText = name => {
      const field = form.elements[name];
      return field.selectedOptions[0].textContent.trim().replace(/^•\s*/, '');
    };
    // Keep the native picker while letting long selections wrap in the mobile form.
    const wrappedSelects = [surveyField, form.elements['Purpose of Survey']];
    const syncSelectLabels = () => {
      for (const field of wrappedSelects) field.closest('label').dataset.inquirySelection = selectedText(field.name);
    };
    form.addEventListener('change', syncSelectLabels);
    form.addEventListener('reset', () => queueMicrotask(syncSelectLabels));
    window.addEventListener('pageshow', syncSelectLabels);
    syncSelectLabels();
    // Preparing a request has no clipboard, focus or external-app side effects.
    const prepare = data => {
      const fields = [
        ['Full Name', 'name'], ['Email Address', 'email'], ['Preferred Contact Method', 'method'],
        ...(!phone.disabled ? [['Phone Number', 'phone']] : []),
        ['Type of Survey Needed', 'survey'], ['Purpose of Survey', 'purpose'], ['Property Concern / Additional Details', 'details']
      ];
      const display = name => {
        if (name === 'Preferred Contact Method') return selectedText(name) + (method.value === 'Other' ? ': ' + other.value.trim() : '');
        if (name === 'Type of Survey Needed' || name === 'Purpose of Survey') return selectedText(name);
        return data.get(name) || message('summary.unspecified');
      };
      const documents = [...form.querySelectorAll('[name="Available Documents"]:checked')].map(field => field.closest('label').textContent.trim());
      const body = [message('summary.greeting'), '', ...fields.map(([name, key]) => `${message('summary.' + key)}: ${display(name)}`), `${message('summary.documents')}: ${documents.join(', ') || message('summary.unspecified')}`].join('\n');
      const subject = message('summary.subject', {survey:selectedText('Type of Survey Needed')});
      const destinations = {
        Email: ['mailto:inquiry.pointtopointsurveying@gmail.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body), 'destination.email'],
        // shortcut: SMS draft bodies vary by messaging app; the summary remains available to copy.
        Text: ['sms:+639397514206?body=' + encodeURIComponent(body), 'destination.text'],
        'Facebook Messenger': ['https://m.me/ptp.surveying?text=' + encodeURIComponent(body), 'destination.messenger']
      };
      return {body, destinations};
    };
    const renderPrepared = prepared => {
      summary.value = prepared.body;
      result.hidden = false;
      summary.dispatchEvent(new Event('input'));
      status.textContent = message('status.prepared');
      status.dataset.i18nKey = 'inquiry.status.prepared';
      handoffs.forEach(anchor => {
        const [href, label] = prepared.destinations[anchor.dataset.inquiryMethod];
        anchor.href = href;
        anchor.setAttribute('aria-label', message(label));
        anchor.textContent = message('handoff.' + ({'Facebook Messenger':'messenger', Email:'email', Text:'sms'})[anchor.dataset.inquiryMethod]);
      });
    };
    document.addEventListener('site:languagewillchange', () => {
      revision++;
    });
    document.addEventListener('site:languagechange', () => {
      syncSelectLabels();
      validateAll();
      if (!result.hidden) renderPrepared(prepare(new FormData(form)));
    });
    async function copySummary() {
      const currentRevision = revision;
      try {
        await navigator.clipboard.writeText(summary.value);
        if (currentRevision !== revision) return false;
        status.textContent = message('status.copied');
        status.dataset.i18nKey = 'inquiry.status.copied';
        return true;
      } catch {
        if (currentRevision !== revision) return false;
        summary.focus(); summary.select();
        status.textContent = message('status.copyFailed');
        status.dataset.i18nKey = 'inquiry.status.copyFailed';
        return false;
      }
    }
    document.querySelector('#inquiry-copy').addEventListener('click', copySummary);
    // Keep navigation in the click gesture; clipboard completion must not trigger a popup.
    link.addEventListener('click', () => { void copySummary(); });
    form.addEventListener('submit', event => {
      event.preventDefault();
      validateAll();
      if(!form.reportValidity())return;
      revision++;
      const prepared = prepare(new FormData(form));
      renderPrepared(prepared);
      summary.focus();
    });
  }
  if(!document.body.classList.contains('article-page')||matchMedia('(prefers-reduced-motion: reduce)').matches||!('IntersectionObserver' in window))return;
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(!entry.isIntersecting)return;
    entry.target.animate([{opacity:.5,transform:'translateY(16px)'},{opacity:1,transform:'translateY(0)'}],{duration:450,easing:'cubic-bezier(.2,.8,.2,1)'});
    observer.unobserve(entry.target);
  }),{threshold:.08});
  document.querySelectorAll('.reading-chapter>h2,.chapter-copy,.question-list').forEach(el=>observer.observe(el));
})();
