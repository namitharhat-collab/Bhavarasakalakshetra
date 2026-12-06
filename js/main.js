/**
 * Bhavarasa Kalakshetra — Upgraded Public Interactive Scripts
 * Handles mobile drawer, subtle scroll reveals, interactive programme showcase,
 * gallery filter & lightbox, query prefill, and real backend API form submissions.
 */

(function () {
  'use strict';

  const WHATSAPP_NUMBER = '918075095470';

  /* ------------------------------------------------------------------------
     1. Mobile Navigation Drawer
     ------------------------------------------------------------------------ */
  const menuToggle = document.querySelector('.mobile-menu-toggle');
  const mobileNav = document.getElementById('mobile-nav');

  if (menuToggle && mobileNav) {
    const burgerSvg = menuToggle.innerHTML;
    const closeSvg = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';

    const setMenuState = (open) => {
      mobileNav.classList.toggle('is-open', open);
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
      menuToggle.innerHTML = open ? closeSvg : burgerSvg;
      document.body.style.overflow = open ? 'hidden' : '';
    };

    const closeMenu = () => setMenuState(false);

    menuToggle.addEventListener('click', () => {
      setMenuState(!mobileNav.classList.contains('is-open'));
    });

    mobileNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', closeMenu);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && mobileNav.classList.contains('is-open')) {
        closeMenu();
        menuToggle.focus();
      }
    });
  }

  /* ------------------------------------------------------------------------
     2. Subtle Entrance Reveal Animations
     ------------------------------------------------------------------------ */
  const revealEls = document.querySelectorAll('[data-reveal]');
  if (revealEls.length > 0 && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  /* ------------------------------------------------------------------------
     3. Interactive Programme Showcase (Homepage)
     ------------------------------------------------------------------------ */
  const showcaseRows = document.querySelectorAll('[data-programme-row]');
  const stageImg = document.getElementById('programme-stage-img');
  const stageTitle = document.getElementById('programme-stage-title');
  const stageTag = document.getElementById('programme-stage-tag');

  if (showcaseRows.length > 0 && stageImg && stageTitle && stageTag) {
    const activateRow = (row) => {
      showcaseRows.forEach((r) => r.classList.remove('is-active'));
      row.classList.add('is-active');

      const imgSrc = row.getAttribute('data-img');
      const imgAlt = row.getAttribute('data-alt');
      const title = row.getAttribute('data-title');
      const tag = row.getAttribute('data-tag');

      if (imgSrc && stageImg.getAttribute('src') !== imgSrc) {
        stageImg.style.opacity = '0.35';
        setTimeout(() => {
          stageImg.src = imgSrc;
          stageImg.alt = imgAlt || title || '';
          stageImg.style.opacity = '1';
        }, 120);
      }
      if (title) stageTitle.textContent = title;
      if (tag) stageTag.textContent = tag;
    };

    showcaseRows.forEach((row) => {
      row.addEventListener('mouseenter', () => activateRow(row));
      row.addEventListener('focusin', () => activateRow(row));
      row.addEventListener('click', (e) => {
        if (!e.target.closest('a')) activateRow(row);
      });
    });
  }

  /* ------------------------------------------------------------------------
     4. Gallery Category Filtering
     ------------------------------------------------------------------------ */
  const filterButtons = document.querySelectorAll('[data-gallery-filter]');
  const galleryItems = Array.from(document.querySelectorAll('[data-gallery-item]'));

  if (filterButtons.length > 0 && galleryItems.length > 0) {
    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const category = btn.getAttribute('data-gallery-filter');

        filterButtons.forEach((b) => {
          b.classList.remove('is-active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');

        galleryItems.forEach((item) => {
          const itemCats = (item.getAttribute('data-category') || '').split(',');
          item.hidden = !(category === 'all' || itemCats.includes(category));
        });
      });
    });
  }

  /* ------------------------------------------------------------------------
     5. Accessible Lightbox Viewer
     ------------------------------------------------------------------------ */
  const lightbox = document.getElementById('lightbox');

  if (lightbox && galleryItems.length > 0) {
    const lbImg = lightbox.querySelector('.lightbox-img');
    const lbCaption = lightbox.querySelector('.lightbox-caption');
    const lbClose = lightbox.querySelector('.lightbox-close');
    const lbPrev = lightbox.querySelector('.lightbox-prev');
    const lbNext = lightbox.querySelector('.lightbox-next');

    let activeList = [];
    let activeIndex = 0;
    let lastTrigger = null;

    const getVisibleItems = () => galleryItems.filter((item) => !item.hidden);

    const renderLightboxItem = (index) => {
      if (activeList.length === 0) return;
      activeIndex = (index + activeList.length) % activeList.length;
      const item = activeList[activeIndex];
      const src = item.getAttribute('data-full-src') || item.querySelector('img')?.src || '';
      const alt = item.querySelector('img')?.alt || '';
      const title = item.getAttribute('data-title') || alt;

      lbImg.src = src;
      lbImg.alt = alt;
      lbCaption.textContent = title;
    };

    const openLightbox = (triggerEl) => {
      activeList = getVisibleItems();
      const idx = activeList.indexOf(triggerEl);
      if (idx === -1) return;
      lastTrigger = triggerEl;
      renderLightboxItem(idx);
      lightbox.classList.add('is-open');
      lightbox.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      lbClose.focus();
    };

    const closeLightbox = () => {
      lightbox.classList.remove('is-open');
      lightbox.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (lastTrigger) lastTrigger.focus();
    };

    galleryItems.forEach((item) => {
      item.addEventListener('click', () => openLightbox(item));
    });

    lbClose?.addEventListener('click', closeLightbox);
    lbPrev?.addEventListener('click', () => renderLightboxItem(activeIndex - 1));
    lbNext?.addEventListener('click', () => renderLightboxItem(activeIndex + 1));

    lightbox.addEventListener('click', (event) => {
      if (event.target === lightbox) closeLightbox();
    });

    document.addEventListener('keydown', (event) => {
      if (!lightbox.classList.contains('is-open')) return;
      if (event.key === 'Escape') closeLightbox();
      if (event.key === 'ArrowLeft') renderLightboxItem(activeIndex - 1);
      if (event.key === 'ArrowRight') renderLightboxItem(activeIndex + 1);
    });
  }

  /* ------------------------------------------------------------------------
     6. Query Prefill on Admissions Form
     ------------------------------------------------------------------------ */
  const params = new URLSearchParams(window.location.search);
  const prefillProgram = params.get('program');
  const prefillFormat = params.get('format');

  if (prefillProgram) {
    const progSelect = document.getElementById('preferred-program');
    if (progSelect) {
      Array.from(progSelect.options).forEach((opt) => {
        if (opt.value.toLowerCase() === prefillProgram.toLowerCase()) {
          progSelect.value = opt.value;
        }
      });
    }
  }

  if (prefillFormat) {
    const formatSelect = document.getElementById('learning-format');
    if (formatSelect) {
      Array.from(formatSelect.options).forEach((opt) => {
        if (opt.value.toLowerCase() === prefillFormat.toLowerCase()) {
          formatSelect.value = opt.value;
        }
      });
    }
  }

  /* ------------------------------------------------------------------------
     7. Real Database-Backed Form Submission (/api/leads)
     ------------------------------------------------------------------------ */
  const setFieldError = (field, message) => {
    const wrapper = field.closest('.form-field');
    const errorEl = wrapper?.querySelector('.field-error');
    if (wrapper) wrapper.classList.toggle('has-error', Boolean(message));
    if (errorEl) errorEl.textContent = message || '';
  };

  const validateField = (field) => {
    const val = field.value.trim();
    const required = field.hasAttribute('required');
    const type = field.getAttribute('type');
    const name = field.getAttribute('name');

    if (required && !val) return 'This field is required.';

    if (val && type === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        return 'Please enter a valid email address.';
      }
    }

    if (val && type === 'tel') {
      const digits = val.replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 15) {
        return 'Please enter a valid phone number (7–15 digits).';
      }
    }

    if (val && name === 'age') {
      const ageNum = Number(val);
      if (!Number.isInteger(ageNum) || ageNum < 3 || ageNum > 99) {
        return 'Please enter a valid age between 3 and 99.';
      }
    }

    return '';
  };

  const connectLeadForm = (formId, sourceConfig) => {
    const form = document.getElementById(formId);
    if (!form) return;

    const resultBox = document.getElementById(`${formId}-result`);
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalBtnLabel = submitBtn?.textContent || 'Submit';
    const inputs = Array.from(form.querySelectorAll('input:not([name="website"]), select, textarea'));

    inputs.forEach((input) => {
      input.addEventListener('blur', () => setFieldError(input, validateField(input)));
      input.addEventListener('input', () => {
        if (input.closest('.form-field')?.classList.contains('has-error')) {
          setFieldError(input, validateField(input));
        }
      });
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();

      let firstInvalid = null;
      inputs.forEach((input) => {
        const msg = validateField(input);
        setFieldError(input, msg);
        if (msg && !firstInvalid) firstInvalid = input;
      });

      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      const rawData = Object.fromEntries(new FormData(form).entries());
      const payload = {
        ...rawData,
        sourceType: sourceConfig.sourceType,
        sourceName: sourceConfig.sourceName,
      };

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting...';
      }

      if (resultBox) {
        resultBox.classList.remove('is-visible', 'is-error');
      }

      try {
        const res = await fetch('/api/leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();

        if (!res.ok || !data.ok) {
          if (data?.errors) {
            Object.entries(data.errors).forEach(([fieldKey, errMsg]) => {
              const targetField = form.querySelector(`[name="${fieldKey}"]`) || form.querySelector('[name="studentName"]');
              if (targetField) setFieldError(targetField, errMsg);
            });
          }
          if (resultBox) {
            resultBox.className = 'form-result is-visible is-error';
            resultBox.innerHTML = `<h4>Could Not Submit Enquiry</h4><p>${data?.error || 'Please check your details and try again.'}</p>`;
          }
          return;
        }

        const lead = data.lead;
        const waMessage = encodeURIComponent(
          `Namaskaram, I have submitted an enquiry (${lead.leadId}) on the Bhavarasa Kalakshetra website for ${lead.preferredProgram}.`
        );

        if (resultBox) {
          resultBox.className = 'form-result is-visible';
          resultBox.innerHTML = `
            <h4>Enquiry Submitted Successfully</h4>
            <p>Thank you, <strong>${lead.studentName}</strong>. Your enquiry has been recorded by Bhavarasa Kalakshetra with Reference ID <strong>${lead.leadId}</strong>. Our team will connect with you shortly.</p>
            <div class="btn-group" style="margin-top: 1rem;">
              <a class="btn btn--burgundy btn--sm" href="https://wa.me/${WHATSAPP_NUMBER}?text=${waMessage}" target="_blank" rel="noopener noreferrer">Follow Up on WhatsApp</a>
            </div>
          `;
          resultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }

        form.reset();
      } catch {
        if (resultBox) {
          resultBox.className = 'form-result is-visible is-error';
          resultBox.innerHTML = `<h4>Connection Error</h4><p>We could not reach the server right now. Please try again or reach us on WhatsApp at +91 80750 95470.</p>`;
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = originalBtnLabel;
        }
      }
    });
  };

  connectLeadForm('admissions-form', {
    sourceType: 'Website Enquiry',
    sourceName: 'Admissions Form',
  });

  connectLeadForm('contact-form', {
    sourceType: 'Website Enquiry',
    sourceName: 'Contact Form',
  });

  /* ------------------------------------------------------------------------
     8. Dynamic Copyright Year
     ------------------------------------------------------------------------ */
  const yearEl = document.getElementById('current-year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
})();
