(function () {
  'use strict';

  const measurementId = document.querySelector('meta[name="ga4-measurement-id"]')?.content;
  if (!/^G-[A-Z0-9]+$/.test(measurementId || '')) return;

  const consentKey = 'ageon_analytics_consent';
  const disableKey = `ga-disable-${measurementId}`;
  const notice = document.getElementById('analytics-notice');
  const settings = document.getElementById('analytics-settings');
  let consent;
  let initialized = false;
  let settingsOpen = false;

  try {
    consent = localStorage.getItem(consentKey);
  } catch {
    // Visitors can still make a choice for the current page when storage is unavailable.
  }

  function track(name, parameters = {}) {
    if (consent === 'granted') window.gtag('event', name, parameters);
  }

  function startAnalytics() {
    window[disableKey] = false;
    if (initialized) return;
    initialized = true;

    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    window.gtag('js', new Date());

    const pageUrl = new URL(window.location.pathname, window.location.origin);
    const query = new URLSearchParams(window.location.search);
    for (const name of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id']) {
      const value = query.get(name);
      if (value && /^[\w .-]{1,100}$/.test(value)) pageUrl.searchParams.set(name, value);
    }
    const referrer = document.referrer ? new URL(document.referrer) : null;
    window.gtag('config', measurementId, {
      page_location: pageUrl.href,
      page_referrer: referrer && /^https?:$/.test(referrer.protocol) ? referrer.origin + '/' : '',
      cookie_domain: window.location.hostname,
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    document.head.append(script);
  }

  function saveConsent(choice) {
    consent = choice;
    try {
      localStorage.setItem(consentKey, choice);
    } catch {
      // The choice still applies until the page is closed or refreshed.
    }
    if (choice === 'granted') {
      startAnalytics();
    } else {
      window[disableKey] = true;
      for (const cookie of ['_ga', `_ga_${measurementId.slice(2)}`]) {
        document.cookie = `${cookie}=; Max-Age=0; Path=/`;
        document.cookie = `${cookie}=; Max-Age=0; Path=/; Domain=${window.location.hostname}`;
      }
    }
    notice.classList.add('hidden');
    if (settingsOpen) settings.focus({ preventScroll: true });
    settingsOpen = false;
  }

  const allow = document.getElementById('analytics-allow');
  const decline = document.getElementById('analytics-decline');
  allow.addEventListener('click', () => saveConsent('granted'));
  decline.addEventListener('click', () => saveConsent('denied'));
  settings.addEventListener('click', () => {
    settingsOpen = true;
    notice.classList.remove('hidden');
    decline.focus();
  });
  settings.classList.remove('hidden');
  if (consent === 'granted') startAnalytics();
  if (consent !== 'granted' && consent !== 'denied') notice.classList.remove('hidden');

  window.ageonTrack = track;

  const sections = document.querySelectorAll('main > section[id]');
  const seenSections = new Set();
  const scrollDepths = [25, 50, 75, 90];
  let framePending = false;

  function measureScroll() {
    framePending = false;
    if (consent !== 'granted') return;

    const viewportHeight = window.innerHeight;
    const scrollableHeight = document.documentElement.scrollHeight - viewportHeight;
    const depth = scrollableHeight > 0 ? (window.scrollY / scrollableHeight) * 100 : 0;
    while (scrollDepths.length && depth >= scrollDepths[0]) {
      track('scroll_depth', { percent_scrolled: scrollDepths.shift() });
    }

    for (const section of sections) {
      if (seenSections.has(section.id)) continue;
      const bounds = section.getBoundingClientRect();
      if (bounds.bottom > viewportHeight * 0.2 && bounds.top < viewportHeight * 0.6) {
        seenSections.add(section.id);
        track('section_view', { section_id: section.id });
      }
    }
  }

  function queueScrollMeasurement() {
    if (consent !== 'granted' || framePending) return;
    framePending = true;
    window.requestAnimationFrame(measureScroll);
  }

  window.addEventListener('scroll', queueScrollMeasurement, { passive: true });
  window.addEventListener('resize', queueScrollMeasurement);
  allow.addEventListener('click', queueScrollMeasurement);
  queueScrollMeasurement();

  function trackLinkClick(event) {
    const link = event.target.closest('a[href]');
    if (!link) return;
    const destination = link.getAttribute('href');
    const placement = link.closest('section[id], header, footer, #mobile-menu');
    const ctaLocation = placement?.id || placement?.tagName.toLowerCase() || 'page';
    if (destination.startsWith('#')) {
      track(destination === '#contact' ? 'contact_click' : 'navigation_click', {
        section_id: destination.slice(1),
        cta_location: ctaLocation
      });
    } else if (destination.startsWith('mailto:')) {
      track('email_click', { cta_location: ctaLocation });
    } else {
      track('external_link_click', { link_domain: link.hostname, cta_location: ctaLocation });
    }
  }

  document.addEventListener('click', trackLinkClick);
  document.addEventListener('auxclick', (event) => {
    if (event.button === 1) trackLinkClick(event);
  });

  const contactForm = document.getElementById('contact-form');
  function trackFormStart(event) {
    if (consent !== 'granted' || event.target.id === 'company-fax') return;
    track('contact_form_start');
    contactForm.removeEventListener('input', trackFormStart);
  }
  contactForm.addEventListener('input', trackFormStart);
})();
